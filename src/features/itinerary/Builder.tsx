"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ListOrdered,
  Map as MapIcon,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  type Activity,
  type Schedule,
  categories,
  conflicts,
  dayIndex,
  addDays,
  label,
  mapLink,
} from "./model";
import { Editor, type Edit } from "./Editor";
import { Day } from "./Day";
import { Calendar } from "./Calendar";
import { ActivityMap } from "./Map";
import { dates } from "@/features/trips/model";

function group(rows: Activity[]) {
  const result = new Map<string, Activity[]>();
  for (const item of rows) {
    const key = item.day ?? "";
    const list = result.get(key) ?? [];
    list.push(item);
    result.set(key, list);
  }
  return result;
}

const views = [
  ["Timeline", ListOrdered],
  ["Calendar", CalendarDays],
  ["Map", MapIcon],
] as const;
const pageSize = 14;

export function Builder({
  target,
  trip,
  rows,
  editable,
}: {
  target?: string;
  trip: Schedule;
  rows: Activity[];
  editable: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const editingRevision = useRef(trip.revision);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [view, setView] = useState("Timeline");
  const [focus, choose] = useState(
    rows.find((a) => a.id === target)?.day ?? trip.start_date,
  );
  const selected =
    focus < trip.start_date || focus > trip.end_date ? trip.start_date : focus;
  const [query, search] = useState("");
  const [category, filter] = useState("");
  const needle = query.trim().toLowerCase();
  const all = useMemo(() => group(rows), [rows]);
  const overlaps = useMemo(() => conflicts(rows), [rows]);
  const visible = rows.filter(
    (a) =>
      (!category || a.category === category) &&
      [a.title, a.description, a.address, a.category, a.notes, a.website]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const byDay = group(visible);
  const total = dayIndex(trip.start_date, trip.end_date) + 1;
  const offset =
    Math.floor(dayIndex(trip.start_date, selected) / pageSize) * pageSize;
  const filtered = !!(needle || category);
  const days = filtered
    ? [...byDay.keys()].filter(Boolean)
    : Array.from({ length: Math.min(pageSize, total - offset) }, (_, i) =>
        addDays(trip.start_date, offset + i),
      );
  function save(data: FormData) {
    if (pending) return;
    data.set(
      "revision",
      String(edit ? editingRevision.current : trip.revision),
    );
    setError("");
    setMessage("");
    start(async () => {
      try {
        const response = await fetch("/trips/" + trip.id + "/activities", {
          method: "POST",
          body: data,
        });
        if (!response.ok) {
          const failure = await response.json();
          setError(failure.error || "Could not save.");
          return;
        }
        const next = data.get("day");
        if (typeof next === "string" && next) choose(next);
        router.refresh();
        setEdit(null);
        setMessage("Itinerary saved");
      } catch {
        setError(
          "Couldn’t confirm the change. Check your connection and reload before retrying.",
        );
      }
    });
  }
  function open(action: Edit | { kind: "duplicate"; item: Activity }) {
    setError("");
    if (action.kind === "duplicate") {
      const data = new FormData();
      data.set("operation", "duplicate");
      data.set("id", action.item.id);
      save(data);
    } else {
      editingRevision.current = trip.revision;
      setEdit(action);
    }
  }
  function move(item: Activity, day: string, slot: number) {
    const data = new FormData();
    data.set("operation", "move");
    data.set("id", item.id);
    data.set("position", String(slot));
    data.set("day", day);
    save(data);
  }
  function section(day: string) {
    const items = byDay.get(day) ?? [];
    return (
      <Day
        target={target}
        key={day}
        day={day}
        rows={items}
        trip={trip}
        count={all.get(day)?.length ?? 0}
        overlaps={overlaps}
        edit={editable ? open : undefined}
        move={move}
        pending={pending}
      />
    );
  }
  const pins = visible.flatMap((a) =>
    a.latitude === null || a.longitude === null
      ? []
      : [{ lat: a.latitude, lng: a.longitude, title: a.title }],
  );
  const links = visible.filter((a) => mapLink(a));
  return (
    <div className="space-y-3 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
          Itinerary
        </h1>
        {editable ? (
          <button
            disabled={pending}
            className="trip-button primary"
            onClick={() => open({ kind: "create", day: selected })}
          >
            <Plus size={17} />
            Add activity
          </button>
        ) : (
          <span>View only</span>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {dates(trip)} · {trip.time_zone.replaceAll("_", " ")}
      </p>
      <div className="grid grid-cols-3 gap-1 border-b sm:flex sm:gap-2">
        {views.map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={view === name}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 border-b-2 border-transparent px-1 text-sm font-bold text-muted-foreground aria-pressed:border-primary aria-pressed:text-primary sm:px-3"
            onClick={() => setView(name)}
          >
            <Icon size={15} className="hidden min-[370px]:block" />
            {name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex min-h-11 min-w-0 flex-[1_1_12rem] items-center gap-2 rounded-xl border px-3 focus-within:ring-2 focus-within:ring-primary">
          <Search size={17} />
          <input
            type="search"
            aria-label="Search activities"
            className="min-w-0 flex-1 outline-none"
            placeholder="Search activities"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter category"
          className="min-h-11 min-w-0 flex-auto rounded-xl border bg-background px-3 text-sm font-semibold sm:flex-none"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {filtered && (
          <button
            className="trip-button"
            onClick={() => {
              search("");
              filter("");
            }}
          >
            Clear
          </button>
        )}
      </div>
      <p role="status" className="sr-only">
        {pending ? "Saving…" : message}
      </p>
      {error && !edit && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {filtered && (
        <p role="status" className="text-sm">
          {visible.length} matching{" "}
          {visible.length === 1 ? "activity" : "activities"}
        </p>
      )}
      {view === "Map" ? (
        <>
          {pins.length ? (
            <ActivityMap
              key={pins.map((p) => p.lat + "," + p.lng).join(";")}
              points={pins}
            />
          ) : (
            <p className="rounded-xl bg-muted p-5">
              No matching activities with coordinates. Set a pin or enter
              coordinates in the activity editor.
            </p>
          )}
          <ul className="divide-y">
            {links.map((a) => (
              <li key={a.id} className="py-3 wrap-anywhere">
                <a
                  href={mapLink(a) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {a.title} ↗
                </a>
                <p className="text-sm text-muted-foreground">
                  {a.day ? label(a.day) : "Unscheduled"} ·{" "}
                  {a.address || a.latitude + ", " + a.longitude}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          {view === "Calendar" ? (
            <>
              <Calendar
                trip={trip}
                selected={selected}
                choose={choose}
                byDay={byDay}
                all={all}
              />
              {section(selected)}
            </>
          ) : (
            <>
              {!filtered && total > pageSize && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    className="trip-button"
                    aria-label="Previous days"
                    disabled={!offset}
                    onClick={() => choose(addDays(trip.start_date, offset - 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <input
                    aria-label="Go to date"
                    type="date"
                    min={trip.start_date}
                    max={trip.end_date}
                    value={selected}
                    onChange={(e) => {
                      if (e.target.value && e.target.validity.valid)
                        choose(e.target.value);
                    }}
                  />
                  <button
                    className="trip-button"
                    aria-label="Next days"
                    disabled={offset + pageSize >= total}
                    onClick={() =>
                      choose(addDays(trip.start_date, offset + pageSize))
                    }
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
              {days.map(section)}
            </>
          )}
          {(!filtered || byDay.has("")) && section("")}
        </>
      )}
      {editable && edit && (
        <Editor
          edit={edit}
          trip={trip}
          all={all}
          pending={pending}
          error={error}
          close={() => {
            setEdit(null);
            setError("");
          }}
          save={save}
        />
      )}
    </div>
  );
}
