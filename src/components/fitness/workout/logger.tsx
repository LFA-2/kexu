"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExerciseDetail } from "@/components/fitness/exercise-detail";
import { ExercisePicker } from "@/components/fitness/exercise-picker";
import { Confirm, Empty, IconButton, TAP, Tone, useSheet } from "@/components/fitness/ui";
import { Dock, type Field, type Pad } from "@/components/fitness/workout/dock";
import { EntryCard } from "@/components/fitness/workout/entry-card";
import { FinishSheet, type MenuUpdate } from "@/components/fitness/workout/finish";
import {
  ExerciseMenu,
  OrderSheet,
  RoutineChooser,
  SetMenu,
  WorkoutMenu,
} from "@/components/fitness/workout/menus";
import { Elapsed } from "@/components/fitness/workout/mini-bar";
import { formatShortDate } from "@/lib/dates";
import { unlockSound } from "@/lib/device";
import {
  DEFAULT_REST,
  formatVolume,
  isCardio,
  isTimed,
  type Exercise,
  type Session,
  type SetLog,
} from "@/lib/fitness";
import {
  draftProgress,
  dropWeight,
  entryStarted,
  lastTimeSets,
  linkedSets,
  pastBefore,
  planEntry,
  repeatEntry,
  restAfter,
  straightSets,
  weightUnknown,
  workoutMinutes,
  type Draft,
  type DraftAction,
  type DraftEntry,
} from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { ChevronDown, Ellipsis, ListPlus, Plus, X } from "lucide-react";

/** These leave the exercises alone, so an undo offered before them is still safe. */
const KEEPS_UNDO = new Set<DraftAction["t"]>(["focus", "rest", "restBy", "watch"]);

export function Logger({
  live,
  isNew,
  draft,
  act: dispatch,
  onClose,
  onSave,
  onDiscard,
}: {
  /** false: writing down or correcting a workout that already happened */
  live: boolean;
  isNew: boolean;
  draft: Draft;
  act: (a: DraftAction) => void;
  onClose: () => void;
  onSave: (session: Session, menus: MenuUpdate[]) => void;
  onDiscard: () => void;
}) {
  const { exerciseById, history, prefs, restSec, routines, stepOf } = useFitness();
  const [pad, setPad] = useState<Pad | null>(null);
  const [picker, setPicker] = useState<{ open: boolean; swap: number | null }>({ open: false, swap: null });
  const [sheet, setSheet] = useState<"menu" | "order" | "addMenu" | "finish" | "discard" | null>(null);
  const [round, setRound] = useState(0);
  const [undo, setUndo] = useState<{ text: string; draft: Draft } | null>(null);
  // Sheets keep what they were opened with, so nothing flickers while they slide away.
  const exerciseMenu = useSheet<{ e: number; entry: DraftEntry }>();
  const setMenu = useSheet<{ e: number; s: number; sets: SetLog[] }>();
  const detail = useSheet<string>();
  const scroller = useRef<HTMLDivElement>(null);

  const { at, entries } = draft;
  const entry = entries[at.e];
  const past = entry ? pastBefore(history, entry.exerciseId, draft) : [];
  const progress = draftProgress(draft);
  const menuIds = [...new Set(entries.flatMap((e) => (e.from ? [e.from] : [])))];
  const lastSet = entry?.sets ? lastTimeSets(entry.sets, past[0]?.entry.sets)[at.s] : undefined;

  function act(a: DraftAction) {
    if (undo && !KEEPS_UNDO.has(a.t)) setUndo(null);
    dispatch(a);
  }

  // Keep the current exercise, then the current set, in sight as things open, close and tick over.
  const here = entry?.k;
  useLayoutEffect(() => {
    const root = scroller.current;
    const card = root?.querySelector<HTMLElement>(`[data-entry="${here}"]`);
    if (!root || !card) return;
    card.scrollIntoView({ block: card.offsetHeight > root.clientHeight ? "start" : "nearest" });
  }, [here]);
  const resting = !!draft.rest;
  const padOpen = !!pad;
  useLayoutEffect(() => {
    scroller.current?.querySelector("[data-set=current]")?.scrollIntoView({ block: "nearest" });
  }, [here, at.s, resting, padOpen]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  function openCell(e: number, s: number, field: Field) {
    act({ t: "focus", e, s });
    setPad({ field, text: null, also: linkedSets(entries[e], s) });
  }

  function toggleSet(e: number, s: number) {
    const target = entries[e];
    const set = target?.sets?.[s];
    setPad(null);
    if (!set) {
      if (target?.cardio) act({ t: "cardioDone", e, done: !target.cardioDone, now: Date.now() });
      return;
    }
    if (set.done) {
      act({ t: "untick", e, s });
      return;
    }
    const first = pastBefore(history, target.exerciseId, draft).length === 0;
    if (weightUnknown(target, s, exerciseById.get(target.exerciseId), first)) {
      openCell(e, s, "weight");
      return;
    }
    unlockSound();
    const rest = live ? restAfter(set, prefs?.[target.exerciseId]?.rest ?? restSec ?? DEFAULT_REST) : 0;
    act({ t: "tick", e, s, now: Date.now(), rest });
  }

  function picked(list: Exercise[]) {
    if (picker.swap === null) {
      const from = entry?.from ?? entries.at(-1)?.from;
      act({ t: "add", entries: list.map((ex) => repeatEntry(ex, history.get(ex.id)?.[0], from)) });
      return;
    }
    const old = entries[picker.swap];
    const ex = list[0];
    if (!old) return;
    const before = exerciseById.get(old.exerciseId);
    const same = !isCardio(ex) && !isCardio(before) && isTimed(ex) === isTimed(before);
    const left = straightSets(old.sets).filter((x) => !entryStarted(old) || !x.done).length;
    act({
      t: "swap",
      e: picker.swap,
      entry: planEntry(
        isCardio(ex)
          ? { exerciseId: ex.id }
          : { exerciseId: ex.id, sets: left || 3, ...(same && old.target ? { reps: old.target } : {}) },
        ex,
        history.get(ex.id)?.[0],
      ),
    });
  }

  function remove(text: string, action: DraftAction) {
    setPad(null);
    dispatch(action);
    setUndo({ text, draft });
  }

  function openFinish() {
    setPad(null);
    if (live) act({ t: "meta", patch: { durationMin: workoutMinutes(draft, Date.now()) } });
    setRound((n) => n + 1);
    setSheet("finish");
  }

  const openPicker = (swap: number | null) => {
    setPad(null);
    setPicker({ open: true, swap });
  };
  const close = () => setSheet(null);
  const menuEntry = exerciseMenu.data?.entry;
  const menuEx = exerciseById.get(menuEntry?.exerciseId ?? "");
  const swapping = picker.swap === null ? undefined : entries[picker.swap];

  return (
    <>
      <header className="shrink-0 bg-card px-1.5 pt-[max(0.375rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-0.5 pb-1.5">
          <IconButton label={live ? "縮小，訓練繼續" : "關閉"} onClick={onClose}>
            {live ? <ChevronDown className="size-6!" /> : <X />}
          </IconButton>
          <div className="min-w-0 flex-1 pl-1">
            <p className="truncate font-medium leading-snug text-ink">{draft.title}</p>
            <p className="truncate text-xs tabular-nums text-muted-foreground">
              {live ? <Elapsed since={draft.startedAt} /> : formatShortDate(draft.date)}・{progress.done}/{progress.total} 組
              {progress.volume > 0 && `・${formatVolume(progress.volume)}`}
            </p>
          </div>
          <IconButton label="訓練選項" onClick={() => setSheet("menu")}>
            <Ellipsis />
          </IconButton>
          <button
            type="button"
            onClick={openFinish}
            className={`mr-1.5 h-10 shrink-0 rounded-full bg-chip px-4 text-sm font-medium text-chip-foreground outline-none active:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
          >
            {live ? "結束" : "儲存"}
          </button>
        </div>
        <div className="-mx-1.5 h-1 bg-wash" aria-hidden>
          <div
            className="h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
          />
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} className="h-full space-y-2 overflow-y-auto overscroll-contain px-3 pb-6 pt-3">
          {entries.length === 0 && (
            <Empty>
              還沒有動作
              <br />
              想到什麼就加什麼，重量會帶入上次做的
            </Empty>
          )}
          {entries.map((e, i) => {
            const menu = menuIds.length > 1 && e.from !== entries[i - 1]?.from ? routines.find((r) => r.id === e.from) : undefined;
            return (
              <Fragment key={e.k}>
                {menu && (
                  <p className="flex items-center gap-2 px-1 pt-2 text-sm text-muted-foreground first:pt-0">
                    <Tone color={menu.color} />
                    {menu.name}
                  </p>
                )}
                <EntryCard
                  entry={e}
                  index={i}
                  ex={exerciseById.get(e.exerciseId)}
                  current={i === at.e}
                  setAt={at.s}
                  field={i === at.e && pad ? pad.field : null}
                  past={i === at.e ? past : pastBefore(history, e.exerciseId, draft)}
                  note={prefs?.[e.exerciseId]?.note}
                  step={stepOf(e.exerciseId)}
                  act={(a) => {
                    if (a.t === "focus" || a.t === "addSet") setPad(null);
                    act(a);
                  }}
                  onCell={openCell}
                  onTick={toggleSet}
                  onSetMenu={(x, s) => {
                    setPad(null);
                    setMenu.show({ e: x, s, sets: entries[x].sets ?? [] });
                  }}
                  onMenu={(x) => {
                    setPad(null);
                    exerciseMenu.show({ e: x, entry: entries[x] });
                  }}
                  onDetail={(id) => {
                    setPad(null);
                    detail.show(id);
                  }}
                />
              </Fragment>
            );
          })}
          {entries.length > 0 && (
            <div className="flex gap-2">
              {[
                { icon: <Plus />, label: "加動作", go: () => openPicker(null) },
                { icon: <ListPlus />, label: "加菜單", go: () => setSheet("addMenu") },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={b.go}
                  className={`flex h-13 flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-[15px] text-primary outline-none active:bg-wash focus-visible:bg-wash [&_svg]:size-5 ${TAP}`}
                >
                  {b.icon}
                  {b.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {undo && (
          <div className="absolute inset-x-3 bottom-2 flex h-12 items-center gap-2 rounded-2xl bg-chip pl-4 pr-1.5 text-sm text-chip-foreground shadow-lg" role="status">
            <span className="min-w-0 flex-1 truncate">{undo.text}</span>
            <button
              type="button"
              onClick={() => {
                act({ t: "load", draft: { ...undo.draft, rest: draft.rest, watch: draft.watch } });
              }}
              className={`h-9 shrink-0 rounded-xl px-3 font-medium underline underline-offset-2 outline-none ${TAP}`}
            >
              復原
            </button>
          </div>
        )}
      </div>

      <Dock
        live={live}
        draft={draft}
        act={act}
        exerciseById={exerciseById}
        prefs={prefs}
        restSec={restSec}
        step={stepOf(entry?.exerciseId ?? "")}
        lastSet={lastSet}
        lastCardio={past[0]?.entry.cardio}
        unknown={weightUnknown(entry, at.s, exerciseById.get(entry?.exerciseId ?? ""), past.length === 0)}
        pad={pad}
        onPad={setPad}
        onAdd={() => openPicker(null)}
        onFinish={openFinish}
      />

      <ExercisePicker
        open={picker.open}
        onClose={() => setPicker((p) => ({ ...p, open: false }))}
        onPick={picked}
        title={swapping ? "換一個動作" : "加動作"}
        muscle={exerciseById.get(entry?.exerciseId ?? "")?.muscle}
        replacing={swapping && exerciseById.get(swapping.exerciseId)}
        single={!!swapping}
        inUse={new Set(entries.map((e) => e.exerciseId))}
      />
      <ExerciseMenu
        open={exerciseMenu.open}
        live={live}
        entry={menuEntry}
        index={exerciseMenu.data?.e ?? 0}
        ex={menuEx}
        act={act}
        onClose={exerciseMenu.hide}
        onSwap={() => openPicker(exerciseMenu.data?.e ?? null)}
        onOrder={entries.length > 1 ? () => setSheet("order") : undefined}
        onDetail={() => menuEntry && detail.show(menuEntry.exerciseId)}
        onRemove={() =>
          exerciseMenu.data && remove(`拿掉了「${menuEx?.name ?? "動作"}」`, { t: "remove", e: exerciseMenu.data.e })
        }
      />
      <SetMenu
        open={setMenu.open}
        sets={setMenu.data?.sets}
        at={setMenu.data?.s ?? 0}
        onClose={setMenu.hide}
        onType={(type) => {
          if (!setMenu.data) return;
          const { e, s, sets } = setMenu.data;
          const weight = type === "drop" ? dropWeight(sets, s, stepOf(entries[e]?.exerciseId ?? "")) : undefined;
          act({ t: "setType", e, s, type, weight });
        }}
        onRemove={() =>
          setMenu.data && remove("刪除了一組", { t: "removeSet", e: setMenu.data.e, s: setMenu.data.s })
        }
      />
      <WorkoutMenu
        open={sheet === "menu"}
        live={live}
        onClose={close}
        onOrder={entries.length > 1 ? () => setSheet("order") : undefined}
        onAddMenu={() => setSheet("addMenu")}
        onDiscard={() => setSheet("discard")}
      />
      <OrderSheet open={sheet === "order"} draft={draft} exerciseById={exerciseById} act={act} onClose={close} />
      <RoutineChooser
        open={sheet === "addMenu"}
        title="加一份菜單"
        description="接在現在的動作後面"
        exclude={new Set(menuIds)}
        onClose={close}
        onPick={(r) => {
          act({
            t: "add",
            entries: r.items.map((it) =>
              planEntry(it, exerciseById.get(it.exerciseId), history.get(it.exerciseId)?.[0], r),
            ),
          });
          act({ t: "meta", patch: { title: menuIds.length ? `${draft.title}＋${r.name}` : r.name } });
        }}
      />
      <ExerciseDetail open={detail.open} exerciseId={detail.data} onClose={detail.hide} />
      <FinishSheet
        key={round}
        open={sheet === "finish"}
        live={live}
        isNew={isNew}
        draft={draft}
        act={act}
        onClose={close}
        onSave={onSave}
        onDiscard={() => setSheet("discard")}
      />
      <Confirm
        open={sheet === "discard"}
        onClose={close}
        title="放棄這次訓練？"
        body={progress.done > 0 ? `已經完成的 ${progress.done} 組不會留下來。` : "不會留下紀錄。"}
        actions={[{ label: "放棄", danger: true, onClick: onDiscard }]}
        cancel="繼續訓練"
      />
    </>
  );
}
