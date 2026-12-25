"use client";

import { ago } from "@/components/fitness/exercise-picker";
import { IconButton, TAP } from "@/components/fitness/ui";
import type { Field } from "@/components/fitness/workout/dock";
import {
  exerciseTag,
  formatCardio,
  formatEntry,
  formatKg,
  formatPace,
  formatSet,
  isTimed,
  isWorking,
  type Exercise,
} from "@/lib/fitness";
import {
  bestsOf,
  entryDone,
  lastTimeSets,
  recordIndex,
  setLabels,
  suggestStep,
  weightUnknown,
  type DraftAction,
  type DraftEntry,
  type PastEntry,
} from "@/lib/workout";
import { Check, Ellipsis, Pin, Plus, TrendingUp, Trophy } from "lucide-react";

/** One exercise. Only the current one is open; the rest are single lines you can jump to. */
export function EntryCard({
  entry,
  index,
  ex,
  current,
  setAt,
  field,
  past,
  note,
  step,
  act,
  onCell,
  onTick,
  onSetMenu,
  onMenu,
  onDetail,
}: {
  entry: DraftEntry;
  index: number;
  ex: Exercise | undefined;
  current: boolean;
  /** Which set the dock is pointing at */
  setAt: number;
  /** Field open in the number pad */
  field: Field | null;
  /** Earlier times, newest first */
  past: PastEntry[];
  /** Pinned reminder, e.g. seat position */
  note: string | undefined;
  step: number;
  act: (a: DraftAction) => void;
  onCell: (e: number, s: number, field: Field) => void;
  onTick: (e: number, s: number) => void;
  onSetMenu: (e: number, s: number) => void;
  onMenu: (e: number) => void;
  onDetail: (exerciseId: string) => void;
}) {
  const done = entryDone(entry);
  const trophy = entry.sets ? recordIndex(entry, bestsOf(past), ex) : -1;

  if (!current) {
    const ticked = entry.sets?.filter((x) => x.done).length ?? 0;
    const total = entry.sets?.length ?? 0;
    return (
      <button
        type="button"
        data-entry={entry.k}
        onClick={() => act({ t: "focus", e: index })}
        className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-2 text-left outline-none active:bg-wash focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
      >
        <span
          className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm tabular-nums ${
            done ? "bg-primary text-primary-foreground" : ticked ? "bg-accent text-accent-foreground" : "bg-wash text-muted-foreground"
          }`}
        >
          {done ? <Check className="size-4 stroke-[3]" /> : index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[15px] ${done ? "text-muted-foreground" : "font-medium text-ink"}`}>
            {ex?.name ?? "已刪除的動作"}
          </span>
          <span className="block truncate text-xs tabular-nums text-muted-foreground">{formatEntry(entry, ex)}</span>
        </span>
        {trophy >= 0 && <Trophy className="size-4 shrink-0 text-primary" aria-label="新紀錄" />}
        {!done && ticked > 0 && (
          <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {ticked}/{total}
          </span>
        )}
      </button>
    );
  }

  const last = past[0];
  return (
    <section data-entry={entry.k} className="scroll-my-3 rounded-2xl border border-primary/50 bg-card px-2.5 pb-2 pt-1.5">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => onDetail(entry.exerciseId)}
          className={`min-w-0 flex-1 rounded-lg px-1 py-1 text-left outline-none focus-visible:bg-wash ${TAP}`}
        >
          <span className="font-display block truncate text-lg leading-snug text-ink">{ex?.name ?? "已刪除的動作"}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {[exerciseTag(ex), last ? `上次 ${ago(last.date)}` : "第一次做"].filter(Boolean).join("・")}
          </span>
        </button>
        <IconButton label={`${ex?.name ?? "動作"} 的選項`} className="text-muted-foreground" onClick={() => onMenu(index)}>
          <Ellipsis />
        </IconButton>
      </div>
      {note && (
        <p className="mx-1 mb-1.5 flex gap-1.5 rounded-lg bg-wash px-2.5 py-1.5 text-sm text-ink">
          <Pin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 whitespace-pre-wrap">{note}</span>
        </p>
      )}
      {entry.sets ? (
        <Sets
          entry={entry}
          index={index}
          ex={ex}
          setAt={setAt}
          field={field}
          last={last}
          trophy={trophy}
          step={step}
          act={act}
          onCell={onCell}
          onTick={onTick}
          onSetMenu={onSetMenu}
        />
      ) : (
        <Cardio entry={entry} index={index} last={last} act={act} onCell={onCell} onTick={onTick} />
      )}
    </section>
  );
}

const GRID = "grid grid-cols-[2.75rem_minmax(0,1fr)_4.5rem_4rem_3rem] items-center gap-1.5";

function Sets({
  entry,
  index,
  ex,
  setAt,
  field,
  last,
  trophy,
  step,
  act,
  onCell,
  onTick,
  onSetMenu,
}: {
  entry: DraftEntry;
  index: number;
  ex: Exercise | undefined;
  setAt: number;
  field: Field | null;
  last: PastEntry | undefined;
  trophy: number;
  step: number;
  act: (a: DraftAction) => void;
  onCell: (e: number, s: number, field: Field) => void;
  onTick: (e: number, s: number) => void;
  onSetMenu: (e: number, s: number) => void;
}) {
  const sets = entry.sets ?? [];
  const labels = setLabels(sets);
  const before = lastTimeSets(sets, last?.entry.sets);
  const timed = isTimed(ex);
  const working = sets.filter(isWorking);
  const fresh = !working.some((x) => x.done);
  const idea = fresh ? suggestStep(ex, last, entry, step) : null;
  const taken = idea && working.every((x) => (idea.weight ?? x.weight) === x.weight && (idea.reps ?? x.reps) === x.reps);
  const cell = `flex h-11 min-w-0 items-center justify-center rounded-xl text-lg tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring ${TAP}`;

  return (
    <>
      {idea && !taken && (
        <div className="mx-1 mb-1.5 flex items-center gap-2 rounded-xl bg-accent py-1 pl-3 pr-1 text-sm text-accent-foreground">
          <TrendingUp className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 leading-snug">{idea.text}</span>
          <button
            type="button"
            onClick={() => act({ t: "applyWeight", e: index, weight: idea.weight, reps: idea.reps })}
            className={`h-10 shrink-0 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground outline-none active:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
          >
            套用
          </button>
        </div>
      )}
      <div className={`${GRID} px-0.5 pb-0.5 text-center text-xs text-muted-foreground`}>
        <span>組</span>
        <span>上次</span>
        <span>{ex?.bodyweight ? "＋kg" : "kg"}</span>
        <span>{timed ? "秒" : "次"}</span>
        <span className="sr-only">完成</span>
      </div>
      <ol className="space-y-1">
        {sets.map((x, s) => {
          const here = s === setAt;
          const prev = before[s];
          const value = (f: "weight" | "reps", text: string) => (
            <button
              type="button"
              aria-label={`第 ${s + 1} 列 ${f === "weight" ? "重量" : timed ? "秒數" : "次數"} ${text}`}
              onClick={() => onCell(index, s, f)}
              className={`${cell} ${
                here && field === f
                  ? "bg-card font-medium text-ink ring-2 ring-primary"
                  : here && !x.done
                    ? "bg-card font-medium text-ink ring-1 ring-primary/60"
                    : x.done
                      ? "text-ink"
                      : "bg-wash text-ink"
              }`}
            >
              {text}
            </button>
          );
          return (
            <li
              key={s}
              data-set={here ? "current" : undefined}
              className={`${GRID} scroll-my-3 rounded-xl p-0.5 ${x.done ? "bg-accent" : here ? "bg-wash" : ""}`}
            >
              <button
                type="button"
                onClick={() => onSetMenu(index, s)}
                aria-label={`第 ${s + 1} 列，${labels[s]}，選項`}
                className={`${cell} gap-0.5 text-base! ${
                  x.type ? "font-medium text-primary" : here ? "font-medium text-ink" : "text-muted-foreground"
                }`}
              >
                {labels[s]}
                {s === trophy && <Trophy className="size-3.5 text-primary" aria-label="新紀錄" />}
              </button>
              <button
                type="button"
                disabled={!prev || x.done}
                aria-label={prev ? `上次 ${formatSet(prev, ex)}，點一下照填` : "上次沒有這組"}
                onClick={() => {
                  if (!prev) return;
                  act({ t: "focus", e: index, s });
                  act({ t: "value", e: index, s, patch: { weight: prev.weight, reps: prev.reps } });
                }}
                className={`${cell} text-sm! text-muted-foreground active:text-ink`}
              >
                <span className="truncate">{prev ? formatSet(prev, ex) : "–"}</span>
              </button>
              {value("weight", x.weight ? formatKg(x.weight) : ex?.bodyweight || weightUnknown(entry, s, ex, !last) ? "–" : "0")}
              {value("reps", String(x.reps))}
              <button
                type="button"
                aria-label={x.done ? `取消完成第 ${s + 1} 列` : `完成第 ${s + 1} 列`}
                aria-pressed={x.done}
                disabled={!x.done && x.reps <= 0}
                onClick={() => onTick(index, s)}
                className={`flex h-11 items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 ${TAP} ${
                  x.done ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"
                }`}
              >
                <Check className="size-5 stroke-[2.5]" />
              </button>
            </li>
          );
        })}
      </ol>
      <button
        type="button"
        onClick={() => act({ t: "addSet", e: index })}
        className={`mt-1 flex h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm text-primary outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
      >
        <Plus className="size-4" />
        加一組
      </button>
    </>
  );
}

function Cardio({
  entry,
  index,
  last,
  act,
  onCell,
  onTick,
}: {
  entry: DraftEntry;
  index: number;
  last: PastEntry | undefined;
  act: (a: DraftAction) => void;
  onCell: (e: number, s: number, field: Field) => void;
  onTick: (e: number, s: number) => void;
}) {
  const c = entry.cardio;
  const prev = last?.entry.cardio;
  const extras = [c?.calories ? `${c.calories} 大卡` : "", c?.avgHr ? `心率 ${c.avgHr}` : ""].filter(Boolean);
  return (
    <div className="space-y-1 pb-1">
      <div className={`flex items-center gap-2 rounded-xl p-1 pl-3 ${entry.cardioDone ? "bg-accent" : "bg-wash"}`}>
        <button
          type="button"
          onClick={() => onCell(index, 0, "minutes")}
          className={`min-w-0 flex-1 text-left outline-none focus-visible:underline ${TAP}`}
        >
          <span className="block text-xl font-medium tabular-nums text-ink">{formatCardio(c)}</span>
          <span className="block truncate text-xs tabular-nums text-muted-foreground">
            {[c?.distance ? formatPace(c.minutes, c.distance) : "", ...extras].filter(Boolean).join("・") || "點一下輸入時間和距離"}
          </span>
        </button>
        <button
          type="button"
          aria-label={entry.cardioDone ? "取消完成" : "完成"}
          aria-pressed={!!entry.cardioDone}
          onClick={() => onTick(index, 0)}
          className={`flex size-12 shrink-0 items-center justify-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring ${TAP} ${
            entry.cardioDone ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"
          }`}
        >
          <Check className="size-5 stroke-[2.5]" />
        </button>
      </div>
      {prev && !entry.cardioDone && (
        <button
          type="button"
          onClick={() => act({ t: "cardio", e: index, patch: { minutes: prev.minutes, distance: prev.distance } })}
          className={`flex h-10 w-full items-center rounded-xl px-3 text-left text-sm tabular-nums text-muted-foreground outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
        >
          上次 {formatCardio(prev)}
          {prev.distance ? `・${formatPace(prev.minutes, prev.distance)}` : ""}
        </button>
      )}
    </div>
  );
}
