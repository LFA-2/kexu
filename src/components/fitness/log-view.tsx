"use client";

import { useMemo, useRef, useState } from "react";
import { addDays, addMonths, endOfMonth, format, getDaysInMonth, parseISO, startOfMonth } from "date-fns";
import { zhTW } from "date-fns/locale";
import { RecordSheet } from "@/components/fitness/record-sheet";
import { sessionLine } from "@/components/fitness/session-detail";
import { BigButton, Empty, IconButton, TAP, Tone, useSheet } from "@/components/fitness/ui";
import { formatShortDate, isoWeekday, toDateKey, WEEKDAYS } from "@/lib/dates";
import { doneWorking, formatVolume, MUSCLE_COLORS, type Session } from "@/lib/fitness";
import { statsBetween } from "@/lib/progress";
import { newestFirst, sessionRecords } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { ChevronLeft, ChevronRight, Plus, Trophy } from "lucide-react";

/** A month of training: the calendar on top is also the way through the list below. */
export function LogView({ onSession }: { onSession: (id: string) => void }) {
  const { sessions, routines, exerciseById, history, readOnly } = useFitness();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [day, setDay] = useState<string | null>(null);
  const recording = useSheet<string>();
  const below = useRef<HTMLElement>(null);
  const today = toDateKey(new Date());

  /** Menu colors first; a free workout takes the color of the muscle it trained most. */
  const colorsOf = useMemo(() => {
    const byId = new Map(routines.map((r) => [r.id, r.color]));
    return (s: Session) => {
      const ids = new Set([...s.entries.flatMap((e) => (e.from ? [e.from] : [])), ...(s.routineId ? [s.routineId] : [])]);
      const colors = [...ids].flatMap((id) => byId.get(id) ?? []);
      if (colors.length) return colors;
      const main = s.entries
        .map((e) => ({ m: exerciseById.get(e.exerciseId)?.muscle, n: doneWorking(e.sets).length || 1 }))
        .sort((a, b) => b.n - a.n)[0]?.m;
      return [MUSCLE_COLORS[main ?? "全身"]];
    };
  }, [routines, exerciseById]);

  const from = toDateKey(month);
  const to = toDateKey(endOfMonth(month));
  const inMonth = useMemo(
    () => sessions.filter((s) => s.date >= from && s.date <= to).sort(newestFirst),
    [sessions, from, to],
  );
  const byDay = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const s of inMonth) map.set(s.date, [...(map.get(s.date) ?? []), s]);
    return map;
  }, [inMonth]);
  const trophies = useMemo(
    () => new Map(inMonth.map((s) => [s.id, sessionRecords(s, exerciseById, history).length])),
    [inMonth, exerciseById, history],
  );
  const stats = statsBetween(inMonth, from, to);
  const list = day ? (byDay.get(day) ?? []) : inMonth;
  const isThisMonth = from === toDateKey(startOfMonth(new Date()));
  const go = (n: number) => {
    setMonth((m) => addMonths(m, n));
    setDay(null);
  };
  const pick = (key: string) => {
    setDay(day === key ? null : key);
    // On a phone the day's list starts just below the fold.
    if (day !== key) requestAnimationFrame(() => below.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border/70 bg-card px-3 pb-3 pt-2">
        <div className="flex items-center gap-1">
          <h2 className="font-display min-w-0 flex-1 pl-1.5 text-lg text-ink">{format(month, "yyyy 年 M 月")}</h2>
          {!isThisMonth && (
            <button
              type="button"
              onClick={() => {
                setMonth(startOfMonth(new Date()));
                setDay(null);
              }}
              className={`h-10 rounded-full px-3 text-sm text-primary outline-none active:bg-wash focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
            >
              回這個月
            </button>
          )}
          <IconButton label="上個月" onClick={() => go(-1)}>
            <ChevronLeft />
          </IconButton>
          <IconButton label="下個月" disabled={isThisMonth} onClick={() => go(1)}>
            <ChevronRight />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 text-center text-xs text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: getDaysInMonth(month) }, (_, i) => {
            const key = toDateKey(addDays(month, i));
            const done = byDay.get(key);
            const on = day === key;
            return (
              <button
                key={key}
                type="button"
                disabled={key > today}
                aria-pressed={on}
                aria-label={`${formatShortDate(key)}${done ? `，${done.map((s) => s.title).join("、")}` : "，沒有訓練"}`}
                onClick={() => pick(key)}
                style={i === 0 ? { gridColumnStart: isoWeekday(month) } : undefined}
                className={`flex h-11 flex-col items-center justify-center gap-1 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-35 ${TAP} ${
                  on ? "bg-chip text-chip-foreground" : done ? "bg-accent" : ""
                }`}
              >
                <span
                  className={`text-[15px] leading-none tabular-nums ${
                    on ? "" : key === today ? "font-medium text-primary" : done ? "text-ink" : "text-muted-foreground"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {[...new Set(done?.flatMap(colorsOf))].slice(0, 4).map((c) => (
                    <Tone key={c} color={c} className={`size-1.5 rounded-full ${on ? "ring-1 ring-chip-foreground/70" : ""}`} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section ref={below} className="scroll-mb-[calc(8.5rem+env(safe-area-inset-bottom))]">
        <div className="mb-2 flex min-h-9 items-center justify-between gap-3 px-1">
          <p className="min-w-0 truncate text-sm tabular-nums text-muted-foreground">
            {day ? (
              <span className="font-medium text-ink">{formatShortDate(day)}</span>
            ) : (
              <>
                <span className="font-medium text-ink">{stats.count} 次</span>
                {stats.count > 0 && `・${stats.minutes} 分`}
                {stats.volume > 0 && `・${formatVolume(stats.volume)}`}
                {stats.distance > 0 && `・${Math.round(stats.distance * 10) / 10} km`}
              </>
            )}
          </p>
          {day && (
            <button
              type="button"
              onClick={() => setDay(null)}
              className={`h-9 shrink-0 rounded-full px-2 text-sm text-primary outline-none focus-visible:underline ${TAP}`}
            >
              看整個月
            </button>
          )}
        </div>
        {list.length === 0 ? (
          <Empty>{day ? "這天沒有訓練" : "這個月還沒有訓練"}</Empty>
        ) : (
          <ul className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-card">
            {list.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onSession(s.id)}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
                >
                  <span className="w-9 shrink-0 text-center">
                    <span className="font-display block text-xl leading-none tabular-nums text-ink">
                      {format(parseISO(s.date), "d")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {format(parseISO(s.date), "EEEEE", { locale: zhTW })}
                    </span>
                  </span>
                  <span className="flex h-9 shrink-0 flex-col gap-0.5">
                    {colorsOf(s)
                      .slice(0, 3)
                      .map((c) => (
                        <Tone key={c} color={c} className="w-1.5 flex-1 rounded-full" />
                      ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-ink">{s.title}</span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">{sessionLine(s)}</span>
                  </span>
                  {(trophies.get(s.id) ?? 0) > 0 && (
                    <span className="flex shrink-0 items-center gap-1 text-sm tabular-nums text-primary" title="新紀錄">
                      <Trophy className="size-4" />
                      {trophies.get(s.id)}
                    </span>
                  )}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!readOnly && day && (
          <BigButton tone="plain" className="mt-3" onClick={() => recording.show(day)}>
            <Plus />
            補記這天的訓練
          </BigButton>
        )}
      </section>

      <RecordSheet open={recording.open} date={recording.data} onClose={recording.hide} />
    </div>
  );
}
