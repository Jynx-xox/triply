import { Brand } from "@/components/Brand";
import { Navigation } from "@/components/Navigation";
import { requireAccount } from "@/server/session";
import { Alerts } from "@/features/flights/Alerts";
import { StayAlerts } from "@/features/stays/StayAlerts";

export default async function PrivateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { name, user } = await requireAccount();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[240px_1fr]">
      <aside className="flex flex-col p-5 md:sticky md:top-0 md:h-dvh md:border-r md:p-7">
        <Brand />
        <Navigation />
        <span className="mt-auto hidden break-all font-semibold md:block">
          {name || user.email}
        </span>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-5 pb-32 pt-6 md:px-10 md:pt-24">
        <Alerts />
        <StayAlerts />
        {children}
      </main>
    </div>
  );
}
