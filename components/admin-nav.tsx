"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav() {
  const path = usePathname();
  const tab = (href: string) =>
    `-mb-px border-b-2 pb-3 ${path === href ? "border-neutral-900 font-medium" : "border-transparent muted hover:text-neutral-900"}`;
  return (
    <nav aria-label="Admin" className="mb-8 flex gap-6 border-b border-neutral-200">
      <Link href="/admin" className={tab("/admin")}>
        Questions
      </Link>
      <Link href="/admin/upload" className={tab("/admin/upload")}>
        Upload CSV
      </Link>
    </nav>
  );
}
