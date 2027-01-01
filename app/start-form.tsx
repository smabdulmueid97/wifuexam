"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startExam } from "@/app/actions";
import { useSettings } from "@/components/use-settings";
import { partLabel, SUBJECT_CHOICES, unseenIn, type Unseen } from "@/lib/exam";
import type { ExamSettings } from "@/lib/settings";

export function StartForm({ unseen, initial }: { unseen: Unseen; initial: ExamSettings }) {
  const [state, action, busy] = useActionState(startExam, { error: null });
  const [settings] = useSettings(initial);
  const available = unseenIn(unseen, settings.subject, settings.part);
  const marks = Math.min(settings.marks, available);

  return (
    <form action={action} className="py-8 text-center">
      <h1 className="text-2xl font-semibold">
        {available === 0 ? "No new questions left" : "Click start to begin"}
      </h1>
      <p className="mt-2 muted">
        {SUBJECT_CHOICES[settings.subject]}
        {settings.part && ` · ${partLabel(settings.part)}`}
        {available > 0 && ` · ${marks} marks`}
      </p>
      <input type="hidden" name="subject" value={settings.subject} />
      <input type="hidden" name="part" value={settings.part} />
      <input type="hidden" name="marks" value={marks} />
      <input type="hidden" name="negative" value={settings.negative} />
      {state.error && (
        <p role="alert" className="mt-6 text-red-700">
          {state.error}
        </p>
      )}
      {available === 0 ? (
        <Link href="/settings" className="mt-6 btn">
          Change settings
        </Link>
      ) : (
        <button className="mt-6 btn min-w-40" disabled={busy}>
          Start
        </button>
      )}
    </form>
  );
}
