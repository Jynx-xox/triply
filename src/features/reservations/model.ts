import type { Tables } from "@/server/supabase/database.types";
export const kinds = [
  "Flight",
  "Hotel",
  "Car rental",
  "Train",
  "Bus",
  "Restaurant",
  "Activity",
];
export type Booking = Tables<"reservations">;
export function wallTime(value: string) {
  return value.slice(0, 16).replace("T", " ");
}
export function localInput(value: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return false;
  const utc = new Date(value + "Z");
  return (
    Number.isFinite(utc.getTime()) && utc.toISOString().slice(0, 16) === value
  );
}
