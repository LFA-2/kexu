"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BUILTIN_EXERCISES } from "@/lib/exercise-library";
import {
  EMPTY_FITNESS,
  isFitnessState,
  ROUTINE_COLORS,
  weightStep,
  type BodyLog,
  type Exercise,
  type ExercisePref,
  type FitnessState,
  type Routine,
  type Session,
} from "@/lib/fitness";
import { applyOp, parseQueue, queued, type FitnessOp, type QueuedOp } from "@/lib/fitness-ops";
import type { Program } from "@/lib/routine-builder";
import { uid } from "@/lib/utils";
import { buildHistory, recentWeights, usageCount, type HistoryIndex } from "@/lib/workout";
import { useCloudDoc, type SyncStatus } from "@/store/cloud-doc";

export type RoutineInput = Omit<Routine, "id" | "createdAt"> & { id?: string };

type FitnessStore = FitnessState & {
  readOnly: boolean;
  loaded: boolean;
  syncStatus: SyncStatus;
  /** Changes kept on this device because they have not reached the server yet */
  waiting: number;
  /** Built-in plus custom exercises, hidden ones included (old sessions need their names) */
  allExercises: Exercise[];
  exerciseById: Map<string, Exercise>;
  /** exercise id → every time it was done, newest first */
  history: HistoryIndex;
  usage: Map<string, number>;
  /** How much one press of ± changes the weight of an exercise */
  stepOf: (exerciseId: string) => number;
  addExercise: (input: Omit<Exercise, "id" | "custom">) => Exercise;
  updateExercise: (exercise: Exercise) => void;
  /** Takes a custom exercise out of the picker. Saved and running workouts keep its name. */
  removeExercise: (id: string) => void;
  setPref: (exerciseId: string, patch: ExercisePref) => void;
  /** `days` (1–7) replaces the weekdays this routine is planned on. */
  saveRoutine: (routine: RoutineInput, days?: number[]) => string;
  removeRoutine: (id: string) => void;
  setDayPlan: (day: number, routineIds: string[]) => void;
  importProgram: (program: Program, schedule: boolean) => void;
  saveSession: (session: Session) => void;
  removeSession: (id: string) => void;
  setBody: (date: string, log: BodyLog | null) => void;
  setRestSec: (sec: number) => void;
};

const FitnessContext = createContext<FitnessStore | null>(null);

const queueKey = (ownerId: string) => `kexu-fitness-queue-${ownerId}`;

function readQueue(ownerId: string) {
  try {
    return parseQueue(localStorage.getItem(queueKey(ownerId)));
  } catch {
    return [];
  }
}

/** Mount with `key={ownerId}` so switching people starts from a clean slate. */
export function FitnessProvider({
  ownerId,
  editable,
  children,
}: {
  ownerId: string;
  editable: boolean;
  children: ReactNode;
}) {
  const { state: doc, loaded, syncStatus, mutate } = useCloudDoc<FitnessState>({
    table: "fitness_data",
    rpc: "save_fitness_data",
    cacheKey: `kexu-cache-fitness-${ownerId}`,
    ownerId,
    editable,
    empty: EMPTY_FITNESS,
    isValid: isFitnessState,
  });

  // Gyms have bad reception: changes wait here until the server has them, and survive a restart.
  const [queue, setQueue] = useState<QueuedOp[]>(() => (editable ? readQueue(ownerId) : []));
  const queueRef = useRef(queue);
  const sendingRef = useRef(0);

  const writeQueue = useCallback(
    (next: QueuedOp[]) => {
      queueRef.current = next;
      setQueue(next);
      try {
        if (next.length) localStorage.setItem(queueKey(ownerId), JSON.stringify(next));
        else localStorage.removeItem(queueKey(ownerId));
      } catch {
        // storage full or unavailable: still queued in memory
      }
    },
    [ownerId],
  );

  /** Save everything queued so far, oldest first, including changes an earlier attempt failed to save. */
  const flush = useCallback(() => {
    const last = queueRef.current.at(-1)?.q;
    if (!last) return;
    const upToLast = () => {
      const q = queueRef.current;
      return q.slice(0, q.findIndex((op) => op.q === last) + 1);
    };
    sendingRef.current += 1;
    void mutate((prev) => upToLast().reduce(applyOp, prev)).then((ok) => {
      sendingRef.current -= 1;
      if (ok) writeQueue(queueRef.current.slice(upToLast().length));
    });
  }, [mutate, writeQueue]);

  const dispatch = useCallback(
    (...ops: FitnessOp[]) => {
      if (!editable || ops.length === 0) return;
      writeQueue([...queueRef.current, ...ops.map(queued)]);
      flush();
    },
    [editable, writeQueue, flush],
  );

  const waiting = queue.length;
  useEffect(() => {
    if (syncStatus !== "synced" || waiting === 0) return;
    const t = setTimeout(() => {
      if (sendingRef.current === 0) flush();
    }, 0);
    return () => clearTimeout(t);
  }, [syncStatus, waiting, flush]);

  const state = useMemo(() => queue.reduce(applyOp, doc), [queue, doc]);

  const allExercises = useMemo(() => [...BUILTIN_EXERCISES, ...state.exercises], [state.exercises]);
  const exerciseById = useMemo(() => new Map(allExercises.map((e) => [e.id, e])), [allExercises]);
  const history = useMemo(() => buildHistory(state.sessions), [state.sessions]);
  const usage = useMemo(() => usageCount(history), [history]);
  const prefs = state.prefs;
  const stepOf = useCallback(
    (id: string) => weightStep(exerciseById.get(id), prefs?.[id], recentWeights(history.get(id))),
    [exerciseById, prefs, history],
  );

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  const actions = useMemo(
    () => ({
      addExercise: (input: Omit<Exercise, "id" | "custom">) => {
        const exercise: Exercise = { ...input, name: input.name.trim().slice(0, 40), id: uid("ex"), custom: true };
        dispatch({ t: "exercise", exercise });
        return exercise;
      },
      updateExercise: (exercise: Exercise) => dispatch({ t: "exercise", exercise }),
      removeExercise: (id: string) => {
        const exercise = stateRef.current.exercises.find((e) => e.id === id);
        if (exercise) dispatch({ t: "exercise", exercise: { ...exercise, hidden: true } });
      },
      setPref: (exerciseId: string, patch: ExercisePref) => dispatch({ t: "pref", exerciseId, patch }),
      saveRoutine: (input: RoutineInput, days?: number[]) => {
        const old = stateRef.current.routines.find((r) => r.id === input.id);
        const routine: Routine = {
          ...old,
          ...input,
          id: input.id ?? uid("rt"),
          createdAt: old?.createdAt ?? new Date().toISOString(),
        };
        dispatch({ t: "routine", routine, ...(days ? { days } : {}) });
        return routine.id;
      },
      removeRoutine: (id: string) => dispatch({ t: "routine-del", id }),
      setDayPlan: (day: number, ids: string[]) => dispatch({ t: "day", day, ids }),
      importProgram: (program: Program, schedule: boolean) => {
        const n = stateRef.current.routines.length;
        const createdAt = new Date().toISOString();
        dispatch(
          ...program.routines.map(({ days, ...r }, i): FitnessOp => ({
            t: "routine",
            routine: { ...r, id: uid("rt"), color: ROUTINE_COLORS[(n + i) % ROUTINE_COLORS.length], createdAt },
            ...(schedule ? { days } : {}),
          })),
        );
      },
      saveSession: (session: Session) => dispatch({ t: "session", session }),
      removeSession: (id: string) => dispatch({ t: "session-del", id }),
      setBody: (date: string, log: BodyLog | null) => dispatch({ t: "body", date, log }),
      setRestSec: (sec: number) => dispatch({ t: "rest", sec }),
    }),
    [dispatch],
  );

  const value = useMemo<FitnessStore>(
    () => ({
      ...state,
      ...actions,
      readOnly: !editable,
      loaded,
      syncStatus,
      waiting,
      allExercises,
      exerciseById,
      history,
      usage,
      stepOf,
    }),
    [state, actions, editable, loaded, syncStatus, waiting, allExercises, exerciseById, history, usage, stepOf],
  );

  return <FitnessContext.Provider value={value}>{children}</FitnessContext.Provider>;
}

export function useFitness() {
  const ctx = useContext(FitnessContext);
  if (!ctx) throw new Error("useFitness must be used within FitnessProvider");
  return ctx;
}
