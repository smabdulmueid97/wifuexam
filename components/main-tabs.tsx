"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** `children` is the place for the admin tab, which comes later than the others. */
export function MainTabs({ children }: { children?: React.ReactNode }) {
  return (
    <nav aria-label="Main" className="page">
      <div className="flex border-b border-neutral-200">
        <Tab href="/" label="Exam" />
        <Tab href="/settings" label="Settings" />
        <Tab href="/revision" label="Revision" />
        {children}
      </div>
    </nav>
  );
}

export function Tab({ href, label }: { href: string; label: string }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" || path.startsWith("/exam") : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`-mb-px flex-1 border-b-2 py-3 text-center ${
        active
          ? "border-neutral-900 font-medium"
          : "border-transparent muted hover:text-neutral-900"
      }`}
    >
      {label}
    </Link>
  );
}
