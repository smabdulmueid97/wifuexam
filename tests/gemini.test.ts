import { afterEach, expect, it, vi } from "vitest";
import { explainWithGemini } from "@/lib/gemini";

const question = { stem: "2 + 2?", options: ["3", "4", "5", "6"], correct_index: 1 };
const answer = () =>
  Response.json({
    steps: [
      { type: "thought" },
      { type: "model_output", content: [{ type: "text", text: " Because. " }] },
    ],
  });
const mockFetch = (...replies: Response[]) => {
  const mock = vi.fn<typeof fetch>();
  for (const reply of replies) mock.mockResolvedValueOnce(reply);
  vi.stubGlobal("fetch", mock);
  return mock;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("returns the text and asks a second model when the first is busy", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const mock = mockFetch(new Response("quota", { status: 429 }), answer());
  expect(await explainWithGemini("k", question)).toBe("Because.");
  const models = mock.mock.calls.map(([, init]) => JSON.parse(String(init!.body)).model);
  expect(new Set(models).size).toBe(2);
});

it("says so at once when the key is wrong", async () => {
  const mock = mockFetch(new Response("API key not valid", { status: 400 }));
  await expect(explainWithGemini("k", question)).rejects.toMatchObject({
    reason: "Google did not accept the Gemini API key.",
  });
  expect(mock).toHaveBeenCalledTimes(1);
});
