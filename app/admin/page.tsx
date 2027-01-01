import { CSV_PROMPT } from "@/lib/csv-prompt";
import { requireAdmin } from "@/lib/supabase";
import { CopyButton } from "./copy-button";
import { UploadForm } from "./upload-form";

export default async function Admin() {
  await requireAdmin();
  return (
    <>
      <h1 className="text-2xl font-semibold">Add questions</h1>
      <section className="mt-8">
        <h2 className="mb-4 font-medium">1. Copy the prompt</h2>

        <CopyButton text={CSV_PROMPT} label="Copy prompt" />
        <details className="mt-4 text-sm">
          <summary className="link">See the prompt</summary>
          <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-neutral-100 p-4 font-sans whitespace-pre-wrap">
            {CSV_PROMPT}
          </pre>
        </details>
      </section>
      <section className="mt-10">
        <h2 className="mb-4 font-medium">2. Upload the CSV</h2>

        <UploadForm />
      </section>
    </>
  );
}
