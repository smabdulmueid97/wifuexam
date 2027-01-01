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
    <button type="button" onClick={toggle} className="link">
      {black ? "Light mode" : "Black mode"}
    </button>
  );
}
