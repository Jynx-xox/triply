import { TripEditor } from "./TripEditor";
import type { Trip } from "./model";

export function TripForm({ trip }: { trip?: Trip }) {
  return (
    <TripEditor
      trip={trip}
      zones={["UTC", ...Intl.supportedValuesOf("timeZone")]}
      currencies={Intl.supportedValuesOf("currency")}
    />
  );
}
