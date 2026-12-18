import Link from "next/link";
import {
  ChevronDown,
  Plus,
  MapPin,
  ExternalLink,
  TriangleAlert,
  Utensils,
  Landmark,
  Bus,
  BedDouble,
  ShoppingBag,
  Compass,
  Pencil,
  Copy,
  Trash2,
} from "lucide-react";
import {
  type Activity,
  type Schedule,
  label,
  dayIndex,
  timeText,
  mapLink,
  webLink,
} from "./model";
import type { Edit } from "./Editor";
import { MoveHandle, type Move } from "./MoveHandle";
import { digits } from "@/features/trips/model";

const icons = {
  Attraction: Landmark,
  Restaurant: Utensils,
  Transportation: Bus,
  Accommodation: BedDouble,
  Shopping: ShoppingBag,
  General: Compass,
};

export function Day({
  target,
  day,
  trip,
  rows,
  count,
  edit,
  move,
  overlaps,
  pending,
}: {
  target?: string;
  day: string;
  trip: Schedule;
  rows: Activity[];
  count: number;
  edit?: (action: Edit | { kind: "duplicate"; item: Activity }) => void;
  move: Move;
  overlaps: Set<string>;
  pending: boolean;
}) {
  const heading = day ? label(day) : "Unscheduled";
  return (
    <section
      className="rounded-2xl border"
      data-drop-day={day}
      data-last={count + 1}
    >
      <details open className="group/day">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-2 rounded-2xl bg-muted px-3 sm:gap-3 sm:px-4">
          <ChevronDown
            size={17}
            className="shrink-0 -rotate-90 group-open/day:rotate-0"
          />
          {day && (
            <span className="text-xs font-bold text-primary">
              Day {dayIndex(trip.start_date, day) + 1}
            </span>
          )}
          <span className="font-extrabold">{heading}</span>
          <span className="ml-auto text-sm text-muted-foreground">
            {rows.length}
          </span>
        </summary>
        <ol className="divide-y">
          {rows.map((item) => {
            const Icon = icons[item.category];
            const link = mapLink(item);
            const site = item.website && webLink(item.website);
            return (
              <li
                key={item.id}
                id={item.id}
                data-slot={item.position}
                className="relative flex items-start gap-1 px-1 py-2 sm:py-3 sm:px-4"
              >
                {edit && (
                  <MoveHandle
                    item={item}
                    open={() => edit({ kind: "move", item })}
                    move={move}
                    disabled={pending}
                  />
                )}
                <details
                  open={item.id === target || undefined}
                  className="group/item min-w-0 flex-1"
                >
                  <summary className="flex min-h-11 cursor-pointer list-none items-start gap-2 py-1 pr-2">
                    <span className="hidden min-[420px]:grid size-9 shrink-0 place-items-center rounded-full bg-muted text-primary">
                      <Icon size={17} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold text-muted-foreground">
                        <time className="font-bold text-primary">
                          {timeText(item, trip.time_zone)}
                        </time>
                        {item.category}
                        {overlaps.has(item.id) && (
                          <span className="inline-flex items-center gap-1 text-destructive">
                            <TriangleAlert size={14} />
                            Overlaps
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold wrap-anywhere">{item.title}</h3>
                      {item.address && (
                        <p className="mt-1 truncate text-sm text-muted-foreground">
                          {item.address}
                        </p>
                      )}
                      {item.cost_minor !== null && (
                        <p className="mt-1 text-sm">
                          {new Intl.NumberFormat("en-US", {
                            style: "currency",
                            currency: item.currency,
                            currencyDisplay: "code",
                          }).format(
                            item.cost_minor / 10 ** digits(item.currency),
                          )}
                        </p>
                      )}
                    </div>
                    <ChevronDown
                      size={17}
                      className="mt-2 shrink-0 group-open/item:rotate-180"
                    />
                  </summary>
                  <div className="space-y-3 py-3 text-sm wrap-anywhere sm:pl-12">
                    {item.reservations?.map((r) => (
                      <Link
                        key={r.id}
                        className="block"
                        href={"/trips/" + trip.id + "/reservations#" + r.id}
                      >
                        Reservation · {r.name}
                      </Link>
                    ))}
                    {item.description && (
                      <p className="whitespace-pre-wrap">{item.description}</p>
                    )}
                    {item.starts_at && item.ends_at && (
                      <p>
                        Duration ·{" "}
                        {(Date.parse(item.ends_at) -
                          Date.parse(item.starts_at)) /
                          60000}{" "}
                        min
                      </p>
                    )}
                    {item.notes && (
                      <p className="whitespace-pre-wrap">
                        <strong>Notes</strong> · {item.notes}
                      </p>
                    )}
                    {link && (
                      <a
                        className="flex items-center gap-2"
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MapPin size={16} className="shrink-0" />
                        {item.address ||
                          item.latitude + ", " + item.longitude}{" "}
                        ↗
                      </a>
                    )}
                    {site && (
                      <a
                        href={site}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2"
                      >
                        <ExternalLink size={16} />
                        Booking or website
                      </a>
                    )}
                    {edit && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          disabled={pending}
                          className="trip-button"
                          onClick={() => edit({ kind: "edit", item })}
                        >
                          <Pencil size={14} />
                          Edit
                        </button>
                        <button
                          disabled={pending}
                          className="trip-button"
                          onClick={() => edit({ kind: "move", item })}
                        >
                          Move
                        </button>
                        <button
                          disabled={pending}
                          className="trip-button"
                          onClick={() => edit({ kind: "duplicate", item })}
                        >
                          <Copy size={14} />
                          Duplicate
                        </button>
                        <button
                          disabled={pending}
                          className="trip-button text-destructive"
                          onClick={() => edit({ kind: "delete", item })}
                        >
                          <Trash2 size={14} />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
        {edit ? (
          <button
            disabled={pending}
            className="flex min-h-12 w-full items-center gap-2 px-5 text-sm font-bold text-primary hover:underline"
            aria-label={"Add activity to " + heading}
            onClick={() => edit({ kind: "create", day })}
          >
            <Plus size={16} />
            Add activity
          </button>
        ) : (
          !rows.length && <p className="p-4 text-sm">No activities</p>
        )}
      </details>
    </section>
  );
}
