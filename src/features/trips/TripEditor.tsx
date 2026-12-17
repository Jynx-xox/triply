"use client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Plus, X } from "lucide-react";
import { type Trip, amount, locations, themes } from "./model";
import { Cover } from "./Cover";
import { useTripMutation } from "./useTripMutation";

export function TripEditor({
  trip,
  zones,
  currencies,
}: {
  trip?: Trip;
  zones: string[];
  currencies: string[];
}) {
  const back = trip ? "/trips/" + trip.id : "/trips";
  const [places, setPlaces] = useState(trip ? locations(trip) : [""]);
  const [theme, setTheme] = useState(trip?.theme ?? "Lagoon");
  const [preview, setPreview] = useState("");
  const [removed, remove] = useState(false);
  const [imageError, setImageError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const { pending, error, save } = useTripMutation();
  const zone = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!trip && zone.current && zones.includes(local))
      zone.current.value = local;
  }, [zones, trip]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <div className="mx-auto max-w-2xl">
      <Link href={back} className="inline-flex items-center gap-2 text-sm">
        <ArrowLeft size={16} />
        {trip ? "Trip overview" : "My trips"}
      </Link>
      <h1 className="my-6 text-3xl font-extrabold tracking-tight">
        {trip ? "Edit trip" : "New trip"}
      </h1>
      <form
        method="post"
        action="/trips/manage"
        encType="multipart/form-data"
        className="trip-editor space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save(new FormData(event.currentTarget));
        }}
      >
        <input type="hidden" name="action" value={trip ? "edit" : "create"} />
        {trip && (
          <>
            <input type="hidden" name="id" value={trip.id} />
            <input type="hidden" name="revision" value={trip.revision} />
          </>
        )}
        <label>
          Trip name
          <input
            name="title"
            required
            maxLength={120}
            defaultValue={trip?.title}
          />
        </label>
        <fieldset className="space-y-2">
          <legend className="mb-2">Destinations</legend>
          {places.map((place, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                name="place"
                aria-label={"Destination " + (index + 1)}
                value={place}
                onChange={(e) =>
                  setPlaces(
                    places.map((p, i) => (i === index ? e.target.value : p)),
                  )
                }
                required
                maxLength={200}
              />
              {places.length > 1 && (
                <button
                  type="button"
                  aria-label={"Remove destination " + (index + 1)}
                  className="trip-button"
                  onClick={() =>
                    setPlaces(places.filter((_, i) => i !== index))
                  }
                >
                  <X size={16} />
                </button>
              )}
            </div>
          ))}
          {places.length < 20 && (
            <button
              type="button"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary"
              onClick={() => setPlaces([...places, ""])}
            >
              <Plus size={16} />
              Add destination
            </button>
          )}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <label>
            Start date
            <input
              type="date"
              required
              name="start_date"
              defaultValue={trip?.start_date}
            />
          </label>
          <label>
            End date
            <input
              type="date"
              required
              name="end_date"
              defaultValue={trip?.end_date}
            />
          </label>
          <label className="sm:col-span-2">
            Trip time zone
            <select
              ref={zone}
              name="time_zone"
              defaultValue={trip?.time_zone ?? "UTC"}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Currency
            <select name="currency" defaultValue={trip?.currency ?? "USD"}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Estimated budget{" "}
            <span className="font-normal text-muted-foreground">
              (optional)
            </span>
            <input
              name="budget"
              inputMode="decimal"
              maxLength={20}
              defaultValue={
                trip ? amount(trip.budget_minor, trip.currency) : ""
              }
            />
          </label>
        </div>
        <fieldset>
          <legend className="mb-3">Trip cover</legend>
          <div className="relative aspect-[5/2] overflow-hidden rounded-2xl">
            {preview ? (
              <Image
                src={preview}
                fill
                unoptimized
                alt="Selected cover"
                className="object-cover"
              />
            ) : (
              <Cover trip={removed ? undefined : trip} theme={theme} />
            )}
          </div>
          <div className="my-3 flex flex-wrap gap-1">
            {themes.map((t) => (
              <label
                key={t.name}
                title={t.name}
                className="grid size-11 cursor-pointer place-items-center"
              >
                <input
                  name="theme"
                  className="peer sr-only"
                  type="radio"
                  aria-label={t.name}
                  value={t.name}
                  checked={theme === t.name}
                  onChange={() => setTheme(t.name)}
                />
                <span
                  className="grid size-8 place-items-center rounded-full text-white ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-4"
                  style={{ backgroundColor: t.land }}
                >
                  {theme === t.name && <Check size={17} />}
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="trip-button"
              onClick={() => file.current?.click()}
            >
              Choose image
            </button>
            <input
              hidden
              ref={file}
              type="file"
              name="image"
              aria-label="Cover image"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const img = e.target.files?.[0];
                if (!img) return;
                if (img.size > 3000000) {
                  setImageError("Choose an image under 3 MB.");
                  e.target.value = "";
                  setPreview("");
                  return;
                }
                setImageError("");
                setPreview(URL.createObjectURL(img));
              }}
            />
            {removed && <input type="hidden" name="remove" value="yes" />}
            {(preview || (trip?.has_cover && !removed)) && (
              <button
                type="button"
                className="trip-button"
                onClick={() => {
                  remove(true);
                  setPreview("");
                  if (file.current) file.current.value = "";
                }}
              >
                Use color theme
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            JPEG, PNG or WebP up to 3 MB. Images are cropped to fit.
          </p>
          {imageError && (
            <p role="alert" className="text-destructive">
              {imageError}
            </p>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="font-semibold text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t pt-5">
          <Link className="trip-button" href={back}>
            Cancel
          </Link>
          <button className="trip-button primary" disabled={pending}>
            {pending ? "Saving…" : trip ? "Save changes" : "Create trip"}
          </button>
        </div>
      </form>
    </div>
  );
}
