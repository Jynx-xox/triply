"use client";
import dynamic from "next/dynamic";
const Chart = dynamic(() => import("./PriceChart"), {
  ssr: false,
  loading: () => <p role="status">Loading chart…</p>,
});
export function History({
  points,
  currency,
}: {
  points: { time: number; value: number }[];
  currency: string;
}) {
  return <Chart points={points} currency={currency} />;
}
