"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button, Input } from "@/components/ui";
import { loginAction, type LoginActionState } from "./actions";

const initialState: LoginActionState = {};

export function LoginForm({
  nextPath,
  needsSetup,
}: {
  nextPath?: string;
  needsSetup: boolean;
}) {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <div>
        <h2 className="text-xl font-bold text-ink">Sign in</h2>
        <p className="mt-1 text-sm text-muted">
          Use your owner or shared staff credentials to open the dashboard.
        </p>
      </div>

      {needsSetup ? (
        <div className="rounded-lg border border-primary/20 bg-primary-soft px-3 py-2 text-sm text-ink">
          No café is registered yet.{" "}
          <Link href="/setup" className="font-semibold text-primary underline">
            Complete one-time setup
          </Link>
          .
        </div>
      ) : null}

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        >
          {state.error}
        </div>
      ) : null}

      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      <Input
        name="email"
        type="email"
        label="Email"
        placeholder="team@yourcafe.in"
        autoComplete="email"
        required
        error={state.fieldErrors?.email}
      />

      <Input
        name="password"
        type="password"
        label="Password"
        placeholder="Your password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />

      <Button type="submit" size="lg" disabled={isPending} className="mt-2 w-full">
        {isPending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
