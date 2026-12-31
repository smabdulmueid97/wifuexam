"use client";

export default function ErrorPage() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-semibold">Something went wrong. Please try again.</h1>
      <a href="/" className="mt-6 btn-light">
        Go to the home page
      </a>
    </div>
  );
}
