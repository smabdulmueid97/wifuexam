import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { SITE_NAME } from "@/lib/config";
import { getSession } from "@/lib/supabase";
import "@fontsource-variable/inter";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: `${SITE_NAME}: job exam MCQ practice`,
  description: "Take MCQ tests of 10 to 100 marks from past BCS and Bangladesh job exams.",
  icons: { icon: "/favicon.svg" },
};

/** Runs before first paint so dark mode does not flash white. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme")}catch(e){}if(t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark")`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { supabase, userId } = await getSession();
  const isAdmin = userId ? (await supabase.rpc("is_admin")).data === true : false;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="flex min-h-dvh flex-col">
          <header className="page flex h-16 items-center gap-5 text-sm">
            <Link href="/" className="mr-auto flex items-center gap-2.5 text-base font-semibold">
              <img src="/logo.svg" alt="" width={36} height={36} />
              {SITE_NAME}
            </Link>
            {userId && (
              <Link href="/revision" className="link">
                Revision
              </Link>
            )}
            {isAdmin && (
              <Link href="/admin" className="link">
                Admin
              </Link>
            )}
            {userId ? (
              <form method="post" action="/auth/signout">
                <button className="link">Sign out</button>
              </form>
            ) : (
              <Link href="/login" className="link">
                Sign in
              </Link>
            )}
            <ThemeToggle />
          </header>
          <main className="page flex-1 py-8 sm:py-12">{children}</main>
          <footer className="page py-8 text-sm muted">
            All rights reserved Nemonit 2027.{" "}
            <Link href="/privacy" className="link">
              Privacy
            </Link>
          </footer>
        </div>
      </body>
    </html>
  );
}
