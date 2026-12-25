export type ExerciseKind = "strength" | "cardio";

export const MUSCLES = ["胸", "背", "腿", "臀", "肩", "手臂", "核心", "全身", "有氧"] as const;
export type Muscle = (typeof MUSCLES)[number];

export const EQUIPMENT = ["槓鈴", "啞鈴", "器械", "滑輪", "徒手", "壺鈴", "彈力帶", "其他"] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type Exercise = {
  id: string;
  name: string;
  kind: ExerciseKind;
  muscle: Muscle;
  /** Strength done with body weight; weight field means added load */
  bodyweight?: boolean;
  custom?: boolean;
  equipment?: Equipment;
  /** Strength: `reps` holds seconds. Cardio: minutes only, no distance. */
  measure?: "time";
  /** Custom exercise taken out of the picker; old sessions still need its name */
  hidden?: boolean;
  /** Built-in only: extra search words */
  alias?: string;
  /** Built-in only: 1 = main lift, 2 = secondary, 3 = isolation */
  level?: 1 | 2 | 3;
  /** Built-in only: movement group, so a swap can offer the same kind of move */
  pattern?: string;
};

export type RoutineItem = {
  exerciseId: string;
  /** strength */
  sets?: number;
  reps?: number;
  weight?: number;
  /** When `weight` was typed in, so a newer workout can win over an old menu weight */
  weightAt?: string;
  /** cardio */
  minutes?: number;
  distance?: number;
};

export type Routine = {
  id: string;
  name: string;
  color: string;
  /** Body part this module trains (optional) */
  muscle?: Muscle;
  items: RoutineItem[];
  note: string;
  createdAt: string;
};

export type SetType = "warmup" | "drop" | "failure";

export type SetLog = {
  weight: number;
  reps: number;
  done: boolean;
  /** Absent = a normal working set */
  type?: SetType;
};

export type CardioLog = {
  minutes: number;
  distance?: number; // km
  calories?: number;
  avgHr?: number;
};

export type SessionEntry = {
  exerciseId: string;
  sets?: SetLog[];
  cardio?: CardioLog;
  /** Routine this entry came from, when one workout runs several routines */
  from?: string;
};

export type Session = {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  routineId?: string;
  startedAt: string;
  durationMin: number;
  entries: SessionEntry[];
  note: string;
  /** perceived effort 1–10 */
  rpe?: number;
};

export type BodyLog = { weight?: number; fat?: number };

/** Per-exercise settings remembered between workouts */
export type ExercisePref = {
  rest?: number;
  step?: number;
  /** Bar weight for the plate hint */
  bar?: number;
  /** Shown every time the exercise comes up, e.g. seat position */
  note?: string;
};

export type FitnessState = {
  exercises: Exercise[];
  routines: Routine[];
  /** "1".."7" (Mon..Sun) → routine ids for that day (older data: a single id) */
  weekPlan: Record<string, string[] | string>;
  sessions: Session[];
  body: Record<string, BodyLog>;
  restSec?: number;
  prefs?: Record<string, ExercisePref>;
};

export const EMPTY_FITNESS: FitnessState = {
  exercises: [],
  routines: [],
  weekPlan: {},
  sessions: [],
  body: {},
};

export const DEFAULT_REST = 90;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

export function isFitnessState(value: unknown): value is FitnessState {
  if (!isRecord(value)) return false;
  return (
    Array.isArray(value.exercises) &&
    Array.isArray(value.routines) &&
    isRecord(value.weekPlan) &&
    Array.isArray(value.sessions) &&
    isRecord(value.body)
  );
}

/** Routine ids planned for a weekday (1 = Monday). Accepts the older single-id format. */
export function dayRoutineIds(weekPlan: FitnessState["weekPlan"], day: number): string[] {
  const v = weekPlan[String(day)];
  return Array.isArray(v) ? v : typeof v === "string" && v ? [v] : [];
}

export function dayRoutines(state: Pick<FitnessState, "weekPlan" | "routines">, day: number): Routine[] {
  return dayRoutineIds(state.weekPlan, day).flatMap((id) => {
    const r = state.routines.find((x) => x.id === id);
    return r ? [r] : [];
  });
}

/** Weekdays (1–7) a routine is planned on. */
export const routineDays = (weekPlan: FitnessState["weekPlan"], routineId: string) =>
  [1, 2, 3, 4, 5, 6, 7].filter((d) => dayRoutineIds(weekPlan, d).includes(routineId));

export const ROUTINE_COLORS = ["#0F766E", "#1E3A5F", "#C2410C", "#9F1239", "#3F6212", "#4338CA"];

export const MUSCLE_COLORS: Record<Muscle, string> = {
  胸: "#0F766E",
  背: "#1E3A5F",
  腿: "#C2410C",
  臀: "#9F1239",
  肩: "#4338CA",
  手臂: "#3F6212",
  核心: "#0E7490",
  全身: "#475569",
  有氧: "#B45309",
};

export const isCardio = (ex: Exercise | undefined) => ex?.kind === "cardio";

/** Going for a run needs no equipment, and calling that 徒手 only puzzles people. */
export const gearText = (ex: Exercise | undefined) => (isCardio(ex) && ex?.equipment === "徒手" ? "" : (ex?.equipment ?? ""));

/** 胸・槓鈴 */
export const exerciseTag = (ex: Exercise | undefined) => [ex?.muscle, gearText(ex)].filter(Boolean).join("・");

/** Strength exercise counted in seconds. Older data marked these with （秒） in the name. */
export const isTimed = (ex: Exercise | undefined) =>
  ex?.kind === "strength" && (ex.measure === "time" || ex.name.includes("秒"));

/** Cardio where distance makes sense. */
export const hasDistance = (ex: Exercise | undefined) => ex?.kind === "cardio" && ex.measure !== "time";

/** Warm-ups are kept in the log but never count toward volume, sets or records. */
export const isWorking = (x: SetLog) => x.type !== "warmup";

/** Epley estimated one-rep max. */
export const e1rm = (weight: number, reps: number) =>
  reps <= 0 ? 0 : reps === 1 ? weight : weight * (1 + reps / 30);

export const doneWorking = (sets: SetLog[] | undefined) => (sets ?? []).filter((x) => x.done && isWorking(x));

export const setVolume = (sets: SetLog[] | undefined) =>
  doneWorking(sets).reduce((a, x) => a + x.weight * x.reps, 0);

export const sessionVolume = (s: Session) => s.entries.reduce((a, e) => a + setVolume(e.sets), 0);

export const sessionSets = (s: Session) => s.entries.reduce((a, e) => a + doneWorking(e.sets).length, 0);

export const sessionCardio = (s: Session) =>
  s.entries.reduce(
    (a, e) => ({
      minutes: a.minutes + (e.cardio?.minutes ?? 0),
      distance: a.distance + (e.cardio?.distance ?? 0),
    }),
    { minutes: 0, distance: 0 },
  );

/** Whether a session trained this routine. Older sessions only have the first routine's id and a title like 胸＋肩. */
export function sessionHasRoutine(s: Session, r: Pick<Routine, "id" | "name">) {
  if (s.entries.some((e) => e.from)) return s.entries.some((e) => e.from === r.id);
  return !!s.routineId && (s.routineId === r.id || s.title.split("＋").includes(r.name));
}

/** Rough duration of a routine in minutes: ~2.5 min per set, cardio as given. */
export function routineMinutes(r: Pick<Routine, "items">, all: Exercise[]) {
  const map = new Map(all.map((e) => [e.id, e]));
  let total = 0;
  for (const it of r.items) {
    const ex = map.get(it.exerciseId);
    if (ex?.kind === "cardio") total += it.minutes ?? 30;
    else total += (it.sets ?? 3) * 2.5;
  }
  return Math.max(10, Math.round(total / 5) * 5);
}

/** Usual gap between two weights; anything not listed is loaded with plates. */
const USUAL_STEP: Partial<Record<Equipment, number>> = { 啞鈴: 2, 器械: 5, 壺鈴: 4 };

/**
 * Weight change for the ± buttons. Dumbbell racks and machines differ from gym to gym, so `used` (weights
 * lifted lately) decides: 12.5 kg dumbbells mean the rack goes up in 2.5, not in 2.
 */
export function weightStep(ex: Exercise | undefined, pref: ExercisePref | undefined, used: number[] = []) {
  if (pref?.step) return pref.step;
  const usual = (ex?.equipment && USUAL_STEP[ex.equipment]) ?? 2.5;
  const fits = (step: number) => used.every((w) => Math.abs(w / step - Math.round(w / step)) < 0.001);
  return [usual, 2.5, 1].find(fits) ?? usual;
}

export function formatPace(minutes: number, km: number) {
  if (!km) return "";
  const total = Math.round((minutes / km) * 60);
  return `${Math.floor(total / 60)}'${String(total % 60).padStart(2, "0")}"/km`;
}

/** Up to two decimals, without trailing zeros (61.25, 62.5, 60). */
export function formatKg(v: number) {
  return String(Math.round(v * 100) / 100);
}

export const formatVolume = (v: number) => `${Math.round(v).toLocaleString()} kg`;

/** m:ss for timers. */
export function formatClock(sec: number) {
  const n = Math.max(0, Math.floor(sec));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = String(n % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** One set the way it is read out loud: 60×8, 12 下, 45 秒, +10×8 */
export function formatSet(x: Pick<SetLog, "weight" | "reps">, ex: Exercise | undefined) {
  if (isTimed(ex)) return `${x.weight ? `${formatKg(x.weight)} kg・` : ""}${x.reps} 秒`;
  if (!x.weight) return `${x.reps} 下`;
  return `${ex?.bodyweight ? "+" : ""}${formatKg(x.weight)}×${x.reps}`;
}

export function formatCardio(c: CardioLog | undefined) {
  if (!c) return "";
  return `${c.minutes} 分${c.distance ? `・${formatKg(c.distance)} km` : ""}`;
}

/** 60×8×3 when every set is the same, otherwise each set. */
export function formatEntry(e: SessionEntry, ex: Exercise | undefined) {
  if (!e.sets) return formatCardio(e.cardio);
  const sets = e.sets.filter(isWorking);
  if (sets.length === 0) return "";
  const first = formatSet(sets[0], ex);
  if (sets.length > 1 && sets.every((x) => formatSet(x, ex) === first)) return `${first}・${sets.length} 組`;
  return sets.map((x) => formatSet(x, ex)).join("、");
}

export function itemSummary(it: RoutineItem, ex: Exercise | undefined) {
  if (isCardio(ex)) return formatCardio({ minutes: it.minutes ?? 30, distance: it.distance });
  return `${it.sets ?? 3}×${it.reps ?? 10}${isTimed(ex) ? " 秒" : ""}${it.weight ? `・${formatKg(it.weight)} kg` : ""}`;
}

/** Muscles a routine trains, most sets first. */
export function routineMuscles(r: Pick<Routine, "items">, byId: Map<string, Exercise>) {
  const sets = new Map<Muscle, number>();
  for (const it of r.items) {
    const ex = byId.get(it.exerciseId);
    if (ex) sets.set(ex.muscle, (sets.get(ex.muscle) ?? 0) + (isCardio(ex) ? 1 : (it.sets ?? 3)));
  }
  return [...sets.entries()].sort((a, b) => b[1] - a[1]);
}
