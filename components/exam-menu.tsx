"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { deleteExam, retakeExam } from "@/app/actions";

const ITEM = "block w-full px-4 py-2.5 text-left hover:bg-neutral-100 disabled:opacity-40";

/** The three dots next to a past exam. */
export function ExamMenu({
  id,
  title,
  finished,
}: {
  id: string;
  title: string;
  finished: boolean;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [retake, retakeAction, starting] = useActionState(retakeExam, { error: null });
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const busy = starting || deleting;
  const error = deleteError ?? retake.error;

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      box.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function remove() {
    if (!confirm("Delete this exam? Its result is removed and its questions can come again."))
      return;
    startDelete(async () => {
      const failed = "The exam could not be deleted. Please try again.";
      try {
        const { ok } = await deleteExam(id);
        setDeleteError(ok ? null : failed);
        if (!ok) return;
        try {
          localStorage.removeItem(`exam:${id}`);
        } catch {
          // Nothing was saved on this device.
        }
        router.refresh();
      } catch {
        setDeleteError(failed); // Offline, for example.
      }
    });
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Options for ${title}`}
        className="flex size-11 items-center justify-center rounded-lg hover:bg-neutral-100"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
          <circle cx="12" cy="5" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-20 w-44 overflow-hidden rounded-lg border border-neutral-300 bg-white py-1 shadow-lg">
          {finished && (
            <form action={retakeAction}>
              <input type="hidden" name="id" value={id} />
              <button className={ITEM} disabled={busy}>
                Retake
              </button>
            </form>
          )}
          <button type="button" className={`${ITEM} text-red-700`} onClick={remove} disabled={busy}>
            {deleting ? "Deleting…" : "Delete"}
          </button>
          {error && (
            <p role="alert" className="px-4 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
