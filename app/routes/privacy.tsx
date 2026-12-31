import { useRouteLoaderData } from "react-router";
import type { loader } from "~/root";

export default function Privacy() {
  const { siteName, contactEmail } = useRouteLoaderData<typeof loader>("root")!;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Privacy</h1>
      <p>
        When you sign in with Google, {siteName} receives your name, email address and profile
        picture link. We use them only to sign you in.
      </p>
      <p>We also store the exams you take and your answers, so you can see your results.</p>
      <p>We do not sell your data or show it to other users.</p>
      <p>
        To delete your account and results, email{" "}
        <a className="link" href={`mailto:${contactEmail}`}>
          {contactEmail}
        </a>
        .
      </p>
    </div>
  );
}
