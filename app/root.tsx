import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { env } from "cloudflare:workers";
import type { Route } from "./+types/root";
import "./app.css";
import { getUser, isAdmin, sessionMiddleware } from "./lib/auth.server";

export const middleware: Route.MiddlewareFunction[] = [sessionMiddleware];

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
];

export const meta: Route.MetaFunction = () => [
  { title: "GovtExam: BCS and government job MCQ tests" },
  {
    name: "description",
    content: "Take MCQ tests of 10 to 100 marks from past BCS and Bangladesh government job exams.",
  },
];

export async function loader({ context }: Route.LoaderArgs) {
  const user = getUser(context);
  return {
    siteName: env.SITE_NAME,
    contactEmail: env.CONTACT_EMAIL,
    user: user && { name: user.name, isAdmin: await isAdmin(context) },
  };
}

/** The signed-in user only changes through full page loads (login and logout). */
export function shouldRevalidate(_: ShouldRevalidateFunctionArgs) {
  return false;
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const status = isRouteErrorResponse(error) ? error.status : 500;
  const message =
    status === 404
      ? "This page does not exist."
      : status === 403
        ? "This page is for admins only."
        : status === 429
          ? "Too many tries. Please wait a minute."
          : "Something went wrong. Please try again.";
  return (
    <main className="page py-24 text-center">
      <h1 className="text-2xl font-semibold">{message}</h1>
      <a href="/" className="mt-6 btn-light">
        Go to the home page
      </a>
    </main>
  );
}
