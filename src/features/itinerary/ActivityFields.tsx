"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { amount } from "@/features/trips/model";
import { categories, type Activity, type Schedule } from "./model";
import { ActivityMap } from "./Map";

export function DayInput({
  trip,
  day,
  change,
}: {
  trip: Schedule;
  day: string;
  change?: (value: string) => void;
}) {
  return (
    <label>
      Date{" "}
      <span className="font-normal text-muted-foreground">
        · Blank for unscheduled
      </span>
      <input
        type="date"
        name="day"
        defaultValue={day}
        min={trip.start_date}
        max={trip.end_date}
        onChange={(e) => change?.(e.target.value)}
      />
    </label>
  );
}

export function ActivityFields({
  trip,
  day,
  item,
}: {
  trip: Schedule;
  day: string;
  item?: Activity;
}) {
  const [duration, setDuration] = useState(!!item?.duration_minutes);
  const [lat, setLat] = useState(item?.latitude?.toString() ?? "");
  const [lng, setLng] = useState(item?.longitude?.toString() ?? "");
  const [picker, open] = useState(false);
  const currency =
    item && item.cost_minor !== null ? item.currency : trip.currency;
  return (
    <>
      <label className="block">
        Title
        <input
          name="title"
          defaultValue={item?.title}
          required
          maxLength={150}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Category
          <select name="category" defaultValue={item?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <DayInput trip={trip} day={day} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Start time
          <input
            name="start_time"
            type="time"
            defaultValue={item?.start_time?.slice(0, 5)}
          />
        </label>
        {duration ? (
          <label>
            Minutes
            <input
              type="number"
              name="duration_minutes"
              min={1}
              max={10080}
              defaultValue={item?.duration_minutes ?? ""}
            />
          </label>
        ) : (
          <label>
            End time
            <input
              name="end_time"
              type="time"
              defaultValue={item?.end_time?.slice(0, 5)}
            />
          </label>
        )}
      </div>
      <div className="text-sm text-muted-foreground">
        <button
          type="button"
          className="mb-1 font-bold text-primary"
          onClick={() => setDuration(!duration)}
        >
          {duration ? "Use end time" : "Use duration"}
        </button>
        <p>
          {trip.time_zone.replaceAll("_", " ")}
          {!duration && " · Earlier end times finish the next day."}
        </p>
      </div>
      <label className="block">
        Description
        <textarea
          name="description"
          defaultValue={item?.description ?? ""}
          maxLength={4000}
        />
      </label>
      <label className="block">
        Address
        <input
          name="address"
          maxLength={500}
          defaultValue={item?.address ?? ""}
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label>
          Latitude
          <input
            name="latitude"
            type="number"
            step="any"
            min={-90}
            max={90}
            value={lat}
            onChange={(e) => setLat(e.target.value)}
          />
        </label>
        <label>
          Longitude
          <input
            name="longitude"
            type="number"
            step="any"
            min={-180}
            max={180}
            value={lng}
            onChange={(e) => setLng(e.target.value)}
          />
        </label>
      </div>
      <button
        type="button"
        className="trip-button"
        aria-expanded={picker}
        onClick={() => open(!picker)}
      >
        <MapPin size={16} />
        {picker ? "Close map" : "Pick on map"}
      </button>
      {picker && (
        <>
          <p className="text-sm">
            Tap the map to set the coordinates or enter them above.
          </p>
          <ActivityMap
            points={
              lat && lng && Math.abs(+lat) <= 90 && Math.abs(+lng) <= 180
                ? [{ lat: +lat, lng: +lng, title: "Selected location" }]
                : []
            }
            select={(x, y) => {
              setLat(x.toFixed(6));
              setLng(y.toFixed(6));
            }}
          />
        </>
      )}
      <label className="block">
        Estimated cost ({currency})
        <input
          name="cost"
          inputMode="decimal"
          maxLength={20}
          defaultValue={item ? amount(item.cost_minor, currency) : ""}
        />
      </label>
      <label className="block">
        Booking or website link
        <input
          name="website"
          type="url"
          placeholder="https://"
          maxLength={2048}
          defaultValue={item?.website ?? ""}
        />
      </label>
      <label className="block">
        Notes
        <textarea
          name="notes"
          maxLength={8000}
          defaultValue={item?.notes ?? ""}
        />
      </label>
    </>
  );
}
