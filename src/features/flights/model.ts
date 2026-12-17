export const cabins = ["Economy", "Premium economy", "Business", "First"];
export const stops = ["Any stops", "Nonstop", "Up to 1 stop", "Up to 2 stops"];
export function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function date(value: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}

export function normalize(input: unknown) {
  if (!record(input)) return null;
  const text = (key: string) =>
    String(input[key] ?? "")
      .trim()
      .toUpperCase();
  const departure_id = text("departure_id"),
    arrival_id = text("arrival_id");
  const outbound_date = text("outbound_date"),
    return_date = text("return_date");
  const currency = text("currency"),
    travel_class = text("travel_class"),
    adults = text("adults"),
    stops = text("stops") || "0";
  const airlines = [
    ...new Set(
      text("include_airlines")
        .split(/[\s,]+/)
        .filter(Boolean),
    ),
  ].sort();
  if (
    !/^[A-Z]{3}$/.test(departure_id) ||
    !/^[A-Z]{3}$/.test(arrival_id) ||
    departure_id === arrival_id ||
    !date(outbound_date) ||
    (return_date && (!date(return_date) || return_date < outbound_date)) ||
    !Intl.supportedValuesOf("currency").includes(currency) ||
    !/^([1-9])$/.test(adults) ||
    !/^[1-4]$/.test(travel_class) ||
    !/^[0-3]$/.test(stops) ||
    airlines.length > 10 ||
    airlines.some((a) => !/^(?:[A-Z][A-Z0-9]|[0-9][A-Z])$/.test(a))
  )
    return null;
  return {
    departure_id,
    arrival_id,
    outbound_date,
    ...(return_date ? { return_date } : {}),
    currency,
    travel_class,
    adults,
    stops,
    include_airlines: airlines.join(","),
  };
}
export type Criteria = NonNullable<ReturnType<typeof normalize>>;

export function parameters(c: Criteria) {
  const { include_airlines, ...fields } = c;
  return {
    engine: "google_flights",
    hl: "en",
    gl: "us",
    type: c.return_date ? "1" : "2",
    ...fields,
    ...(include_airlines ? { include_airlines } : {}),
  };
}

export function publicSearch(c: Criteria) {
  const query = [
    "Flights from",
    c.departure_id,
    "to",
    c.arrival_id,
    "on",
    c.outbound_date,
    c.return_date ? "return " + c.return_date : "one way",
    c.adults + " adults",
    cabins[Number(c.travel_class) - 1],
    stops[Number(c.stops)],
    c.include_airlines,
  ].join(" ");
  return (
    "https://www.google.com/travel/flights?" +
    new URLSearchParams({ q: query, curr: c.currency, hl: "en" })
  );
}

export function displayTime(value: string) {
  return new Date(value).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export const states: Record<string, string> = {
  ok: "Search completed.",
  cached: "Using the latest result from the past hour.",
  cooldown: "Refresh requested too soon. Please wait a few minutes.",
  busy: "Another check is running. Try again later.",
  idle: "No active search is due. Check the flight and trip dates.",
  limited: "Hourly limit reached. Checks are temporarily paused.",
  quota: "Search allowance unavailable. Checks are paused.",
  account:
    "Free plan or remaining allowance could not be verified. Check your SerpApi account.",
  failed: "The provider did not respond. A later check will try again.",
  unavailable: "No comparable fare was returned.",
  disabled: "External checks are disabled. See Settings for setup.",
  invalid: "Invalid search settings. Edit this tracker.",
  configuration: "Check the flight job secret and database setup.",
};
