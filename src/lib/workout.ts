import { toDateKey } from "@/lib/dates";
import { defaultItem } from "@/lib/exercise-library";
import {
  doneWorking,
  e1rm,
  isCardio,
  isTimed,
  isWorking,
  type CardioLog,
  type Equipment,
  type Exercise,
  type Routine,
  type RoutineItem,
  type Session,
  type SessionEntry,
  type SetLog,
  type SetType,
} from "@/lib/fitness";
import { uid } from "@/lib/utils";

/* ---------- History ---------- */

export type PastEntry = { date: string; startedAt: string; sessionId: string; entry: SessionEntry };
/** exercise id → every time it was done, newest first */
export type HistoryIndex = Map<string, PastEntry[]>;

export const newestFirst = (a: Session, b: Session) =>
  b.date.localeCompare(a.date) || (b.startedAt ?? "").localeCompare(a.startedAt ?? "");

export function buildHistory(sessions: Session[]): HistoryIndex {
  const map: HistoryIndex = new Map();
  for (const s of [...sessions].sort(newestFirst)) {
    for (const entry of s.entries) {
      const list = map.get(entry.exerciseId);
      const past = { date: s.date, startedAt: s.startedAt ?? "", sessionId: s.id, entry };
      if (list) list.push(past);
      else map.set(entry.exerciseId, [past]);
    }
  }
  return map;
}

/** Times an exercise shows up in the log; drives 常用 and the generator. */
export function usageCount(history: HistoryIndex) {
  return new Map([...history].map(([id, list]) => [id, list.length]));
}

/** Weights lifted the last few times; see weightStep. */
export const recentWeights = (past: PastEntry[] | undefined) =>
  (past ?? []).slice(0, 6).flatMap((p) => p.entry.sets?.map((x) => x.weight) ?? []);

/** Everything done before this workout, newest first. */
export const pastBefore = (history: HistoryIndex, exerciseId: string, s: Pick<Session, "id" | "date" | "startedAt">) =>
  (history.get(exerciseId) ?? []).filter(
    (p) => p.sessionId !== s.id && (p.date < s.date || (p.date === s.date && p.startedAt < s.startedAt)),
  );

/** The sets worth comparing with: no warm-ups, no drop sets. */
export const straightSets = (sets: SetLog[] | undefined) =>
  (sets ?? []).filter((x) => isWorking(x) && x.type !== "drop");

/* ---------- Draft ---------- */

export type DraftEntry = SessionEntry & {
  /** Stable key while the workout is open */
  k: string;
  /** Reps (or seconds) the menu asks for */
  target?: number;
  /** Cardio ticked as done */
  cardioDone?: boolean;
};

export type Rest = { endsAt: number; total: number };
export type Stopwatch = { k: string; startedAt: number };

/** A workout being recorded. Older drafts are plain sessions; see `openDraft`. */
export type Draft = Omit<Session, "entries"> & {
  entries: DraftEntry[];
  /** What the dock is pointing at */
  at: { e: number; s: number };
  /** Overlay showing (false = shrunk to the bar), restored after iOS kills the app */
  open: boolean;
  rest?: Rest | null;
  watch?: Stopwatch | null;
  /** Last time a set was ticked */
  lastAt?: number;
};

const newKey = () => uid("k");

export function planEntry(
  item: RoutineItem,
  ex: Exercise | undefined,
  past: PastEntry | undefined,
  routine?: Pick<Routine, "id" | "createdAt">,
): DraftEntry {
  const base = { k: newKey(), exerciseId: item.exerciseId, ...(routine ? { from: routine.id } : {}) };
  const prev = past?.entry;
  if (isCardio(ex)) {
    const distance = item.distance ?? prev?.cardio?.distance;
    return {
      ...base,
      cardio: { minutes: item.minutes ?? prev?.cardio?.minutes ?? 30, ...(distance ? { distance } : {}) },
    };
  }
  const prevSets = straightSets(prev?.sets);
  // The newest information wins: a weight typed into the menu after the last workout, else what was lifted.
  const menuWeight =
    item.weight !== undefined && (!past || (item.weightAt ?? routine?.createdAt ?? "") > past.startedAt)
      ? item.weight
      : undefined;
  const count = item.sets ?? (prevSets.length || 3);
  const at = (i: number) => prevSets[Math.min(i, prevSets.length - 1)];
  const work = Array.from({ length: count }, (_, i): SetLog => ({
    weight: menuWeight ?? at(i)?.weight ?? item.weight ?? 0,
    reps: item.reps ?? at(i)?.reps ?? 10,
    done: false,
  }));
  const warmups = (prev?.sets ?? [])
    .filter((x) => x.type === "warmup" && x.weight < (work[0]?.weight ?? 0))
    .map((x): SetLog => ({ weight: x.weight, reps: x.reps, done: false, type: "warmup" }));
  return { ...base, sets: [...warmups, ...work], ...(item.reps ? { target: item.reps } : {}) };
}

/** Added by hand mid-workout: repeat what was done last time, set for set. */
export function repeatEntry(ex: Exercise, past: PastEntry | undefined, from?: string): DraftEntry {
  const prev = past?.entry.sets;
  if (!isCardio(ex) && prev?.length) {
    return {
      k: newKey(),
      exerciseId: ex.id,
      ...(from ? { from } : {}),
      sets: prev.map((x) => ({
        weight: x.weight,
        reps: x.reps,
        done: false,
        ...(x.type && x.type !== "failure" ? { type: x.type } : {}),
      })),
    };
  }
  const entry = planEntry(defaultItem(ex, past?.entry), ex, past);
  return { ...entry, target: undefined, ...(from ? { from } : {}) };
}

export function newDraft(
  routines: Routine[],
  byId: Map<string, Exercise>,
  history: HistoryIndex,
  now = new Date(),
): Draft {
  const entries = routines.flatMap((r) =>
    r.items.map((it) => planEntry(it, byId.get(it.exerciseId), history.get(it.exerciseId)?.[0], r)),
  );
  return {
    id: uid("ws"),
    date: toDateKey(now),
    title: routines.length ? routines.map((r) => r.name).join("＋") : "自由訓練",
    ...(routines[0] ? { routineId: routines[0].id } : {}),
    startedAt: now.toISOString(),
    durationMin: 0,
    note: "",
    entries,
    at: firstOpen(entries) ?? { e: 0, s: 0 },
    open: true,
  };
}

/** Accepts drafts written by older versions of the app. */
export function openDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<Draft>;
  if (!Array.isArray(d.entries) || !d.id || !d.startedAt) return null;
  const entries = d.entries.map((e) => ({ ...e, k: e.k ?? newKey() }));
  return {
    ...(d as Draft),
    date: d.date ?? toDateKey(new Date(d.startedAt)),
    title: d.title || "訓練",
    note: d.note ?? "",
    durationMin: d.durationMin ?? 0,
    entries,
    at: d.at && entries[d.at.e] ? d.at : (firstOpen(entries) ?? { e: 0, s: 0 }),
    open: d.open ?? false,
  };
}

/** Reopen a finished session for editing: everything in it was done. */
export function draftFromSession(s: Session): Draft {
  return {
    ...s,
    entries: s.entries.map((e) => ({ ...e, k: newKey(), ...(e.cardio ? { cardioDone: true } : {}) })),
    at: { e: 0, s: 0 },
    open: true,
  };
}

/** Same exercises and sets as an old session, nothing ticked. */
export function repeatSession(s: Session, byId: Map<string, Exercise>, history: HistoryIndex): Draft {
  const base = newDraft([], byId, history);
  const entries = s.entries.map((e): DraftEntry => {
    if (e.sets) {
      return {
        k: newKey(),
        exerciseId: e.exerciseId,
        ...(e.from ? { from: e.from } : {}),
        sets: e.sets.map((x) => ({
          weight: x.weight,
          reps: x.reps,
          done: false,
          ...(x.type && x.type !== "failure" ? { type: x.type } : {}),
        })),
      };
    }
    return { k: newKey(), exerciseId: e.exerciseId, cardio: { ...e.cardio, minutes: e.cardio?.minutes ?? 30 } };
  });
  return {
    ...base,
    title: s.title,
    ...(s.routineId ? { routineId: s.routineId } : {}),
    entries,
    at: firstOpen(entries) ?? { e: 0, s: 0 },
  };
}

/* ---------- Cursor ---------- */

export const entryDone = (e: DraftEntry) =>
  e.sets ? e.sets.length > 0 && e.sets.every((x) => x.done) : !!e.cardioDone;

export const entryStarted = (e: DraftEntry) => (e.sets ? e.sets.some((x) => x.done) : !!e.cardioDone);

const openSet = (e: DraftEntry | undefined, after = -1) => {
  if (!e) return -1;
  if (!e.sets) return e.cardioDone ? -1 : 0;
  const next = e.sets.findIndex((x, i) => i > after && !x.done);
  return next >= 0 ? next : e.sets.findIndex((x) => !x.done);
};

function firstOpen(entries: DraftEntry[]) {
  for (let e = 0; e < entries.length; e++) {
    const s = openSet(entries[e]);
    if (s >= 0) return { e, s };
  }
  return null;
}

/** Next thing to do: this exercise first, then the ones after it, then anything skipped earlier. */
export function nextOpen(entries: DraftEntry[], at: { e: number; s: number }) {
  for (let i = 0; i < entries.length; i++) {
    const e = (at.e + i) % entries.length;
    const s = openSet(entries[e], i === 0 ? at.s : -1);
    if (s >= 0) return { e, s };
  }
  return null;
}

/* ---------- Reducer ---------- */

export type DraftAction =
  | { t: "load"; draft: Draft }
  | { t: "open"; open: boolean }
  | { t: "focus"; e: number; s?: number }
  | { t: "value"; e: number; s: number; patch: Partial<Pick<SetLog, "weight" | "reps">>; also?: number[] }
  | { t: "tick"; e: number; s: number; now: number; rest: number }
  | { t: "untick"; e: number; s: number }
  | { t: "addSet"; e: number }
  | { t: "removeSet"; e: number; s: number }
  | { t: "setType"; e: number; s: number; type: SetType | undefined; weight?: number }
  | { t: "warmups"; e: number; sets: SetLog[] }
  | { t: "applyWeight"; e: number; weight?: number; reps?: number }
  | { t: "cardio"; e: number; patch: Partial<CardioLog> }
  | { t: "cardioDone"; e: number; done: boolean; now: number }
  | { t: "add"; entries: DraftEntry[] }
  | { t: "swap"; e: number; entry: DraftEntry }
  | { t: "remove"; e: number }
  | { t: "move"; from: number; to: number }
  | { t: "rest"; rest: Rest | null }
  | { t: "restBy"; sec: number; now: number }
  | { t: "watch"; watch: Stopwatch | null }
  | { t: "meta"; patch: Partial<Pick<Session, "title" | "date" | "note" | "rpe" | "durationMin">> };

const editEntry = (d: Draft, e: number, fn: (x: DraftEntry) => DraftEntry): Draft => ({
  ...d,
  entries: d.entries.map((x, i) => (i === e ? fn(x) : x)),
});

const editSet = (d: Draft, e: number, s: number, fn: (x: SetLog) => SetLog) =>
  editEntry(d, e, (x) => ({ ...x, sets: x.sets?.map((v, i) => (i === s ? fn(v) : v)) }));

/** Keep the cursor on a real set after rows were added or removed. */
function settle(d: Draft): Draft {
  if (d.entries.length === 0) return { ...d, at: { e: 0, s: 0 } };
  const e = Math.min(d.at.e, d.entries.length - 1);
  const n = d.entries[e].sets?.length ?? 1;
  const s = Math.max(0, Math.min(d.at.s, n - 1));
  return e === d.at.e && s === d.at.s ? d : { ...d, at: { e, s } };
}

export function draftReducer(d: Draft, a: DraftAction): Draft {
  switch (a.t) {
    case "load":
      return a.draft;
    case "open":
      return d.open === a.open ? d : { ...d, open: a.open };
    case "focus": {
      const entry = d.entries[a.e];
      if (!entry) return d;
      const s = a.s ?? Math.max(0, openSet(entry));
      return d.at.e === a.e && d.at.s === s ? d : { ...d, at: { e: a.e, s } };
    }
    case "value":
      return editEntry(d, a.e, (x) => ({
        ...x,
        sets: x.sets?.map((v, i) => {
          if (i === a.s) return { ...v, ...a.patch };
          return a.patch.weight !== undefined && a.also?.includes(i) ? { ...v, weight: a.patch.weight } : v;
        }),
      }));
    case "tick": {
      const next = editSet(d, a.e, a.s, (x) => ({ ...x, done: true }));
      const at = nextOpen(next.entries, { e: a.e, s: a.s });
      // Drop sets follow straight on, and there is nothing to rest for after the last set.
      const upNext = at ? next.entries[at.e].sets?.[at.s] : undefined;
      const straightOn = !at || (at.e === a.e && upNext?.type === "drop");
      return {
        ...next,
        at: at ?? { e: a.e, s: a.s },
        lastAt: a.now,
        watch: null,
        rest: straightOn || a.rest <= 0 ? null : { endsAt: a.now + a.rest * 1000, total: a.rest },
      };
    }
    case "untick":
      return { ...editSet(d, a.e, a.s, (x) => ({ ...x, done: false })), at: { e: a.e, s: a.s }, rest: null };
    case "addSet": {
      const sets = d.entries[a.e]?.sets ?? [];
      const last = straightSets(sets).at(-1) ?? sets.at(-1) ?? { weight: 0, reps: 10 };
      const next = editEntry(d, a.e, (x) => ({
        ...x,
        sets: [...(x.sets ?? []), { weight: last.weight, reps: last.reps, done: false }],
      }));
      const s = openSet(next.entries[a.e]);
      return { ...next, at: { e: a.e, s: s < 0 ? sets.length : s } };
    }
    case "removeSet": {
      const next = editEntry(d, a.e, (x) => ({ ...x, sets: x.sets?.filter((_, i) => i !== a.s) }));
      const s = openSet(next.entries[a.e]);
      return settle({ ...next, at: { e: a.e, s: Math.max(0, s) } });
    }
    case "setType":
      return editSet(d, a.e, a.s, (x) => ({ ...x, type: a.type, weight: a.weight ?? x.weight }));
    case "warmups": {
      const next = editEntry(d, a.e, (x) => ({
        ...x,
        sets: [...a.sets, ...(x.sets ?? []).filter((v) => v.type !== "warmup" || v.done)],
      }));
      return { ...next, at: { e: a.e, s: Math.max(0, openSet(next.entries[a.e])) } };
    }
    case "applyWeight":
      return editEntry(d, a.e, (x) => ({
        ...x,
        sets: x.sets?.map((v) =>
          v.done || !isWorking(v) || v.type === "drop"
            ? v
            : { ...v, weight: a.weight ?? v.weight, reps: a.reps ?? v.reps },
        ),
      }));
    case "cardio":
      return editEntry(d, a.e, (x) => {
        const cardio = { ...x.cardio, minutes: x.cardio?.minutes ?? 0, ...a.patch };
        for (const key of ["distance", "calories", "avgHr"] as const) if (!cardio[key]) delete cardio[key];
        return { ...x, cardio };
      });
    case "cardioDone": {
      const next = editEntry(d, a.e, (x) => ({ ...x, cardioDone: a.done }));
      const at = a.done ? nextOpen(next.entries, { e: a.e, s: 0 }) : { e: a.e, s: 0 };
      return { ...next, at: at ?? { e: a.e, s: 0 }, watch: null, rest: null, ...(a.done ? { lastAt: a.now } : {}) };
    }
    case "add": {
      const entries = [...d.entries, ...a.entries];
      // Move on to the new exercises only when nothing else is waiting.
      const busy = d.entries.length > 0 && firstOpen(d.entries) !== null;
      return { ...d, entries, at: busy ? d.at : { e: d.entries.length, s: 0 } };
    }
    case "swap": {
      const old = d.entries[a.e];
      if (!old) return d;
      const entry = { ...a.entry, ...(old.from ? { from: old.from } : {}) };
      // Sets already done stay with the old exercise; the new one takes over from there.
      const put = entryStarted(old)
        ? [{ ...old, ...(old.sets ? { sets: old.sets.filter((x) => x.done) } : {}) }, entry]
        : [{ ...entry, k: old.k }];
      const entries = [...d.entries.slice(0, a.e), ...put, ...d.entries.slice(a.e + 1)];
      return { ...d, entries, at: { e: a.e + put.length - 1, s: 0 }, watch: null };
    }
    case "remove": {
      const entries = d.entries.filter((_, i) => i !== a.e);
      if (d.at.e !== a.e) return settle({ ...d, entries, at: { ...d.at, e: d.at.e - (d.at.e > a.e ? 1 : 0) } });
      const e = Math.min(a.e, entries.length - 1);
      return settle({ ...d, entries, at: nextOpen(entries, { e, s: -1 }) ?? { e: Math.max(0, e), s: 0 } });
    }
    case "move": {
      if (a.from === a.to || !d.entries[a.from] || !d.entries[a.to]) return d;
      const entries = [...d.entries];
      const [moved] = entries.splice(a.from, 1);
      entries.splice(a.to, 0, moved);
      const current = d.entries[d.at.e];
      return { ...d, entries, at: { e: Math.max(0, entries.indexOf(current)), s: d.at.s } };
    }
    case "rest":
      return { ...d, rest: a.rest };
    case "restBy": {
      if (!d.rest) return d;
      const endsAt = Math.max(a.now, Math.max(a.now, d.rest.endsAt) + a.sec * 1000);
      return { ...d, rest: { endsAt, total: Math.max(d.rest.total, Math.ceil((endsAt - a.now) / 1000)) } };
    }
    case "watch":
      return { ...d, watch: a.watch };
    case "meta":
      return { ...d, ...a.patch };
  }
}

/** Later sets that move together with this one: same weight, not done, same kind. */
export function linkedSets(entry: DraftEntry | undefined, s: number) {
  const sets = entry?.sets;
  const cur = sets?.[s];
  if (!sets || !cur || cur.type === "warmup" || cur.type === "drop") return [];
  return sets.flatMap((x, i) =>
    i > s && !x.done && isWorking(x) && x.type !== "drop" && x.weight === cur.weight ? [i] : [],
  );
}

const LOADED: Equipment[] = ["槓鈴", "啞鈴", "器械", "滑輪", "壺鈴"];

/** First time with an exercise and nobody has said how heavy yet. Once a set is done with 0 kg, 0 is the answer. */
export function weightUnknown(entry: DraftEntry | undefined, s: number, ex: Exercise | undefined, first: boolean) {
  const set = entry?.sets?.[s];
  return (
    first &&
    !!set &&
    !set.done &&
    set.weight === 0 &&
    !!ex &&
    !ex.bodyweight &&
    (!ex.equipment || LOADED.includes(ex.equipment)) &&
    !entry!.sets!.some((x) => x.done && x.weight === 0)
  );
}

export function draftProgress(d: Pick<Draft, "entries">) {
  let done = 0;
  let total = 0;
  let volume = 0;
  for (const e of d.entries) {
    if (e.sets) {
      for (const x of e.sets) {
        total++;
        if (!x.done) continue;
        done++;
        if (isWorking(x)) volume += x.weight * x.reps;
      }
    } else {
      total++;
      if (e.cardioDone) done++;
    }
  }
  return { done, total, volume };
}

/* ---------- Coaching ---------- */

export type Suggestion = { weight?: number; reps?: number; text: string };

/** Everything asked for was done last time → one small step up. */
export function suggestStep(
  ex: Exercise | undefined,
  past: PastEntry | undefined,
  entry: DraftEntry,
  step: number,
): Suggestion | null {
  const target = entry.target;
  if (!ex || !target || !past?.entry.sets) return null;
  const sets = straightSets(past.entry.sets);
  if (sets.length < Math.max(2, straightSets(entry.sets).length) || sets.some((x) => x.reps < target)) return null;
  const weight = sets[0].weight;
  if (sets.some((x) => x.weight !== weight)) return null;
  if (isTimed(ex)) {
    const reps = target + 5;
    return { reps, text: `上次 ${sets.length} 組都撐到 ${target} 秒，試試 ${reps} 秒` };
  }
  if (weight > 0) {
    const next = Math.round((weight + step) * 100) / 100;
    return { weight: next, text: `上次 ${sets.length} 組都做到 ${target} 下，試試 ${next} kg` };
  }
  if (!ex.bodyweight) return null;
  return { reps: target + 1, text: `上次 ${sets.length} 組都做到 ${target} 下，試試 ${target + 1} 下` };
}

export type Bests = { one: number; weight: number; reps: number; distance: number };

/** Best numbers before this workout; null when the exercise is new, so a first time is not a record. */
export function bestsOf(past: PastEntry[]): Bests | null {
  if (past.length === 0) return null;
  const best: Bests = { one: 0, weight: 0, reps: 0, distance: 0 };
  for (const { entry } of past) {
    for (const x of doneWorking(entry.sets)) {
      best.one = Math.max(best.one, e1rm(x.weight, x.reps));
      best.weight = Math.max(best.weight, x.weight);
      if (x.weight === 0) best.reps = Math.max(best.reps, x.reps);
    }
    best.distance = Math.max(best.distance, entry.cardio?.distance ?? 0);
  }
  return best;
}

/** Which record a set breaks, if any. */
export function recordOf(x: SetLog, bests: Bests | null, ex: Exercise | undefined) {
  if (!bests || !x.done || !isWorking(x) || x.reps <= 0) return null;
  const timed = isTimed(ex);
  if (x.weight > 0) {
    if (!timed && bests.one > 0 && e1rm(x.weight, x.reps) > bests.one + 0.01) return "估計 1RM";
    return bests.weight > 0 && x.weight > bests.weight ? "最重" : null;
  }
  return bests.reps > 0 && x.reps > bests.reps ? (timed ? "時間" : "次數") : null;
}

/** The one set in an entry that carries the trophy. */
export function recordIndex(entry: SessionEntry, bests: Bests | null, ex: Exercise | undefined) {
  let top = -1;
  let score = 0;
  entry.sets?.forEach((x, i) => {
    if (!recordOf(x, bests, ex)) return;
    const v = x.weight > 0 ? e1rm(x.weight, x.reps) : x.reps;
    if (v > score) {
      score = v;
      top = i;
    }
  });
  return top;
}

export type SessionRecord = { exerciseId: string; kind: string; set?: SetLog; distance?: number };

export function sessionRecords(s: Session, byId: Map<string, Exercise>, history: HistoryIndex): SessionRecord[] {
  return s.entries.flatMap((e): SessionRecord[] => {
    const ex = byId.get(e.exerciseId);
    const bests = bestsOf(pastBefore(history, e.exerciseId, s));
    if (e.sets) {
      const i = recordIndex(e, bests, ex);
      const kind = i >= 0 ? recordOf(e.sets[i], bests, ex) : null;
      return kind ? [{ exerciseId: e.exerciseId, kind, set: e.sets[i] }] : [];
    }
    const km = e.cardio?.distance ?? 0;
    return bests && bests.distance > 0 && km > bests.distance
      ? [{ exerciseId: e.exerciseId, kind: "最遠", distance: km }]
      : [];
  });
}

/** Row labels: working sets are numbered, the others show what they are. */
export function setLabels(sets: SetLog[]) {
  let n = 0;
  return sets.map((x) => {
    if (x.type === "warmup") return "熱";
    if (x.type === "drop") return "遞";
    n++;
    return x.type === "failure" ? "竭" : String(n);
  });
}

/** Last time's set for each row: warm-ups line up with warm-ups, working sets with working sets. */
export function lastTimeSets(sets: SetLog[], past: SetLog[] | undefined): (SetLog | undefined)[] {
  const kind = (x: SetLog) => (x.type === "warmup" || x.type === "drop" ? x.type : "work");
  const seen = new Map<string, number>();
  return sets.map((x) => {
    const k = kind(x);
    const i = seen.get(k) ?? 0;
    seen.set(k, i + 1);
    return past?.filter((p) => kind(p) === k)[i];
  });
}

const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

/** Plates for one side of the bar, or null when the weight cannot be loaded. */
export function platesPerSide(weight: number, bar: number): number[] | null {
  let left = Math.round(((weight - bar) / 2) * 100) / 100;
  if (left < 0) return null;
  const out: number[] = [];
  for (const p of PLATES) {
    while (left >= p - 0.001) {
      out.push(p);
      left = Math.round((left - p) * 100) / 100;
    }
  }
  return left > 0.001 ? null : out;
}

/** 每邊 20×2＋5, or empty when there is nothing useful to say. */
export function platesText(weight: number, bar: number) {
  if (weight === bar) return "空槓";
  const plates = platesPerSide(weight, bar);
  if (!plates) return "";
  const count = new Map<number, number>();
  for (const p of plates) count.set(p, (count.get(p) ?? 0) + 1);
  return `每邊 ${[...count].map(([p, n]) => (n > 1 ? `${p}×${n}` : p)).join("＋")}`;
}

/** Ramp up to the working weight. */
export function warmupSets(ex: Exercise | undefined, weight: number, step: number, bar: number): SetLog[] {
  const round = (v: number) => Math.round(v / step) * step;
  const plan: [number, number][] =
    ex?.equipment === "槓鈴"
      ? [[bar, 10], [round(weight * 0.5), 6], [round(weight * 0.7), 4], ...(weight >= 80 ? [[round(weight * 0.85), 2] as [number, number]] : [])]
      : [[round(weight * 0.5), 10], [round(weight * 0.75), 5]];
  const out: SetLog[] = [];
  for (const [w, reps] of plan) {
    const kg = Math.round(w * 100) / 100;
    if (kg <= 0 || kg >= weight || (out.length > 0 && kg <= out[out.length - 1].weight)) continue;
    out.push({ weight: kg, reps, done: false, type: "warmup" });
  }
  return out;
}

/** Where a drop set starts: about 80% of the set before it. undefined = leave the weight as it is. */
export function dropWeight(sets: SetLog[], s: number, step: number) {
  const before = sets[s - 1];
  const cur = sets[s];
  if (!before || !cur || cur.done || cur.weight < before.weight || before.weight <= 0) return undefined;
  return Math.round((Math.round((before.weight * 0.8) / step) * step) * 100) / 100;
}

/** Rest after a set, before the exercise's own setting is applied. */
export const restAfter = (set: SetLog | undefined, rest: number) =>
  set?.type === "warmup" ? Math.min(rest, 60) : rest;

/* ---------- Finishing ---------- */

const IDLE_MS = 20 * 60_000;

/** Minutes trained. Left open for a long while after the last set → counted up to that set. */
export function workoutMinutes(d: Pick<Draft, "startedAt" | "lastAt">, now: number) {
  const start = new Date(d.startedAt).getTime();
  const end = d.lastAt && now - d.lastAt > IDLE_MS ? d.lastAt + 60_000 : now;
  return Math.max(1, Math.round((end - start) / 60_000));
}

/** 胸＋肩 becomes 胸 when nothing of 肩 was done. A menu can have a ＋ in its own name, so longer names go first. */
function trainedTitle(title: string, trained: Set<string>, routines: Pick<Routine, "id" | "name">[]) {
  const done = new Set(routines.filter((r) => trained.has(r.id)).map((r) => r.name));
  if (done.size === 0) return title;
  const names = routines.map((r) => r.name).sort((a, b) => b.length - a.length);
  const kept: string[] = [];
  for (let rest = `${title}＋`; rest; ) {
    const part = names.find((n) => rest.startsWith(`${n}＋`)) ?? rest.slice(0, rest.indexOf("＋"));
    rest = rest.slice(part.length + 1);
    if (done.has(part) || !names.includes(part)) kept.push(part);
  }
  return kept.join("＋") || [...done].join("＋");
}

/** What gets saved: ticked work only, without the fields the draft needed. */
export function finishDraft(d: Draft, keepUndone: boolean, routines: Pick<Routine, "id" | "name">[] = []): Session {
  const entries = d.entries.flatMap((e): SessionEntry[] => {
    const base = { exerciseId: e.exerciseId, ...(e.from ? { from: e.from } : {}) };
    if (e.sets) {
      const sets = e.sets.filter((x) => x.done || (keepUndone && x.reps > 0)).map((x) => ({ ...x, done: true }));
      return sets.length ? [{ ...base, sets }] : [];
    }
    return (e.cardioDone || keepUndone) && e.cardio && e.cardio.minutes > 0 ? [{ ...base, cardio: e.cardio }] : [];
  });
  const trained = new Set(entries.flatMap((e) => (e.from ? [e.from] : [])));
  const routineId = !d.routineId || trained.size === 0 || trained.has(d.routineId) ? d.routineId : [...trained][0];
  return {
    id: d.id,
    date: d.date,
    title: trainedTitle(d.title.trim(), trained, routines) || "訓練",
    ...(routineId ? { routineId } : {}),
    startedAt: d.startedAt,
    durationMin: Math.max(1, Math.round(d.durationMin)),
    entries,
    note: d.note.trim(),
    ...(d.rpe ? { rpe: d.rpe } : {}),
  };
}

const plannedSets = (e: SessionEntry) => straightSets(e.sets).length;

/** Menus whose exercises, order or set counts were changed during this workout. */
export function changedRoutines(d: Draft, routines: Routine[]): Routine[] {
  const ids = [...new Set(d.entries.flatMap((e) => (e.from ? [e.from] : [])))];
  return ids.flatMap((id) => {
    const r = routines.find((x) => x.id === id);
    if (!r) return [];
    const now = d.entries.filter((e) => e.from === id);
    const same =
      now.length === r.items.length &&
      now.every((e, i) => {
        const it = r.items[i];
        return e.exerciseId === it.exerciseId && (!e.sets || plannedSets(e) === (it.sets ?? 3));
      });
    return same ? [] : [r];
  });
}

/** Menu items as they were trained, keeping targets that did not change. */
export function itemsFromEntries(entries: SessionEntry[], old: RoutineItem[] = []): RoutineItem[] {
  return entries.map((e) => {
    const before = old.find((it) => it.exerciseId === e.exerciseId);
    if (e.cardio) {
      return (
        before ?? {
          exerciseId: e.exerciseId,
          minutes: e.cardio.minutes,
          ...(e.cardio.distance ? { distance: e.cardio.distance } : {}),
        }
      );
    }
    const sets = straightSets(e.sets);
    const reps = before?.reps ?? Math.max(1, ...sets.map((x) => x.reps));
    return { ...before, exerciseId: e.exerciseId, sets: Math.max(1, sets.length), reps };
  });
}
