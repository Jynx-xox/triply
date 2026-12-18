import Link from "next/link";
import { ArrowLeft, Paperclip, Ticket, MapPin } from "lucide-react";
import { reservations } from "@/server/reservations";
import { BookingEditor } from "@/features/reservations/BookingEditor";
import { TripForm } from "@/components/TripForm";
import { wallTime } from "@/features/reservations/model";
import { webLink } from "@/features/itinerary/model";
import { amount } from "@/features/trips/model";

export default async function Reservations({
  params,
}: PageProps<"/trips/[tripId]/reservations">) {
  const { trip, actor, role, bookings, activities } = await reservations(
    (await params).tripId,
  );
  const base = "/trips/" + trip.id,
    path = base + "/bookings";
  const props = {
    path,
    zone: trip.time_zone,
    currency: trip.currency,
    activities,
  };
  return (
    <div className="space-y-6">
      <Link href={base} className="inline-flex items-center gap-2 text-sm">
        <ArrowLeft size={16} />
        {trip.title}
      </Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Reservations
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Times in {trip.time_zone.replaceAll("_", " ")}
          </p>
        </div>
        {role !== "viewer" && <BookingEditor {...props} />}
      </header>
      {!bookings.length && (
        <div className="rounded-3xl border p-10 text-center">
          <Ticket className="mx-auto mb-4 text-primary" size={32} />
          <h2 className="font-bold">No reservations to show</h2>
        </div>
      )}
      {bookings.map((b) => {
        const edit =
          role === "owner" || (role === "editor" && actor === b.creator);
        const activity = activities.find((a) => a.id === b.activity_id);
        const fields = { id: b.id, revision: b.revision };
        const site = b.website && webLink(b.website);
        const files = b.reservation_files;
        return (
          <article
            key={b.id}
            id={b.id}
            className="scroll-mt-6 overflow-hidden rounded-3xl border target:border-primary"
          >
            <div className="grid gap-3 bg-muted p-5 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="min-w-0">
                <p className="text-sm font-bold text-primary">{b.kind}</p>
                <h2 className="text-xl font-extrabold wrap-anywhere">
                  {b.name}
                </h2>
              </div>
              <div className="border-t border-dashed border-input pt-3 text-sm tabular-nums sm:border-t-0 sm:border-l-2 sm:pt-0 sm:pl-4">
                <strong>{wallTime(b.starts_local)}</strong>
                {b.ends_local && <p>to {wallTime(b.ends_local)}</p>}
              </div>
            </div>
            <div className="space-y-4 p-5 text-sm wrap-anywhere">
              <div className="flex flex-wrap gap-x-8 gap-y-3">
                {b.confirmation && (
                  <div>
                    <p className="trip-label">Confirmation</p>
                    <strong className="font-mono text-base">
                      {b.confirmation}
                    </strong>
                  </div>
                )}
                {b.cost_minor !== null && (
                  <div>
                    <p className="trip-label">Total</p>
                    <strong>
                      {b.currency} {amount(b.cost_minor, b.currency)}
                    </strong>
                  </div>
                )}
                <div>
                  <p className="trip-label">Visible to</p>
                  {b.shared ? "All trip members" : "Creator and trip owner"}
                </div>
              </div>
              {b.address && (
                <p className="flex gap-2">
                  <MapPin size={16} className="shrink-0" />
                  {b.address}
                </p>
              )}
              {b.notes && <p className="whitespace-pre-wrap">{b.notes}</p>}
              {site && (
                <a
                  className="block"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={site}
                >
                  Open booking ↗
                </a>
              )}
              {activity && (
                <Link
                  className="block"
                  href={
                    base +
                    "/itinerary?activity=" +
                    activity.id +
                    "#" +
                    activity.id
                  }
                >
                  Itinerary · {activity.title}
                </Link>
              )}
              {(!!files.length || edit) && (
                <details className="border-y py-3">
                  <summary className="cursor-pointer font-bold">
                    <Paperclip size={15} className="mx-1 inline" /> Documents (
                    {files.length})
                  </summary>
                  {files.map((f) => (
                    <div
                      key={f.id}
                      className="mt-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <a href={base + "/documents/" + f.id} download>
                        {f.filename} · {Math.ceil(f.bytes / 1000)} KB
                      </a>
                      {edit && (
                        <TripForm
                          path={path}
                          label="Remove file"
                          confirm="Permanently remove this document?"
                          fields={{ ...fields, action: "remove", fileId: f.id }}
                        />
                      )}
                    </div>
                  ))}
                  {edit && files.length < 3 && (
                    <TripForm
                      path={path}
                      label="Attach file"
                      fields={{ ...fields, action: "attach" }}
                      className="mt-4 flex flex-wrap items-center gap-3"
                    >
                      <label className="min-w-0">
                        PDF, JPEG, PNG or WebP · up to 2 MB each, 3 files per
                        reservation
                        <input
                          required
                          type="file"
                          className="mt-2 block w-full text-sm file:mr-3 file:rounded-lg file:bg-muted file:p-2"
                          name="file"
                          accept="application/pdf,image/png,image/jpeg,image/webp"
                        />
                      </label>
                    </TripForm>
                  )}
                </details>
              )}
              {edit && (
                <div className="flex flex-wrap gap-2">
                  <BookingEditor {...props} booking={b} key={b.revision} />
                  {b.shared && !b.activity_id && (
                    <TripForm
                      path={path}
                      fields={{
                        ...fields,
                        action: "schedule",
                        tripRevision: trip.revision,
                      }}
                      label="Add to itinerary"
                    />
                  )}
                  <TripForm
                    path={path}
                    fields={{ ...fields, action: "delete" }}
                    confirm="Delete this reservation for everyone? The itinerary activity will stay."
                    label="Delete reservation"
                    disabled={!!files.length}
                  />
                  {!!files.length && (
                    <p className="w-full text-muted-foreground">
                      Remove attachments before deleting the reservation.
                    </p>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
