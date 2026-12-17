import Link from "next/link";
import { drops } from "@/server/flights";
import { displayTime } from "./model";
import { amount } from "@/features/trips/model";

export async function Alerts() {
  const events = await drops();
  if (!events.length) return null;
  return (
    <details className="mb-6 rounded-2xl bg-muted p-4">
      <summary className="cursor-pointer font-bold">
        Flight price drops ({events.length})
      </summary>
      <ul className="divide-y">
        {events.map((e) => (
          <li className="py-3 text-sm" key={e.tracker_id + e.observed_at}>
            <Link href={"/trips/" + e.trip_id + "/flights#" + e.tracker_id}>
              {e.origin} → {e.destination} · {e.currency}{" "}
              {amount(e.previous_minor, e.currency)} →{" "}
              {amount(e.amount_minor, e.currency)}
            </Link>
            <p>
              Down {e.currency}{" "}
              {amount(e.previous_minor - e.amount_minor, e.currency)} ·{" "}
              {displayTime(e.observed_at)}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
