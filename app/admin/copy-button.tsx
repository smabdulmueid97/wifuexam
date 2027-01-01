"use client";

import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<"ready" | "copied" | "failed">("ready");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    setTimeout(() => setStatus("ready"), 3000);
  }
  return (
    <button type="button" className="btn" onClick={() => void copy()}>
      <span aria-live="polite">
        {status === "copied" ? "Copied" : status === "failed" ? "Could not copy" : label}
      </span>
    </button>
  );
}
