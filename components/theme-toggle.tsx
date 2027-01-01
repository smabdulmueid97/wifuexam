"use client";

import { useState } from "react";

/** Switches between light and black. The cookie lets the server render the right one at once. */
export function ThemeToggle({ initialBlack }: { initialBlack: boolean }) {
  const [black, setBlack] = useState(initialBlack);

  function toggle() {
    const theme = black ? "light" : "black";
    document.documentElement.dataset.theme = theme;
    document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    setBlack(!black);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={black ? "Switch to light mode" : "Switch to black mode"}
      title={black ? "Light mode" : "Black mode"}
      className="-m-2 p-2"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {black ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
          </>
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />
        )}
      </svg>
    </button>
  );
}
