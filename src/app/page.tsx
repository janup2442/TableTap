import { Logo } from "@/components/Logo";
import { Badge, Card } from "@/components/ui";

export default function Home() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center px-4">
          <Logo />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6 sm:py-10">
        <section className="rounded-xl bg-primary p-6 text-on-primary sm:p-10">
          <h1 className="text-2xl font-bold sm:text-4xl">TableTap</h1>
          <p className="mt-2 max-w-md text-base opacity-90">
            Order from your table or before you arrive. No app to install.
          </p>
        </section>

        <Card className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Menu coming soon</h2>
            <Badge tone="warning">Under testing</Badge>
          </div>
          <p className="text-muted">
            The café is setting up its menu. Please check back shortly.
          </p>
        </Card>
      </main>
    </div>
  );
}
