import Image from "next/image";
import { themes, type Trip } from "./model";

export function Cover({
  trip,
  theme = trip?.theme,
}: {
  trip?: Trip;
  theme?: string;
}) {
  const color = themes.find((t) => t.name === theme) ?? themes[0]!;
  if (trip?.has_cover)
    return (
      <Image
        src={`/trips/${trip.id}/cover?v=${trip.revision}`}
        alt=""
        fill
        unoptimized
        className="object-cover"
      />
    );
  return (
    <svg
      viewBox="0 0 640 240"
      className="size-full"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <path fill={color.sky} d="M0 0h640v240H0z" />
      <circle cx="422" cy="105" r="53" fill="#fff8dc" />
      <path
        fill={color.hills}
        d="M0 94L78 58l43 18 67-43 125 78 59-22 73 39 121-80 74 13v160H0Z"
      />
      <path
        fill="white"
        opacity=".82"
        d="M154 55l34-22 48 30-36-11-7 6-9-12zM482 45q12-10 24-5 8-22 36-5 24-4 32 10z"
      />
      <path
        fill={color.land}
        d="M0 66q97 11 177 66l131 22H0zM640 88l-126 36-75 27h201z"
      />
      <path fill={color.hills} d="M0 151h640v89H0z" />
      <path
        fill={color.sky}
        d="M0 149h640v19l-239 4 124 5-235 16 62-12-147-4 81-8H0z"
      />
      <path
        fill={color.land}
        d="M0 145l97 10 78 47 121 38H0zM640 161l-170 63-124 16h294z"
      />
      <g transform="translate(0 -17)">
        <path fill={color.land} d="M342 202h64l-9 8h-46z" />
        <path fill="#fff9eb" d="M376 145v53h-30zM380 158v40h21z" />
      </g>
      <path
        stroke={color.land}
        strokeLinecap="round"
        fill="none"
        strokeWidth="3"
        d="M284 72q9-1 14 6 3-9 11-11m12-13q7 0 10 6 4-7 10-8"
      />
    </svg>
  );
}
