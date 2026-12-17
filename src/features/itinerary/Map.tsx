"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";

export type Point = { lat: number; lng: number; title: string };
export type MapProps = {
  points: Point[];
  select?: (lat: number, lng: number) => void;
};
const Leaflet = dynamic(() => import("./Leaflet"), {
  ssr: false,
  loading: () => <p role="status">Loading map…</p>,
});

class MapBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="status">
        Map unavailable. Use the address or coordinates instead.
      </p>
    ) : (
      this.props.children
    );
  }
}
export function ActivityMap(props: MapProps) {
  return (
    <MapBoundary>
      <Leaflet {...props} />
    </MapBoundary>
  );
}
