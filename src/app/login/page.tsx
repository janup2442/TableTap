import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthShell } from "@/components/auth/AuthShell";
import { getSession, sanitizeNextPath } from "@/lib/auth";
import { cafeExists } from "@/lib/auth/setup";
import { LoginForm } from "./LoginForm";

export const metadata = {
  title: "Sign in | TableTap",
};

async function LoginGate({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const [{ next }, session, hasCafe] = await Promise.all([
    searchParams,
    getSession(),
    cafeExists().catch(() => true),
  ]);

  if (session) {
    redirect(sanitizeNextPath(next));
  }

  return <LoginForm nextPath={next} needsSetup={!hasCafe} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthShell
      title="Café Dashboard"
      subtitle="Manage live orders, menu availability, tables, and daily reports."
    >
      <Suspense fallback={<p className="py-8 text-center text-sm text-muted">Loading sign in...</p>}>
        <LoginGate searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}
