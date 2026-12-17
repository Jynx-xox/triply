import { TripForm } from "@/components/TripForm";
import { History } from "@/features/flights/History";
import { displayTime, states } from "@/features/flights/model";
import { amount, digits } from "@/features/trips/model";
import { staleStay, type Stay } from "@/server/stays";

export function StaySearch({
  s,
  path,
  edit,
  active,
  unread,
  now,
}: {
  s: Stay;
  path: string;
  edit: boolean;
  active: boolean;
  unread: Set<string>;
  now: number;
}) {
  const { c } = s;
  const money = (v: number) => c.currency + " " + amount(v, c.currency);
  const monitoring = s.watches.some((w) => w.monitoring);
  const stale = staleStay(s, active, now);
  const remaining = s.offers.filter(
    (o) => !s.watches.some((w) => w.property === o.key),
  );
  return (
    <section className="min-w-0 space-y-5 rounded-3xl border p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1 text-sm">
          <h2 className="text-2xl font-extrabold wrap-anywhere capitalize">
            {c.q}
          </h2>
          <p>
            {c.check_in_date} – {c.check_out_date} · {s.guests} guests ·{" "}
            {s.rooms} {s.rooms === 1 ? "room" : "rooms"}
          </p>
          <p className="font-bold">
            Stay total for one room · {c.adults}{" "}
            {c.adults === "1" ? "adult" : "adults"} · {c.currency}
          </p>
          <p className="text-muted-foreground">
            Last success ·{" "}
            {s.checked_at
              ? displayTime(s.checked_at) + (stale ? " · Stale" : "")
              : "Never"}
          </p>
          {active && monitoring && (
            <p className="text-muted-foreground">
              Next eligible check · {displayTime(s.next_check)}
            </p>
          )}
          {s.last_issue && (
            <p role="status" className="text-destructive">
              {s.last_issue === "unavailable"
                ? "No comparable stay totals returned."
                : (states[s.last_issue] ?? "Search unavailable.")}
            </p>
          )}
        </div>
        {edit && (
          <TripForm
            path={path}
            label="Refresh prices"
            disabled={!active}
            fields={{ action: "refresh", search: s.id }}
          />
        )}
      </header>
      <div className="divide-y">
        {s.watches.map((w) => {
          const last = w.prices.at(-1);
          const fields = {
            search: s.id,
            choice: w.property,
            revision: w.revision,
          };
          const following = w.stay_follows.length > 0;
          return (
            <article
              id={w.id}
              className="scroll-mt-5 space-y-3 py-5 target:bg-muted"
              key={w.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="trip-label">
                    {w.property ? "Saved option" : "Lowest in search"} ·{" "}
                    {w.monitoring
                      ? active
                        ? "Monitoring enabled"
                        : "Monitoring inactive"
                      : "Manual checks"}
                  </p>
                  <h3 className="text-lg font-extrabold wrap-anywhere">
                    {w.property ? w.name : (w.offer?.name ?? "No prices yet")}
                  </h3>
                </div>
                <div className="text-lg font-extrabold tabular-nums">
                  {w.offer ? money(w.offer.amount) : "Unavailable"}
                </div>
              </div>
              {last &&
                last.previous_minor !== null &&
                w.offer &&
                Date.parse(last.observed_at) ===
                  Date.parse(s.checked_at ?? "") && (
                  <p className="text-sm text-muted-foreground">
                    {last.amount_minor === last.previous_minor
                      ? "No change since the previous check"
                      : (last.amount_minor < last.previous_minor
                          ? "Down "
                          : "Up ") +
                        money(
                          Math.abs(last.amount_minor - last.previous_minor),
                        ) +
                        " since the previous check"}
                  </p>
                )}
              {last && (
                <details>
                  <summary className="min-h-8 cursor-pointer text-sm font-bold text-primary">
                    Price history ({w.prices.length}) · Low{" "}
                    {money(Math.min(...w.prices.map((p) => p.amount_minor)))}
                  </summary>
                  <History
                    currency={c.currency}
                    points={w.prices.map((p) => ({
                      time: Date.parse(p.observed_at),
                      value: p.amount_minor / 10 ** digits(c.currency),
                    }))}
                  />
                  <ul className="mt-2 max-h-56 divide-y overflow-auto text-sm">
                    {w.prices
                      .slice()
                      .reverse()
                      .map((p) => (
                        <li
                          key={p.observed_at}
                          className="flex flex-wrap justify-between gap-2 py-2"
                        >
                          <span>
                            {displayTime(p.observed_at)} · {p.property_name}
                          </span>
                          <strong>{money(p.amount_minor)}</strong>
                        </li>
                      ))}
                  </ul>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                {edit && (
                  <TripForm
                    path={path}
                    fields={{
                      ...fields,
                      action: w.monitoring ? "pause" : "monitor",
                    }}
                    label={
                      w.monitoring ? "Pause monitoring" : "Monitor & notify"
                    }
                    primary={!w.monitoring}
                  />
                )}
                <TripForm
                  path={path}
                  fields={{ ...fields, action: following ? "mute" : "follow" }}
                  label={following ? "Mute alerts" : "Enable alerts"}
                />
                {unread.has(w.id) && (
                  <TripForm
                    path={path}
                    fields={{ ...fields, action: "read" }}
                    label="Mark read"
                  />
                )}
                {edit && (
                  <TripForm
                    path={path}
                    fields={{ ...fields, action: "delete" }}
                    label={w.property ? "Remove option" : "Delete search"}
                    confirm={
                      w.property
                        ? "Remove this option and its history for everyone?"
                        : "Delete the search, all saved options and their history for everyone?"
                    }
                  />
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!!remaining.length && (
        <details open className="rounded-2xl bg-muted p-4">
          <summary className="cursor-pointer font-bold">
            Search results ({remaining.length})
          </summary>
          <ul className="mt-3 divide-y">
            {remaining.map((o) => (
              <li
                key={o.key}
                className="flex flex-wrap items-center gap-3 py-3 text-sm"
              >
                <div className="min-w-0 flex-auto">
                  <strong className="wrap-anywhere">{o.name}</strong>
                  {o.rating !== null && <p>Rating · {o.rating}/5</p>}
                </div>
                <strong className="tabular-nums">{money(o.amount)}</strong>
                {edit && (
                  <TripForm
                    path={path}
                    fields={{ action: "save", search: s.id, choice: o.key }}
                    label="Save option"
                  />
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
