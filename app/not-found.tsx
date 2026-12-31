import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">This page does not exist.</h1>
      <Link href="/" className="mt-6 btn-light">
        Go to the home page
      </Link>
    </div>
  );
}
