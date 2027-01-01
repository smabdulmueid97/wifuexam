"use client";

import { useActionState } from "react";
import { retakeExam } from "@/app/actions";

/** Starts a new exam with the same questions. */
export function RetakeButton({ id }: { id: string }) {
  const [state, action, busy] = useActionState(retakeExam, { error: null });
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button className="btn-light" disabled={busy}>
        Retake
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}
