"use client";

import { GripVertical } from "lucide-react";
import { useEffect, useRef, type PointerEvent } from "react";
import type { Activity } from "./model";

export type Move = (item: Activity, day: string, slot: number) => void;

function targetAt(x: number, y: number, source: Activity) {
  const hit = document.elementFromPoint(x, y);
  const area = hit?.closest<HTMLElement>("[data-drop-day]");
  if (!area) return null;
  const day = area.dataset.dropDay ?? "";
  const row = hit?.closest<HTMLElement>("[data-slot]");
  let slot = Number(area.dataset.last);
  let edge = "day";
  if (row) {
    const box = row.getBoundingClientRect();
    const after = y > box.top + box.height / 2;
    slot = Number(row.dataset.slot) + Number(after);
    edge = after ? "after" : "before";
  }
  if (day === (source.day ?? "") && source.position < slot) slot--;
  return { day, slot, node: row ?? area, edge };
}

export function MoveHandle({
  item,
  move,
  open,
  disabled,
}: {
  item: Activity;
  move: Move;
  open: () => void;
  disabled: boolean;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const marker = useRef<HTMLElement | null>(null);
  const ghost = useRef<HTMLSpanElement>(null);
  const frame = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );
  function clear() {
    if (marker.current) delete marker.current.dataset.drop;
    marker.current = null;
    cancelAnimationFrame(frame.current);
  }
  function track(x: number, y: number) {
    clear();
    if (!ghost.current || !start.current) return;
    ghost.current.hidden = false;
    ghost.current.style.left =
      Math.max(6, Math.min(x + 12, window.innerWidth - 190)) + "px";
    ghost.current.style.top = y - 40 + "px";
    const dest = targetAt(x, y, item);
    if (dest) {
      marker.current = dest.node;
      dest.node.dataset.drop = dest.edge;
    }
    const speed =
      y < 75
        ? -12
        : y > window.innerHeight - (window.innerWidth < 768 ? 145 : 70)
          ? 12
          : 0;
    if (speed)
      frame.current = requestAnimationFrame(() => {
        window.scrollBy(0, speed);
        track(x, y);
      });
  }
  function finish(e: PointerEvent<HTMLButtonElement>) {
    if (start.current && dragging.current && e.type === "pointerup") {
      const dest = targetAt(e.clientX, e.clientY, item);
      if (
        dest &&
        (dest.day !== (item.day ?? "") || dest.slot !== item.position)
      )
        move(item, dest.day, dest.slot);
    }
    clear();
    if (ghost.current) ghost.current.hidden = true;
    start.current = null;
  }
  return (
    <>
      <button
        disabled={disabled}
        aria-label={"Move " + item.title}
        title="Drag or choose position"
        className="grid size-12 shrink-0 touch-none select-none bg-muted sm:bg-transparent place-items-center rounded-xl text-muted-foreground hover:bg-muted active:cursor-grabbing"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          dragging.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const p = start.current;
          if (!p || !e.isPrimary) return;
          if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6)
            dragging.current = true;
          if (dragging.current) track(e.clientX, e.clientY);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerUp={finish}
        onLostPointerCapture={finish}
        onPointerCancel={finish}
        onClick={(e) => {
          if (!dragging.current || e.detail === 0) open();
        }}
      >
        <GripVertical size={21} />
      </button>
      <span
        ref={ghost}
        hidden
        className="pointer-events-none fixed z-50 w-44 truncate rounded-xl bg-primary px-3 py-2 text-sm font-bold text-primary-foreground shadow-lg"
      >
        {item.title}
      </span>
    </>
  );
}
