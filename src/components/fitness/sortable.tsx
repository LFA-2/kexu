"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TAP } from "@/components/fitness/ui";
import { GripVertical } from "lucide-react";

/** `size`: how far the other rows step aside */
type Drag = { from: number; to: number; dy: number; size: number };
type Grab = {
  from: number;
  /** Where the finger went down, and where it is now */
  y: number;
  pointerY: number;
  scroll: number;
  tops: number[];
  heights: number[];
  scroller: HTMLElement | null;
};

/** The list scrolls by itself when the finger is this close to its edge. */
const EDGE = 72;
const GAP = 8;

function scrollParent(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Put one of these in every row of a SortableList. Arrow keys move the row too. */
export function DragHandle({ label }: { label: string }) {
  return (
    <button
      type="button"
      data-drag-handle
      data-base-ui-swipe-ignore=""
      aria-label={`${label}，拖曳調整順序`}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex w-9 shrink-0 cursor-grab touch-none items-center justify-center self-stretch rounded-lg text-muted-foreground outline-none focus-visible:bg-wash ${TAP}`}
      style={{ touchAction: "none" }}
    >
      <GripVertical className="size-5" />
    </button>
  );
}

export function SortableList<T>({
  items,
  keyOf,
  onMove,
  children,
}: {
  items: T[];
  keyOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  children: (item: T, index: number, dragging: boolean) => ReactNode;
}) {
  const list = useRef<HTMLUListElement>(null);
  const grab = useRef<Grab | null>(null);
  const frame = useRef(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const rowOf = (target: EventTarget) => {
    const handle = (target as HTMLElement).closest?.<HTMLElement>("[data-drag-handle]");
    const rows = [...(list.current?.children ?? [])] as HTMLElement[];
    return { handle, rows, index: handle ? rows.findIndex((r) => r.contains(handle)) : -1 };
  };

  function follow() {
    const g = grab.current;
    if (!g) return;
    const { from, tops, heights } = g;
    const dy = g.pointerY - g.y + (g.scroller ? g.scroller.scrollTop - g.scroll : 0);
    const middle = tops[from] + dy + heights[from] / 2;
    let to = from;
    tops.forEach((top, i) => {
      const half = top + heights[i] / 2;
      if (i > from && middle > half) to = Math.max(to, i);
      if (i < from && middle < half) to = Math.min(to, i);
    });
    setDrag({ from, to, dy, size: heights[from] + GAP });
  }

  function autoScroll() {
    const g = grab.current;
    if (!g?.scroller) return;
    const box = g.scroller.getBoundingClientRect();
    const over =
      g.pointerY < box.top + EDGE
        ? g.pointerY - box.top - EDGE
        : g.pointerY > box.bottom - EDGE
          ? g.pointerY - box.bottom + EDGE
          : 0;
    if (over !== 0) {
      const before = g.scroller.scrollTop;
      g.scroller.scrollTop += Math.max(-12, Math.min(12, over / 6));
      if (g.scroller.scrollTop !== before) follow();
    }
    frame.current = requestAnimationFrame(autoScroll);
  }

  function drop(commit: boolean) {
    if (!grab.current) return;
    cancelAnimationFrame(frame.current);
    grab.current = null;
    setDrag(null);
    if (drag && commit && drag.to !== drag.from) onMove(drag.from, drag.to);
  }

  const shift = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    if (drag.from < i && i <= drag.to) return -drag.size;
    if (drag.to <= i && i < drag.from) return drag.size;
    return 0;
  };

  return (
    <ul
      ref={list}
      className="relative flex flex-col gap-2"
      onPointerDown={(e) => {
        const { handle, rows, index } = rowOf(e.target);
        if (e.button !== 0 || !handle || index < 0) return;
        handle.setPointerCapture(e.pointerId);
        const scroller = scrollParent(list.current);
        grab.current = {
          from: index,
          y: e.clientY,
          pointerY: e.clientY,
          scroll: scroller?.scrollTop ?? 0,
          tops: rows.map((r) => r.offsetTop),
          heights: rows.map((r) => r.offsetHeight),
          scroller,
        };
        follow();
        frame.current = requestAnimationFrame(autoScroll);
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        grab.current.pointerY = e.clientY;
        follow();
      }}
      onPointerUp={() => drop(true)}
      onPointerCancel={() => drop(false)}
      onKeyDown={(e) => {
        const { index } = rowOf(e.target);
        const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : -1;
        if (index < 0 || to < 0 || to >= items.length) return;
        e.preventDefault();
        onMove(index, to);
      }}
    >
      {items.map((item, i) => (
        <li
          key={keyOf(item)}
          className={
            drag?.from === i
              ? "relative z-10"
              : drag
                ? "transition-transform duration-150 motion-reduce:transition-none"
                : ""
          }
          style={drag ? { transform: `translateY(${shift(i)}px)` } : undefined}
        >
          {children(item, i, drag?.from === i)}
        </li>
      ))}
    </ul>
  );
}

export function moveItem<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}
