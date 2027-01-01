/** The quickest models. The second is asked only if the first one fails. */
const MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
const TIMEOUT_MS = 12_000;

const INSTRUCTIONS = `You explain multiple-choice exam questions to a student.
Say why the right answer is right, then shortly why the other options are wrong.
For a calculation, show the steps. Only if the question asks what a foreign word means, add one short example sentence with its translation.
If you believe that the given right answer is wrong, say so clearly.
Write in Bangla if the question is in Bangla, otherwise in simple English.
At most 80 words. Plain text only: no Markdown, no LaTeX, no greeting.`;

interface Question {
  stem: string;
  options: string[];
  correct_index: number;
}

/** Why Gemini did not answer. `reason` can be shown to the user. */
export class GeminiError extends Error {
  constructor(
    readonly reason: string,
    detail: string,
    readonly retry = true,
  ) {
    super(detail);
  }
}

function errorFor(status: number, body: string): GeminiError {
  const detail = `Gemini ${status}: ${body.slice(0, 500)}`;
  if (/api[ _]key/i.test(body) || status === 401 || status === 403)
    return new GeminiError("Google did not accept the Gemini API key.", detail, false);
  if (/location/i.test(body))
    return new GeminiError("Google does not offer Gemini in this region.", detail, false);
  if (status === 429)
    return new GeminiError("Google's Gemini limit is used up. Please try again later.", detail);
  return new GeminiError(`Gemini has a problem (error ${status}). Please try again.`, detail);
}

/** Asks Gemini to explain a question. Only the question is sent, nothing about the user. */
export async function explainWithGemini(key: string, q: Question): Promise<string> {
  for (const model of MODELS) {
    try {
      return await ask(model, key, q);
    } catch (e) {
      const last = model === MODELS.at(-1);
      if (last || (e instanceof GeminiError && !e.retry)) throw e;
      console.error(`${model} failed, trying the next model`, e);
    }
  }
  throw new Error("No Gemini model is set");
}

async function ask(model: string, key: string, q: Question): Promise<string> {
  const options = q.options.map((option, i) => `${"ABCD"[i]}. ${option}`).join("\n");
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "Content-Type": "application/json",
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify({
      model,
      store: false,
      system_instruction: INSTRUCTIONS,
      input: `${q.stem}\n\n${options}\n\nRight answer: ${"ABCD"[q.correct_index]}`,
      generation_config: { thinking_level: "minimal", max_output_tokens: 1200 },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw errorFor(res.status, await res.text());
  const data = (await res.json()) as {
    steps?: { type: string; content?: { type: string; text?: string }[] }[];
  };
  const text = (data.steps ?? [])
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .map((part) => (part.type === "text" ? (part.text ?? "") : ""))
    .join("")
    .trim();
  if (!text) throw new Error("Gemini sent no text");
  return text;
}
