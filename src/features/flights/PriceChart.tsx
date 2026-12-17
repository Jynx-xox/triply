"use client";
import {
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import { displayTime } from "./model";

export default function PriceChart({
  points,
  currency,
}: {
  points: { time: number; value: number }[];
  currency: string;
}) {
  const format = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  });
  return (
    <div
      className="h-48 min-w-0 text-xs"
      aria-label={"Recorded prices in " + currency}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ right: 20, top: 12 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="time"
            type="number"
            domain={["dataMin", "dataMax"]}
            tickFormatter={(v) => new Date(v).toISOString().slice(5, 10)}
            minTickGap={36}
          />
          <YAxis domain={["auto", "auto"]} width={68} />
          <Tooltip
            contentStyle={{ background: "var(--background)" }}
            formatter={(v) => format.format(Number(v))}
            labelFormatter={(v) =>
              displayTime(new Date(Number(v)).toISOString())
            }
          />
          <Line
            type="linear"
            dataKey="value"
            name={currency}
            stroke="var(--primary)"
            strokeWidth={2.5}
            dot={points.length < 30}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
