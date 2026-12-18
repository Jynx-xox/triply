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
    <div className="min-h-dvh md:grid md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="flex flex-col p-4 md:sticky md:top-0 md:h-dvh md:overflow-y-auto md:border-r md:p-7">
        <Brand />
        <Navigation />
        <span className="mt-auto hidden break-all font-semibold md:block">
          {name || user.email}
        </span>
      </aside>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-2 md:px-6 md:pt-24 lg:px-10"
      >
        <Alerts />
        <StayAlerts />
        {children}
      </main>
    </div>
  );
}
