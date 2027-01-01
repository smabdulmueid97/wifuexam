import { SITE_NAME } from "@/lib/config";

export default function Privacy() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p>{SITE_NAME} stores your email address so you can sign in.</p>
      <p>We also store the exams you take and your answers, so you can see your results.</p>
      <p>
        When you press Explain, the question is sent to Google&rsquo;s Gemini AI. Nothing about you
        is sent.
      </p>
      <p>We do not sell your data or show it to other users.</p>
    </div>
  );
}
