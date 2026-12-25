import {
  dayRoutineIds,
  type BodyLog,
  type Exercise,
  type ExercisePref,
  type FitnessState,
  type Routine,
  type Session,
} from "@/lib/fitness";
import { uid } from "@/lib/utils";

/**
 * Every change to the fitness document, as data. Applying one twice gives the same result, so changes made
 * without a connection can wait on the device and be replayed on top of the server copy later.
 */
export type FitnessOp =
  | { t: "session"; session: Session }
  | { t: "session-del"; id: string }
  | { t: "routine"; routine: Routine; days?: number[] }
  | { t: "routine-del"; id: string }
  | { t: "day"; day: number; ids: string[] }
  | { t: "exercise"; exercise: Exercise }
  | { t: "pref"; exerciseId: string; patch: ExercisePref }
  | { t: "body"; date: string; log: BodyLog | null }
  | { t: "rest"; sec: number };

/** `q` tells queued changes apart; it never reaches the server. (Not `id`: deletions already have one.) */
export type QueuedOp = FitnessOp & { q: string };

export const queued = (op: FitnessOp): QueuedOp => ({ ...op, q: uid("op") });

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

function setDay(weekPlan: FitnessState["weekPlan"], day: number, ids: string[]) {
  const next = { ...weekPlan };
  if (ids.length) next[String(day)] = ids;
  else delete next[String(day)];
  return next;
}

export function applyOp(state: FitnessState, op: FitnessOp): FitnessState {
  switch (op.t) {
    case "session":
      return { ...state, sessions: upsert(state.sessions, op.session) };
    case "session-del":
      return { ...state, sessions: state.sessions.filter((s) => s.id !== op.id) };
    case "routine": {
      let weekPlan = state.weekPlan;
      if (op.days) {
        for (let d = 1; d <= 7; d++) {
          const ids = dayRoutineIds(weekPlan, d);
          const want = op.days.includes(d);
          if (want === ids.includes(op.routine.id)) continue;
          weekPlan = setDay(weekPlan, d, want ? [...ids, op.routine.id] : ids.filter((x) => x !== op.routine.id));
        }
      }
      return { ...state, routines: upsert(state.routines, op.routine), weekPlan };
    }
    case "routine-del": {
      let weekPlan = state.weekPlan;
      for (let d = 1; d <= 7; d++) {
        const ids = dayRoutineIds(weekPlan, d);
        if (ids.includes(op.id)) weekPlan = setDay(weekPlan, d, ids.filter((x) => x !== op.id));
      }
      return { ...state, routines: state.routines.filter((r) => r.id !== op.id), weekPlan };
    }
    case "day":
      return { ...state, weekPlan: setDay(state.weekPlan, op.day, op.ids) };
    case "exercise":
      return { ...state, exercises: upsert(state.exercises, op.exercise) };
    case "pref": {
      const merged = { ...state.prefs?.[op.exerciseId], ...op.patch };
      for (const key of Object.keys(merged) as (keyof ExercisePref)[]) if (!merged[key]) delete merged[key];
      const prefs = { ...state.prefs };
      if (Object.keys(merged).length) prefs[op.exerciseId] = merged;
      else delete prefs[op.exerciseId];
      return { ...state, prefs };
    }
    case "body": {
      const body = { ...state.body };
      if (!op.log || (op.log.weight === undefined && op.log.fat === undefined)) delete body[op.date];
      else body[op.date] = op.log;
      return { ...state, body };
    }
    case "rest":
      return { ...state, restSec: op.sec };
  }
}

const KINDS = new Set<string>([
  "session", "session-del", "routine", "routine-del", "day", "exercise", "pref", "body", "rest",
]);

export function parseQueue(text: string | null): QueuedOp[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.filter(
      (x): x is QueuedOp => !!x && typeof x === "object" && typeof x.q === "string" && KINDS.has(x.t),
    );
  } catch {
    return [];
  }
}
