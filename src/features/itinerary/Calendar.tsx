import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addDays,
  dayIndex,
  label,
  type Activity,
  type Schedule,
} from "./model";

export function Calendar({
  trip,
  selected,
  choose,
  byDay,
  all,
}: {
  trip: Schedule;
  selected: string;
  choose: (day: string) => void;
  byDay: Map<string, Activity[]>;
  all: Map<string, Activity[]>;
}) {
  const first = selected.slice(0, 7) + "-01";
  const end = new Date(first);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  const last = end.toISOString().slice(0, 10);
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  return (
    <section
      aria-label="Trip calendar"
      className="overflow-hidden rounded-2xl border"
    >
      <div className="flex items-center justify-between p-2">
        <button
          className="trip-button"
          aria-label="Previous month"
          disabled={first <= trip.start_date}
          onClick={() => choose(addDays(first, -1))}
        >
          <ChevronLeft size={18} />
        </button>
        <h2 className="font-bold">{label(first, true)}</h2>
        <button
          className="trip-button"
          aria-label="Next month"
          disabled={last >= trip.end_date}
          onClick={() => choose(addDays(last, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-px bg-border text-center">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => (
          <span key={w} className="bg-muted py-2 text-xs font-bold">
            {w}
          </span>
        ))}
        {Array.from(
          { length: Math.ceil((offset + dayIndex(first, last) + 1) / 7) * 7 },
          (_, i) => {
            const d = i - offset;
            if (d < 0 || d > dayIndex(first, last))
              return <div key={i} className="bg-background" />;
            const day = addDays(first, d);
            const allowed = day >= trip.start_date && day <= trip.end_date;
            const items = byDay.get(day) ?? [];
            const props = allowed
              ? {
                  "data-drop-day": day,
                  "data-last": (all.get(day)?.length ?? 0) + 1,
                }
              : {};
            return (
              <button
                key={day}
                disabled={!allowed}
                {...props}
                aria-label={label(day) + ", " + items.length + " activities"}
                aria-pressed={day === selected}
                className="flex min-h-14 min-w-0 flex-col items-center gap-1 bg-background py-2 text-sm hover:bg-muted disabled:text-muted-foreground/45 aria-pressed:bg-primary aria-pressed:text-primary-foreground lg:min-h-24 lg:items-start lg:px-2"
                onClick={() => choose(day)}
              >
                <span className="font-bold">{d + 1}</span>
                {items.length > 0 && (
                  <>
                    <span className="text-xs lg:hidden">{items.length}</span>
                    {items.slice(0, 2).map((a) => (
                      <span
                        key={a.id}
                        className="hidden max-w-full truncate text-xs lg:block"
                      >
                        {a.title}
                      </span>
                    ))}
                    {items.length > 2 && (
                      <span className="hidden text-xs lg:block">
                        +{items.length - 2}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          },
        )}
      </div>
    </section>
  );
}
