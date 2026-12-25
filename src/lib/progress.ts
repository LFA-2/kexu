import { addDays, startOfWeek } from "date-fns";
import { toDateKey } from "@/lib/dates";
import {
  doneWorking,
  e1rm,
  formatEntry,
  formatKg,
  isCardio,
  isTimed,
  sessionCardio,
  sessionHasRoutine,
  sessionSets,
  sessionVolume,
  type Exercise,
  type Muscle,
  type Routine,
  type Session,
} from "@/lib/fitness";
import type { PastEntry } from "@/lib/workout";

/* ---------- One exercise ---------- */

/** What one exercise came to on one day. */
export type DayMark = {
  date: string;
  /** Best estimated one-rep max */
  one: number;
  weight: number;
  /** Most reps (or seconds) in one set */
  reps: number;
  totalReps: number;
  volume: number;
  minutes: number;
  distance: number;
  text: string;
};

/** Oldest first; two entries on the same day are read together. */
export function exerciseDays(past: PastEntry[], ex: Exercise | undefined): DayMark[] {
  const days = new Map<string, DayMark>();
  for (const { date, entry } of [...past].reverse()) {
    const sets = doneWorking(entry.sets);
    const d = days.get(date) ?? { date, one: 0, weight: 0, reps: 0, totalReps: 0, volume: 0, minutes: 0, distance: 0, text: "" };
    for (const x of sets) {
      d.one = Math.max(d.one, e1rm(x.weight, x.reps));
      d.weight = Math.max(d.weight, x.weight);
      d.reps = Math.max(d.reps, x.reps);
      d.totalReps += x.reps;
      d.volume += x.weight * x.reps;
    }
    d.minutes += entry.cardio?.minutes ?? 0;
    d.distance += entry.cardio?.distance ?? 0;
    d.text = [d.text, formatEntry(entry, ex)].filter(Boolean).join("、");
    days.set(date, d);
  }
  return [...days.values()];
}

export type Metric = {
  key: string;
  label: string;
  unit: string;
  lowerIsBetter?: boolean;
  /** 0 = nothing to show for that day */
  of: (d: DayMark) => number;
  format: (v: number) => string;
};

const whole = (v: number) => Math.round(v).toLocaleString();
const tenth = (v: number) => String(Math.round(v * 10) / 10);
const pace = (v: number) => {
  const sec = Math.round(v * 60);
  return `${Math.floor(sec / 60)}'${String(sec % 60).padStart(2, "0")}"`;
};

/** The numbers worth following for an exercise, most telling first. */
export function metricsFor(ex: Exercise | undefined, days: DayMark[]): Metric[] {
  if (isCardio(ex)) {
    const minutes: Metric = { key: "minutes", label: "最久", unit: " 分", of: (d) => d.minutes, format: tenth };
    if (!days.some((d) => d.distance > 0)) return [minutes];
    return [
      { key: "distance", label: "最遠", unit: " km", of: (d) => d.distance, format: formatKg },
      {
        key: "pace",
        label: "最快配速",
        unit: "/km",
        lowerIsBetter: true,
        of: (d) => (d.distance >= 0.5 ? d.minutes / d.distance : 0),
        format: pace,
      },
      minutes,
    ];
  }
  if (isTimed(ex)) return [{ key: "reps", label: "撐最久", unit: " 秒", of: (d) => d.reps, format: whole }];
  if (!days.some((d) => d.weight > 0)) {
    return [
      { key: "reps", label: "一組最多", unit: " 下", of: (d) => d.reps, format: whole },
      { key: "total", label: "一天最多", unit: " 下", of: (d) => d.totalReps, format: whole },
    ];
  }
  return [
    { key: "one", label: "估計 1RM", unit: " kg", of: (d) => d.one, format: tenth },
    { key: "weight", label: "最重", unit: " kg", of: (d) => d.weight, format: formatKg },
    { key: "volume", label: "單日訓練量", unit: " kg", of: (d) => d.volume, format: whole },
  ];
}

/** The day a metric was at its best; the first time counts, repeats do not. */
export function bestDay(metric: Metric, days: DayMark[]): DayMark | null {
  let best: DayMark | null = null;
  for (const d of days) {
    const v = metric.of(d);
    if (v <= 0) continue;
    if (!best || (metric.lowerIsBetter ? v < metric.of(best) : v > metric.of(best))) best = d;
  }
  return best;
}

/* ---------- Weeks ---------- */

export const weekStart = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

export type WeekStats = { count: number; minutes: number; sets: number; volume: number; distance: number };

export function statsBetween(sessions: Session[], from: string, to: string): WeekStats {
  const out: WeekStats = { count: 0, minutes: 0, sets: 0, volume: 0, distance: 0 };
  for (const s of sessions) {
    if (s.date < from || s.date > to) continue;
    out.count++;
    out.minutes += s.durationMin;
    out.sets += sessionSets(s);
    out.volume += sessionVolume(s);
    out.distance += sessionCardio(s).distance;
  }
  return out;
}

/** Weeks in a row with training. The running week only counts once something was done in it. */
export function weekStreak(sessions: Session[], today: Date) {
  const weeks = new Set(sessions.map((s) => toDateKey(weekStart(new Date(`${s.date}T12:00:00`)))));
  let week = weekStart(today);
  if (!weeks.has(toDateKey(week))) week = addDays(week, -7);
  let n = 0;
  while (weeks.has(toDateKey(week))) {
    n++;
    week = addDays(week, -7);
  }
  return n;
}

/** Working sets per main muscle; cardio is not counted in sets. */
export function muscleSets(sessions: Session[], byId: Map<string, Exercise>, from: string, to: string) {
  const out = new Map<Muscle, number>();
  for (const s of sessions) {
    if (s.date < from || s.date > to) continue;
    for (const e of s.entries) {
      const ex = byId.get(e.exerciseId);
      const n = doneWorking(e.sets).length;
      if (ex && n > 0) out.set(ex.muscle, (out.get(ex.muscle) ?? 0) + n);
    }
  }
  return out;
}

/** When each menu was last trained. */
export function lastTrained(routine: Pick<Routine, "id" | "name">, sessions: Session[]) {
  let last = "";
  for (const s of sessions) if (s.date > last && sessionHasRoutine(s, routine)) last = s.date;
  return last || null;
}
