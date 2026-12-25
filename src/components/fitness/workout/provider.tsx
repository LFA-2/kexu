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
import { useDevicePrefs, useWakeLock } from "@/components/fitness/clock";
import { Confirm, FullScreen, useSheet } from "@/components/fitness/ui";
import { Summary, type MenuUpdate } from "@/components/fitness/workout/finish";
import { Logger } from "@/components/fitness/workout/logger";
import { MiniBar } from "@/components/fitness/workout/mini-bar";
import { toDateKey } from "@/lib/dates";
import { chime, prepareSound } from "@/lib/device";
import { isTimed, ROUTINE_COLORS, type Routine, type Session } from "@/lib/fitness";
import { weekStart } from "@/lib/progress";
import {
  draftFromSession,
  draftProgress,
  draftReducer,
  newDraft,
  newestFirst,
  openDraft,
  repeatSession,
  sessionRecords,
  type Draft,
  type DraftAction,
  type SessionRecord,
} from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";

export type WorkoutApi = {
  /** The unfinished workout, if there is one */
  active: { title: string } | null;
  /** Start now. No routines = an empty workout. */
  start: (routines: Routine[]) => void;
  /** Same exercises and sets as an old one */
  repeat: (session: Session) => void;
  /** Correct a saved workout */
  edit: (session: Session) => void;
  /** Write down a workout from another day */
  record: (date: string, routines: Routine[]) => void;
  resume: () => void;
};

const WorkoutContext = createContext<WorkoutApi | null>(null);

export function useWorkout() {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error("useWorkout must be used within WorkoutProvider");
  return ctx;
}

const draftKey = (owner: string) => `kexu-workout-draft-${owner}`;

function readDraft(owner: string) {
  try {
    return openDraft(JSON.parse(localStorage.getItem(draftKey(owner)) ?? "null"));
  } catch {
    return null;
  }
}

type Paper = { draft: Draft; first: Draft; isNew: boolean };
type Finished = { session: Session; records: SessionRecord[]; before: Session | null; weekCount: number };
type Screen =
  | { kind: "live"; draft: Draft }
  | ({ kind: "paper" } & Paper)
  | ({ kind: "done" } & Finished);

const touched = ({ draft, first }: Paper) =>
  draft.entries !== first.entries ||
  draft.title !== first.title ||
  draft.date !== first.date ||
  draft.note !== first.note ||
  draft.rpe !== first.rpe ||
  draft.durationMin !== first.durationMin;

/**
 * The running workout lives above all pages: it survives switching tabs, closing the app and iOS killing it.
 * Mount inside your own FitnessProvider.
 */
export function WorkoutProvider({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const fitness = useFitness();
  const [live, setLive] = useState(() => readDraft(ownerId));
  /** A past workout being written down or corrected; no timers, not kept if the app closes */
  const [paper, setPaper] = useState<Paper | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  /** Wants to begin while another workout is unfinished */
  const waiting = useSheet<{ draft: Draft; running: string; done: number }>();
  const { show: ask } = waiting;
  const [leaving, setLeaving] = useState(false);
  const device = useDevicePrefs();

  useEffect(() => {
    try {
      if (live) localStorage.setItem(draftKey(ownerId), JSON.stringify(live));
      else localStorage.removeItem(draftKey(ownerId));
    } catch {
      // storage full or unavailable: the workout still works, it just will not survive a restart
    }
  }, [ownerId, live]);

  const open = !!live?.open;
  useWakeLock(open && device.awake);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(prepareSound, 800);
    return () => clearTimeout(t);
  }, [open]);

  const restEnds = live?.rest?.endsAt;
  const holding = live?.watch && live.entries[live.at.e]?.k === live.watch.k ? live.entries[live.at.e] : undefined;
  const holdFor = holding && isTimed(fitness.exerciseById.get(holding.exerciseId)) ? holding.sets?.[live!.at.s]?.reps : 0;
  const holdEnds = live?.watch && holdFor ? live.watch.startedAt + holdFor * 1000 : undefined;
  useEffect(() => {
    const timers = [restEnds, holdEnds].flatMap((end) => {
      const wait = end ? end - Date.now() : -1;
      if (!end || wait < 0) return [];
      return [
        setTimeout(() => {
          // The phone was asleep: ringing long after the fact only confuses.
          if (Date.now() - end < 2000) chime();
        }, wait),
      ];
    });
    return () => timers.forEach(clearTimeout);
  }, [restEnds, holdEnds]);

  const latest = useRef({ fitness, live });
  useEffect(() => {
    latest.current = { fitness, live };
  });

  const begin = useCallback(
    (draft: Draft) => {
      const running = latest.current.live;
      const done = running ? draftProgress(running).done : 0;
      // Opened but never used: nothing to lose.
      if (running && done > 0) ask({ draft, running: running.title, done });
      else setLive(draft);
    },
    [ask],
  );

  const title = live?.title;
  const active = useMemo(() => (title === undefined ? null : { title }), [title]);
  const api = useMemo<WorkoutApi>(
    () => ({
      active,
      start: (routines) => {
        const f = latest.current.fitness;
        begin(newDraft(routines, f.exerciseById, f.history));
      },
      repeat: (session) => {
        const f = latest.current.fitness;
        begin(repeatSession(session, f.exerciseById, f.history));
      },
      edit: (session) => {
        const draft = draftFromSession(session);
        setPaper({ draft, first: draft, isNew: false });
      },
      record: (date, routines) => {
        const f = latest.current.fitness;
        const base = newDraft(routines, f.exerciseById, f.history);
        const draft: Draft = {
          ...base,
          date,
          startedAt: new Date(`${date}T12:00:00`).toISOString(),
          durationMin: Math.max(30, Math.round((draftProgress(base).total * 2.5) / 5) * 5),
        };
        setPaper({ draft, first: draft, isNew: true });
      },
      resume: () => setLive((d) => d && draftReducer(d, { t: "open", open: true })),
    }),
    [active, begin],
  );

  const actLive = useCallback((a: DraftAction) => setLive((d) => d && draftReducer(d, a)), []);
  const actPaper = useCallback(
    (a: DraftAction) => setPaper((p) => p && { ...p, draft: draftReducer(p.draft, a) }),
    [],
  );

  function save(session: Session, menus: MenuUpdate[], celebrate: boolean) {
    const { exerciseById, history, sessions, routines } = fitness;
    if (celebrate) {
      const from = toDateKey(weekStart(new Date(`${session.date}T12:00:00`)));
      setFinished({
        session,
        records: sessionRecords(session, exerciseById, history),
        before:
          sessions
            .filter((s) => s.id !== session.id && s.date <= session.date && (session.routineId ? s.routineId === session.routineId && s.title === session.title : false))
            .sort(newestFirst)[0] ?? null,
        weekCount: sessions.filter((s) => s.id !== session.id && s.date >= from && s.date <= session.date).length + 1,
      });
    }
    fitness.saveSession(session);
    menus.forEach((m, i) =>
      fitness.saveRoutine(
        m.routine
          ? { ...m.routine, items: m.items }
          : { name: m.name, items: m.items, note: "", color: ROUTINE_COLORS[(routines.length + i) % ROUTINE_COLORS.length] },
      ),
    );
    if (celebrate) setLive(null);
    else setPaper(null);
  }

  const screen = useMemo<Screen | null>(
    () =>
      finished
        ? { kind: "done", ...finished }
        : paper
          ? { kind: "paper", ...paper }
          : live?.open
            ? { kind: "live", draft: live }
            : null,
    [finished, paper, live],
  );
  // Keep the last screen while the panel slides away.
  const [shown, setShown] = useState(screen);
  if (screen && screen !== shown) setShown(screen);

  const leavePaper = () => (paper && touched(paper) ? setLeaving(true) : setPaper(null));

  return (
    <WorkoutContext.Provider value={api}>
      {children}
      {live && !live.open && <MiniBar draft={live} onOpen={api.resume} />}
      <FullScreen
        open={!!screen}
        label="訓練"
        onClose={() => {
          if (finished) setFinished(null);
          else if (paper) leavePaper();
          else actLive({ t: "open", open: false });
        }}
      >
        {shown?.kind === "done" && <Summary {...shown} onClose={() => setFinished(null)} />}
        {shown?.kind === "live" && (
          <Logger
            key={shown.draft.id}
            live
            isNew
            draft={shown.draft}
            act={actLive}
            onClose={() => actLive({ t: "open", open: false })}
            onSave={(session, menus) => save(session, menus, true)}
            onDiscard={() => setLive(null)}
          />
        )}
        {shown?.kind === "paper" && (
          <Logger
            key={`paper-${shown.draft.id}`}
            live={false}
            isNew={shown.isNew}
            draft={shown.draft}
            act={actPaper}
            onClose={leavePaper}
            onSave={(session, menus) => save(session, menus, false)}
            onDiscard={() => setPaper(null)}
          />
        )}
        <Confirm
          open={leaving}
          onClose={() => setLeaving(false)}
          title="還沒儲存"
          body="離開的話，這次的修改不會留下來。"
          actions={[{ label: "不儲存，離開", danger: true, onClick: () => setPaper(null) }]}
          cancel="繼續編輯"
        />
      </FullScreen>
      <Confirm
        open={waiting.open}
        onClose={waiting.hide}
        title={`「${waiting.data?.running ?? "訓練"}」還沒結束`}
        body={`已經完成 ${waiting.data?.done ?? 0} 組。開始新的會放棄它。`}
        actions={[
          { label: "繼續那個訓練", onClick: api.resume },
          { label: "放棄它，開始新的", danger: true, onClick: () => waiting.data && setLive(waiting.data.draft) },
        ]}
      />
    </WorkoutContext.Provider>
  );
}
