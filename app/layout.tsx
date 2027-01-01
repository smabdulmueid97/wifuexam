import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MainTabs, Tab } from "@/components/main-tabs";
import { SITE_NAME } from "@/lib/config";
import { getSession } from "@/lib/supabase";
import "@fontsource-variable/inter";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/600.css";
import "./globals.css";

export const metadata: Metadata = {
  title: `${SITE_NAME}`,
  description: "N/A",
  // Browser tabs follow the device's theme, not the one picked in settings.
  icons: {
    icon: [
      { url: "/favicon-light.png", media: "(prefers-color-scheme: light)" },
      { url: "/favicon-dark.png", media: "(prefers-color-scheme: dark)" },
    ],
  },
};

/** Runs before first paint so dark mode does not flash white. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme")}catch(e){}if(t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches)document.documentElement.classList.add("dark")`;

/**
 * While a new version is going live, a page can ask for a stylesheet that is not there yet.
 * Asks again with a new address, which also gets past a cached "not found".
 */
const CSS_RETRY_SCRIPT = `addEventListener("load",function(){var n=0;(function check(){var bad=[].filter.call(document.querySelectorAll('link[rel="stylesheet"]'),function(l){return !l.sheet});if(!bad.length||n++>9)return;bad.forEach(function(l){l.href=l.href.split("?")[0]+"?retry="+Date.now()});setTimeout(check,2000)})()})`;

/** On its own, so that the page does not wait for this check. */
async function AdminTab() {
  const { supabase } = await getSession();
  const { data } = await supabase.rpc("is_admin");
  return data === true ? <Tab href="/admin" label="Admin" /> : null;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await getSession();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: CSS_RETRY_SCRIPT }} />
      </head>
      <body>
        <div className="flex min-h-dvh flex-col">
          <header className="page flex h-16 items-center gap-5 text-sm">
            <Link href="/" className="mr-auto flex items-center gap-2.5 text-base font-semibold">
              <img src="/logo-light.png" alt="" width={48} height={48} className="dark:hidden" />
              <img
                src="/logo-dark.png"
                alt=""
                width={48}
                height={48}
                className="hidden dark:block"
              />
              {SITE_NAME}
            </Link>
            {!userId && (
              <Link href="/login" className="link">
                Sign in
              </Link>
            )}
          </header>
          {userId && (
            <MainTabs>
              <Suspense fallback={null}>
                <AdminTab />
              </Suspense>
            </MainTabs>
          )}
          <main className="page flex-1 py-8 sm:py-12">{children}</main>
          <footer className="page py-8 text-sm muted">
            All rights reserved Nemonit 2027.{" "}
            <Link href="/privacy" prefetch={false} className="link">
              Privacy
            </Link>
          </footer>
        </div>
      </body>
    </html>
  );
}
