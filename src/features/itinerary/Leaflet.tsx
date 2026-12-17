"use client";

import { useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
  useMapEvents,
} from "react-leaflet";
import { latLngBounds } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapProps } from "./Map";

function Picker({ select }: Pick<MapProps, "select">) {
  useMapEvents({
    click: ({ latlng }) => select?.(latlng.lat, latlng.wrap().lng),
  });
  return null;
}

export default function Leaflet({ points, select }: MapProps) {
  const [unavailable, setUnavailable] = useState(false);
  const bounds = points.length
    ? latLngBounds(points.map((p) => [p.lat, p.lng]))
    : undefined;
  return (
    <div className="space-y-2">
      {unavailable && (
        <p role="status" className="text-sm font-medium">
          Map tiles unavailable. You can still use coordinates and external map
          links.
        </p>
      )}
      <div className="isolate overflow-hidden rounded-2xl border">
        <MapContainer
          style={{ height: select ? 280 : 380, width: "100%" }}
          bounds={bounds}
          boundsOptions={{ padding: [28, 28], maxZoom: 15 }}
          center={bounds ? undefined : [20, 0]}
          zoom={bounds ? undefined : 2}
          maxZoom={19}
          minZoom={1}
          scrollWheelZoom={false}
        >
          <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            referrerPolicy="origin"
            maxZoom={19}
            eventHandlers={{ tileerror: () => setUnavailable(true) }}
          />
          <Picker select={select} />
          {points.map((p, i) => (
            <CircleMarker
              key={i}
              center={[p.lat, p.lng]}
              radius={9}
              pathOptions={{
                fillColor: "#00695f",
                fillOpacity: 1,
                color: "white",
                weight: 3,
              }}
            >
              <Popup>{p.title}</Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}
