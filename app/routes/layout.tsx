import { Form, Link, NavLink, Outlet, useRouteLoaderData } from "react-router";
import type { loader } from "~/root";

export default function SiteLayout() {
  const { siteName, user } = useRouteLoaderData<typeof loader>("root")!;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="page flex h-16 items-center gap-5 text-sm">
        <Link to="/" className="mr-auto text-base font-semibold">
          {siteName}
        </Link>
        {user?.isAdmin && (
          <NavLink to="/admin" className="link">
            Admin
          </NavLink>
        )}
        {user ? (
          <Form method="post" action="/logout" reloadDocument>
            <button className="link">Sign out</button>
          </Form>
        ) : (
          <Link to="/login" className="link">
            Sign in
          </Link>
        )}
      </header>
      <main className="page flex-1 py-8 sm:py-12">
        <Outlet />
      </main>
      <footer className="page py-8 text-sm muted">
        Not affiliated with BPSC or any government body.{" "}
        <Link to="/privacy" className="link">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
