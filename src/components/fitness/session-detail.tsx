"use client";

import { useMemo, useState } from "react";
import { ExerciseDetail } from "@/components/fitness/exercise-detail";
import type { EditorSeed } from "@/components/fitness/routine-editor";
import { Confirm, Sheet, SheetRow, TAP, useSheet } from "@/components/fitness/ui";
import { useWorkout } from "@/components/fitness/workout/provider";
import { formatShortDate } from "@/lib/dates";
import {
  formatCardio,
  formatPace,
  formatSet,
  formatVolume,
  sessionSets,
  sessionVolume,
  type Session,
} from "@/lib/fitness";
import { itemsFromEntries, sessionRecords } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { ChevronRight, ListPlus, RotateCcw, Trash2, Trophy } from "lucide-react";

/** 52 分・21 組・4,320 kg */
export function sessionLine(s: Session) {
  const sets = sessionSets(s);
  const volume = sessionVolume(s);
  const km = s.entries.reduce((a, e) => a + (e.cardio?.distance ?? 0), 0);
  return [
    `${s.durationMin} 分`,
    sets ? `${sets} 組` : "",
    volume ? formatVolume(volume) : "",
    km ? `${Math.round(km * 100) / 100} km` : "",
  ]
    .filter(Boolean)
    .join("・");
}

const SET_MARK = { warmup: "熱身", drop: "遞減", failure: "力竭" };

export function SessionDetail({
  open,
  id,
  onClose,
  onSaveAsMenu,
}: {
  open: boolean;
  id: string | null;
  onClose: () => void;
  onSaveAsMenu: (seed: EditorSeed) => void;
}) {
  const { sessions, readOnly } = useFitness();
  const workout = useWorkout();
  const found = sessions.find((s) => s.id === id);
  // A deleted session stays on screen until the sheet is gone.
  const [kept, setKept] = useState(found);
  if (found && found !== kept) setKept(found);
  const session = found ?? (kept?.id === id ? kept : undefined);

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={session?.title ?? "訓練"}
      description={session && `${formatShortDate(session.date)}・${sessionLine(session)}`}
      action={
        session &&
        !readOnly && (
          <button
            type="button"
            onClick={() => {
              onClose();
              workout.edit(session);
            }}
            className={`h-10 shrink-0 rounded-full bg-wash px-4 text-sm font-medium text-ink outline-none active:bg-border focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
          >
            編輯
          </button>
        )
      }
    >
      {session && <Body session={session} onClose={onClose} onSaveAsMenu={onSaveAsMenu} />}
    </Sheet>
  );
}

function Body({
  session,
  onClose,
  onSaveAsMenu,
}: {
  session: Session;
  onClose: () => void;
  onSaveAsMenu: (seed: EditorSeed) => void;
}) {
  const { exerciseById, history, readOnly, removeSession } = useFitness();
  const workout = useWorkout();
  const detail = useSheet<string>();
  const [removing, setRemoving] = useState(false);
  const records = useMemo(
    () => new Map(sessionRecords(session, exerciseById, history).map((r) => [r.exerciseId, r.kind])),
    [session, exerciseById, history],
  );

  return (
    <div className="space-y-4">
      {(session.note || session.rpe) && (
        <p className="whitespace-pre-wrap rounded-xl bg-wash px-3.5 py-2.5 text-sm text-ink">
          {[session.rpe ? `累的程度 ${session.rpe}/10` : "", session.note].filter(Boolean).join("\n")}
        </p>
      )}
      <ul className="divide-y divide-border/60">
        {session.entries.map((e, i) => {
          const ex = exerciseById.get(e.exerciseId);
          const c = e.cardio;
          return (
            <li key={i} className="py-3 first:pt-0">
              <button
                type="button"
                onClick={() => detail.show(e.exerciseId)}
                className={`-my-1 flex min-h-9 w-full items-center gap-1.5 text-left outline-none focus-visible:underline ${TAP}`}
              >
                <span className="min-w-0 truncate text-[15px] font-medium text-ink">{ex?.name ?? "已刪除的動作"}</span>
                {records.has(e.exerciseId) && (
                  <span className="flex shrink-0 items-center gap-1 text-xs text-primary">
                    <Trophy className="size-3.5" />
                    {records.get(e.exerciseId)}
                  </span>
                )}
                <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
              </button>
              <div className="mt-1.5 flex flex-wrap gap-1.5 text-sm tabular-nums">
                {e.sets?.map((x, k) => (
                  <span
                    key={k}
                    className={`rounded-lg px-2 py-1 ${x.type === "warmup" ? "border border-dashed border-border text-muted-foreground" : "bg-wash text-ink"}`}
                  >
                    {x.type && <span className="mr-1 text-xs text-muted-foreground">{SET_MARK[x.type]}</span>}
                    {formatSet(x, ex)}
                  </span>
                ))}
                {c && (
                  <span className="rounded-lg bg-wash px-2 py-1 text-ink">
                    {[
                      formatCardio(c),
                      c.distance ? formatPace(c.minutes, c.distance) : "",
                      c.calories ? `${c.calories} 大卡` : "",
                      c.avgHr ? `心率 ${c.avgHr}` : "",
                    ]
                      .filter(Boolean)
                      .join("・")}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {!readOnly && (
        <div className="-mx-2 border-t border-border/60 pt-2">
          <SheetRow
            icon={<RotateCcw />}
            label="再練一次"
            hint="現在開始，帶入這次的動作和重量"
            onClick={() => {
              onClose();
              workout.repeat(session);
            }}
          />
          <SheetRow
            icon={<ListPlus />}
            label="存成菜單"
            onClick={() => {
              onClose();
              onSaveAsMenu({ name: session.title, items: itemsFromEntries(session.entries) });
            }}
          />
          <SheetRow icon={<Trash2 />} label="刪除這次紀錄" danger onClick={() => setRemoving(true)} />
        </div>
      )}
      <ExerciseDetail open={detail.open} exerciseId={detail.data} onClose={detail.hide} />
      <Confirm
        open={removing}
        onClose={() => setRemoving(false)}
        title="刪除這次紀錄？"
        body={`${formatShortDate(session.date)}「${session.title}」刪除後救不回來。`}
        actions={[
          {
            label: "刪除",
            danger: true,
            onClick: () => {
              onClose();
              removeSession(session.id);
            },
          },
        ]}
      />
    </div>
  );
}
