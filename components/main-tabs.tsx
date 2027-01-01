"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function MainTabs({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const tabs = [
    { href: "/", label: "Exam", active: path === "/" || path.startsWith("/exam") },
    { href: "/settings", label: "Settings", active: path.startsWith("/settings") },
    { href: "/revision", label: "Revision", active: path.startsWith("/revision") },
    ...(isAdmin ? [{ href: "/admin", label: "Admin", active: path.startsWith("/admin") }] : []),
  ];
  return (
    <nav aria-label="Main" className="page">
      <div className="flex border-b border-neutral-200">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`-mb-px flex-1 border-b-2 py-3 text-center ${
              tab.active
                ? "border-neutral-900 font-medium"
                : "border-transparent muted hover:text-neutral-900"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
