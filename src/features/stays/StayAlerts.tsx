import Link from "next/link";
import { stayDrops } from "@/server/stays";
import { displayTime } from "@/features/flights/model";
import { amount } from "@/features/trips/model";

export async function StayAlerts() {
  const events = await stayDrops();
  if (!events.length) return null;
  return (
    <details className="mb-6 rounded-2xl bg-muted p-4">
      <summary className="cursor-pointer font-bold">
        Accommodation price drops ({events.length})
      </summary>
      <ul className="divide-y">
        {events.map((e) => (
          <li className="py-3 text-sm" key={e.watch_id + e.observed_at}>
            <Link href={"/trips/" + e.trip_id + "/accommodation#" + e.watch_id}>
              {e.name} · {e.currency} {amount(e.previous_minor, e.currency)} →{" "}
              {amount(e.amount_minor, e.currency)}
            </Link>
            <p>
              Down {e.currency}{" "}
              {amount(e.previous_minor - e.amount_minor, e.currency)} per room ·{" "}
              {displayTime(e.observed_at)}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
