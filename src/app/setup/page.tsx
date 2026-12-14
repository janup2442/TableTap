import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthShell } from "@/components/auth/AuthShell";
import { cafeExists } from "@/lib/auth/setup";
import { SetupForm } from "./SetupForm";

export const metadata = {
  title: "Setup | TableTap",
};

async function SetupGate() {
  await connection();
  let exists = false;
  try {
    exists = await cafeExists();
  } catch {
    return (
      <p role="alert" className="text-sm font-medium text-danger">
        Unable to reach the database right now. Please try again in a moment.
      </p>
    );
  }
  if (exists) {
    redirect("/login");
  }
  return <SetupForm />;
}

export default function SetupPage() {
  return (
    <AuthShell
      title="Set up your café"
      subtitle="Create the owner login and café profile to start taking table and pickup orders."
    >
      <Suspense fallback={<p className="py-8 text-center text-sm text-muted">Loading setup...</p>}>
        <SetupGate />
      </Suspense>
    </AuthShell>
  );
}
