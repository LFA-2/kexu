"use client";

import { useCallback, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from "date-fns";
import { MAIN } from "@/components/charts";
import { toDateKey } from "@/lib/dates";

const GRID = "var(--border)";
const AXIS_TEXT = "var(--muted-foreground)";

/** Charts here are drawn in real pixels, so 11px text is still 11px on a phone. */
function useWidth() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round numbers that cover the range. */
function niceTicks(lo: number, hi: number, count = 3) {
  const raw = (hi - lo || Math.max(1, Math.abs(hi) * 0.1)) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const from = Math.floor(lo / step + 1e-9);
  const to = Math.max(from + 1, Math.ceil(hi / step - 1e-9));
  return Array.from({ length: to - from + 1 }, (_, i) => Math.round((from + i) * step * 1000) / 1000);
}

function Tip({ x, width, children }: { x: number; width: number; children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border/80 bg-popover px-2 py-1 text-xs text-muted-foreground shadow-md"
      style={{ left: Math.max(64, Math.min(width - 64, x)) }}
    >
      {children}
    </div>
  );
}

/** Left and right arrow keys walk through the same values as the pointer. */
const walk = (n: number, hover: number | null, set: (i: number | null) => void) => (e: KeyboardEvent) => {
  if (e.key === "Escape") return set(null);
  const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (!dir || n === 0) return;
  e.preventDefault();
  set(hover === null ? n - 1 : Math.max(0, Math.min(n - 1, hover + dir)));
};

export type TrendPoint = { date: string; value: number; tip?: string };

/** One number over time. The x axis is real time, so gaps in training show as gaps. */
export function TrendChart({
  points,
  from,
  to,
  height = 176,
  format: fmt,
  unit = "",
  lowerIsBetter = false,
  label,
}: {
  /** Oldest first */
  points: TrendPoint[];
  from?: string;
  to?: string;
  height?: number;
  format: (v: number) => string;
  unit?: string;
  lowerIsBetter?: boolean;
  label: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">這段時間沒有資料</p>;

  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const last = points.length - 1;
  // The latest value is written after the end of the line, where nothing can cross it.
  const pad = {
    left: Math.max(...ticks.map((t) => fmt(t).length)) * 6.5 + 10,
    right: fmt(values[last]).length * 7 + 12,
    top: 30,
    bottom: 22,
  };
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;

  const start = parseISO(from ?? points[0].date);
  const days = Math.max(0, differenceInCalendarDays(parseISO(to ?? points[points.length - 1].date), start));
  const xOf = (date: string) =>
    pad.left + (days === 0 ? plotW / 2 : (differenceInCalendarDays(parseISO(date), start) / days) * plotW);
  const yOf = (v: number) => {
    const t = (v - lo) / (hi - lo);
    return pad.top + (lowerIsBetter ? t : 1 - t) * plotH;
  };
  const xs = points.map((p) => xOf(p.date));
  const ys = points.map((p) => yOf(p.value));
  const labels = days === 0 ? 1 : Math.max(2, Math.min(days + 1, Math.floor(plotW / 62)));
  const at = hover !== null && hover < points.length ? hover : null;

  function follow(e: PointerEvent<SVGSVGElement>) {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    xs.forEach((x, i) => {
      if (Math.abs(x - px) < Math.abs(xs[best] - px)) best = i;
    });
    setHover(best);
  }

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <>
          <svg
            width={width}
            height={height}
            className="block touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            role="img"
            aria-label={`${label}，最近一次 ${fmt(values[last])}${unit}`}
            tabIndex={0}
            onPointerDown={follow}
            onPointerMove={follow}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
            onKeyDown={walk(points.length, at, setHover)}
            onBlur={() => setHover(null)}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={yOf(t)} y2={yOf(t)} stroke={GRID} strokeWidth={1} />
                <text x={pad.left - 6} y={yOf(t) + 4} textAnchor="end" fontSize={11} fill={AXIS_TEXT}>
                  {fmt(t)}
                </text>
              </g>
            ))}
            {Array.from({ length: labels }, (_, i) => {
              const day = labels === 1 ? 0 : Math.round((i / (labels - 1)) * days);
              return (
                <text
                  key={i}
                  x={pad.left + (days === 0 ? plotW / 2 : (day / days) * plotW)}
                  y={height - 5}
                  textAnchor={i === labels - 1 && labels > 1 ? "end" : i === 0 && labels > 1 ? "start" : "middle"}
                  fontSize={11}
                  fill={AXIS_TEXT}
                >
                  {format(addDays(start, day), days > 300 ? "yyyy/M" : "M/d")}
                </text>
              );
            })}
            {at !== null && (
              <line x1={xs[at]} x2={xs[at]} y1={pad.top} y2={pad.top + plotH} stroke="var(--muted-foreground)" strokeWidth={1} />
            )}
            <path
              d={xs.map((x, i) => `${i ? "L" : "M"}${x},${ys[i]}`).join("")}
              fill="none"
              stroke={MAIN}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {points.map((p, i) =>
              points.length <= 45 || i === last || i === at ? (
                <circle
                  key={`${p.date}-${i}`}
                  cx={xs[i]}
                  cy={ys[i]}
                  r={i === at ? 5.5 : 4}
                  fill={MAIN}
                  stroke="var(--card)"
                  strokeWidth={2}
                />
              ) : null,
            )}
            {at === null && (
              <text x={xs[last] + 9} y={ys[last] + 4} fontSize={12} fontWeight={600} fill="var(--ink)">
                {fmt(values[last])}
              </text>
            )}
          </svg>
          {at !== null && (
            <Tip x={xs[at]} width={width}>
              <span className="font-medium tabular-nums text-ink">
                {fmt(values[at])}
                {unit}
              </span>{" "}
              {format(parseISO(points[at].date), "yyyy/M/d")}
              {points[at].tip && `・${points[at].tip}`}
            </Tip>
          )}
        </>
      )}
    </div>
  );
}

export type WeekBar = { key: string; label: string; value: number; tip: string };

/** One bar per week, this week last. */
export function WeekBars({
  data,
  height = 168,
  format: fmt,
  label,
}: {
  data: WeekBar[];
  height?: number;
  format: (v: number) => string;
  label: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const ticks = niceTicks(0, Math.max(1, ...data.map((d) => d.value)));
  const hi = ticks[ticks.length - 1];
  const pad = { left: Math.max(...ticks.map((t) => fmt(t).length)) * 6.5 + 10, right: 2, top: 30, bottom: 22 };
  const plotW = Math.max(1, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const slot = plotW / data.length;
  const barW = Math.min(24, slot * 0.64);
  const every = Math.ceil(38 / slot);
  const last = data.length - 1;
  const at = hover;

  return (
    <div ref={ref} className="relative" style={{ height }}>
      {width > 0 && (
        <>
          <svg
            width={width}
            height={height}
            className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            role="img"
            aria-label={`${label}，本週 ${data[last]?.tip ?? ""}`}
            tabIndex={0}
            onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
            onKeyDown={walk(data.length, at, setHover)}
            onBlur={() => setHover(null)}
          >
            {ticks.map((t) => {
              const y = pad.top + (1 - t / hi) * plotH;
              return (
                <g key={t}>
                  <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke={GRID} strokeWidth={1} />
                  <text x={pad.left - 6} y={y + 4} textAnchor="end" fontSize={11} fill={AXIS_TEXT}>
                    {fmt(t)}
                  </text>
                </g>
              );
            })}
            {data.map((d, i) => {
              const h = (d.value / hi) * plotH;
              const x = pad.left + i * slot + (slot - barW) / 2;
              const y = pad.top + plotH - h;
              const r = Math.min(4, h);
              return (
                <g key={d.key} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                  <rect x={pad.left + i * slot} y={0} width={slot} height={height} fill="transparent" />
                  {h > 0 && (
                    <path
                      d={`M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + barW - r}Q${x + barW},${y} ${x + barW},${y + r}V${y + h}Z`}
                      fill={MAIN}
                      opacity={at !== null && at !== i ? 0.4 : 1}
                    />
                  )}
                  {(last - i) % every === 0 && (
                    <text
                      x={pad.left + (i + 0.5) * slot}
                      y={height - 5}
                      textAnchor="middle"
                      fontSize={11}
                      fill={i === last ? "var(--ink)" : AXIS_TEXT}
                    >
                      {i === last ? "本週" : d.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {at !== null && data[at] && (
            <Tip x={pad.left + (at + 0.5) * slot} width={width}>
              <span className="font-medium tabular-nums text-ink">{data[at].tip}</span>{" "}
              {at === last ? "本週" : `${data[at].label} 那週`}
            </Tip>
          )}
        </>
      )}
    </div>
  );
}

const SHADES = ["var(--wash)", ...[30, 62, 100].map((p) => `color-mix(in oklab, ${MAIN} ${p}%, var(--card))`)];
const shadeOf = (min: number) => (min <= 0 ? 0 : min < 30 ? 1 : min < 60 ? 2 : 3);

/** Which days had training, darker = longer. */
export function ActivityGrid({ minutes, weeks = 16 }: { minutes: Map<string, number>; weeks?: number }) {
  const [ref, width] = useWidth();
  const [day, setDay] = useState<string | null>(null);
  const today = toDateKey(new Date());
  const start = addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), -(weeks - 1) * 7);
  const gap = 3;
  const size = Math.min(22, Math.max(1, (width - 22 - (weeks - 1) * gap) / weeks));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => toDateKey(addDays(start, i))).filter((d) => d <= today);
  const months = Array.from({ length: weeks }, (_, w) => {
    const d = addDays(start, w * 7);
    return w === 0 || d.getMonth() !== addDays(d, -7).getMonth() ? { w, text: `${d.getMonth() + 1}月` } : null;
  }).filter((m, i, all) => m && !(m.w === 0 && all[1])) as { w: number; text: string }[];

  return (
    <div ref={ref}>
      {width > 0 && (
        <svg
          width={22 + weeks * (size + gap)}
          height={18 + 7 * (size + gap)}
          className="block"
          role="img"
          aria-label={`近 ${weeks} 週有 ${cells.filter((d) => (minutes.get(d) ?? 0) > 0).length} 天運動`}
          onPointerLeave={(e) => e.pointerType === "mouse" && setDay(null)}
        >
          {months.map((m) => (
            <text key={m.w} x={22 + m.w * (size + gap)} y={11} fontSize={11} fill={AXIS_TEXT}>
              {m.text}
            </text>
          ))}
          {["一", "", "三", "", "五", "", "日"].map((t, i) => (
            <text key={i} x={0} y={18 + i * (size + gap) + size / 2 + 4} fontSize={11} fill={AXIS_TEXT}>
              {t}
            </text>
          ))}
          {cells.map((d, i) => (
            <rect
              key={d}
              x={22 + Math.floor(i / 7) * (size + gap)}
              y={18 + (i % 7) * (size + gap)}
              width={size}
              height={size}
              rx={4}
              style={{ fill: SHADES[shadeOf(minutes.get(d) ?? 0)] }}
              stroke={day === d ? "var(--ink)" : d === today ? "var(--muted-foreground)" : "none"}
              strokeWidth={1.5}
              onPointerEnter={() => setDay(d)}
              onPointerDown={() => setDay(d)}
            />
          ))}
        </svg>
      )}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="tabular-nums" role="status">
          {day ? (
            <>
              {format(parseISO(day), "M/d")}{" "}
              <span className="font-medium text-ink">{minutes.get(day) ? `${minutes.get(day)} 分` : "沒有運動"}</span>
            </>
          ) : (
            "點格子看時間"
          )}
        </span>
        <span className="flex items-center gap-2.5">
          {["沒有", "<30", "<60", "60 分以上"].map((t, i) => (
            <span key={t} className="flex items-center gap-1">
              <span className="size-3 rounded-[3px]" style={{ background: SHADES[i] }} />
              {t}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

/** Direction at a glance; the numbers next to it carry the values. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="w-14 shrink-0" />;
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const pts = values.map((v, i) => [3 + (i / (values.length - 1)) * 50, 19 - ((v - lo) / span) * 14] as const);
  const [x, y] = pts[pts.length - 1];
  return (
    <svg width={56} height={24} className="shrink-0" aria-hidden>
      <polyline points={pts.map((p) => p.join()).join(" ")} fill="none" stroke={MAIN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r={3} fill={MAIN} />
    </svg>
  );
}
