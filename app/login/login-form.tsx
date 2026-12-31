"use client";

import { useActionState, useState } from "react";
import { signIn } from "@/app/actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, busy] = useActionState(signIn, { error: null });
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="mb-6 text-2xl font-semibold">{creating ? "Create an account" : "Sign in"}</h1>
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="mode" value={creating ? "create" : "signin"} />
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Password</span>
          <input
            name="password"
            type="password"
            autoComplete={creating ? "new-password" : "current-password"}
            minLength={creating ? 8 : undefined}
            required
            className="input"
          />
        </label>
        {state.error && (
          <p role="alert" className="text-red-700">
            {state.error}
          </p>
        )}
        <button className="btn w-full" disabled={busy}>
          {creating ? "Create account" : "Sign in"}
        </button>
      </form>
      <button type="button" className="mt-6 text-sm link" onClick={() => setCreating(!creating)}>
        {creating ? "I already have an account" : "Create an account"}
      </button>
    </div>
  );
}
