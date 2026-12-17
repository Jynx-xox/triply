import { Brand } from "@/components/Brand";
import { Navigation } from "@/components/Navigation";
import { requireAccount } from "@/server/session";

export default async function PrivateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { name, user } = await requireAccount();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col p-5 md:border-r md:p-7">
        <Brand />
        <Navigation />
        <span className="mt-auto hidden break-all font-semibold md:block">
          {name || user.email}
        </span>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-4xl px-6 pb-32 pt-8 md:px-12 md:pt-24">
        {children}
      </main>
    </div>
  );
}
