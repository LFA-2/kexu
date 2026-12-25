"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DragHandle, SortableList } from "@/components/fitness/sortable";
import { Chip, Empty, Sheet, SheetRow, Toggle, Tone, TAP } from "@/components/fitness/ui";
import { useDevicePrefs } from "@/components/fitness/clock";
import { DEFAULT_BAR } from "@/components/fitness/workout/dock";
import { setDevicePrefs, unlockSound } from "@/lib/device";
import {
  DEFAULT_REST,
  exerciseTag,
  formatKg,
  routineMinutes,
  routineMuscles,
  type Exercise,
  type ExercisePref,
  type Routine,
  type SetLog,
  type SetType,
} from "@/lib/fitness";
import { entryDone, setLabels, warmupSets, type Draft, type DraftAction, type DraftEntry } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { ArrowDownUp, Check, Flame, History, ListPlus, Replace, Trash2 } from "lucide-react";

export const restText = (sec: number) => (sec < 120 ? `${sec} 秒` : `${Math.round((sec / 60) * 10) / 10} 分`);

function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-sm text-muted-foreground">{label}</p>
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none]">{children}</div>
    </div>
  );
}

/* ---------- One exercise ---------- */

export function ExerciseMenu({
  open,
  live,
  entry,
  index,
  ex,
  act,
  onClose,
  onSwap,
  onOrder,
  onDetail,
  onRemove,
}: {
  open: boolean;
  live: boolean;
  entry: DraftEntry | undefined;
  index: number;
  ex: Exercise | undefined;
  act: (a: DraftAction) => void;
  onClose: () => void;
  onSwap: () => void;
  /** Left out when there is nothing to put in order */
  onOrder?: () => void;
  onDetail: () => void;
  onRemove: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ex?.name ?? "動作"}
      description={exerciseTag(ex)}
    >
      {entry && (
        <ExerciseMenuBody
          key={entry.k}
          {...{ live, entry, index, ex, act, onClose, onSwap, onOrder, onDetail, onRemove }}
        />
      )}
    </Sheet>
  );
}

function ExerciseMenuBody({
  live,
  entry,
  index,
  ex,
  act,
  onClose,
  onSwap,
  onOrder,
  onDetail,
  onRemove,
}: {
  live: boolean;
  entry: DraftEntry;
  index: number;
  ex: Exercise | undefined;
  act: (a: DraftAction) => void;
  onClose: () => void;
  onSwap: () => void;
  /** Left out when there is nothing to put in order */
  onOrder?: () => void;
  onDetail: () => void;
  onRemove: () => void;
}) {
  const { prefs, restSec, setPref, stepOf } = useFitness();
  const step = stepOf(entry.exerciseId);
  const pref: ExercisePref = prefs?.[entry.exerciseId] ?? {};
  const [note, setNote] = useState(pref.note ?? "");
  const base = restSec ?? DEFAULT_REST;
  const set = (patch: ExercisePref) => setPref(entry.exerciseId, patch);
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  // Swiping the sheet away does not take the focus out of the box, so save when it closes too.
  const keepNote = useRef(() => {});
  useEffect(() => {
    keepNote.current = () => {
      if (note.trim() !== (pref.note ?? "")) set({ note: note.trim() });
    };
  });
  useEffect(() => () => keepNote.current(), []);

  const working = entry.sets?.find((x) => x.type !== "warmup" && !x.done);
  const warmups =
    live && working && !entry.sets?.some((x) => x.type === "warmup")
      ? warmupSets(ex, working.weight, step, pref.bar ?? DEFAULT_BAR)
      : [];

  return (
    <div className="space-y-5">
      <div className="-mx-2">
        <SheetRow icon={<Replace />} label="換一個動作" hint="只換這次，菜單不會變" onClick={then(onSwap)} />
        {warmups.length > 0 && (
          <SheetRow
            icon={<Flame />}
            label="加熱身組"
            hint={warmups.map((x) => `${formatKg(x.weight)}×${x.reps}`).join("、")}
            onClick={then(() => act({ t: "warmups", e: index, sets: warmups }))}
          />
        )}
        <SheetRow icon={<History />} label="看過去的紀錄" onClick={then(onDetail)} />
        {onOrder && <SheetRow icon={<ArrowDownUp />} label="調整動作順序" onClick={then(onOrder)} />}
        <SheetRow icon={<Trash2 />} label="這次不做" hint="從這次訓練拿掉" danger onClick={then(onRemove)} />
      </div>

      <div className="space-y-4 border-t border-border/60 pt-4">
        <p className="font-display text-base text-ink">這個動作的設定</p>
        {entry.sets && (
          <>
            <ChipRow label="組間休息">
              <Chip active={!pref.rest} onClick={() => set({ rest: undefined })}>
                預設 {restText(base)}
              </Chip>
              {[30, 60, 90, 120, 150, 180, 240, 300]
                .filter((s) => s !== base)
                .map((s) => (
                  <Chip key={s} active={pref.rest === s} onClick={() => set({ rest: s })}>
                    {restText(s)}
                  </Chip>
                ))}
            </ChipRow>
            <ChipRow label="重量一次加減">
              {[0.5, 1, 1.25, 2, 2.5, 4, 5, 10].map((v) => (
                <Chip key={v} active={step === v} onClick={() => set({ step: v })}>
                  {v} kg
                </Chip>
              ))}
            </ChipRow>
          </>
        )}
        {ex?.equipment === "槓鈴" && (
          <ChipRow label="槓的重量（用來算每邊要掛多少）">
            {[20, 15, 10, 25].map((v) => (
              <Chip key={v} active={(pref.bar ?? DEFAULT_BAR) === v} onClick={() => set({ bar: v })}>
                {v} kg
              </Chip>
            ))}
          </ChipRow>
        )}
        <label className="block">
          <span className="text-sm text-muted-foreground">固定提醒（每次做都會看到）</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => keepNote.current()}
            rows={2}
            maxLength={120}
            placeholder="例如：椅背第 3 格"
            className="mt-1.5 w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-base text-ink outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </label>
      </div>
    </div>
  );
}

/* ---------- One set ---------- */

const KINDS: { type: SetType | undefined; label: string; hint: string }[] = [
  { type: undefined, label: "一般", hint: "算進組數和訓練量" },
  { type: "warmup", label: "熱身", hint: "會留下來，但不算組數、訓練量和紀錄" },
  { type: "drop", label: "遞減", hint: "減重量接著做，中間不倒數休息" },
  { type: "failure", label: "力竭", hint: "做到做不動為止" },
];

export function SetMenu({
  open,
  sets,
  at,
  onClose,
  onType,
  onRemove,
}: {
  open: boolean;
  sets: SetLog[] | undefined;
  at: number;
  onClose: () => void;
  onType: (type: SetType | undefined) => void;
  onRemove: () => void;
}) {
  const set = sets?.[at];
  const label = sets ? setLabels(sets)[at] : "";
  return (
    <Sheet open={open} onClose={onClose} title={/^\d+$/.test(label ?? "") ? `第 ${label} 組` : `第 ${at + 1} 列`}>
      {set && (
        <div className="-mx-2">
          {KINDS.map((k) => (
            <button
              key={k.label}
              type="button"
              aria-pressed={set.type === k.type}
              onClick={() => {
                onType(k.type);
                onClose();
              }}
              className={`flex min-h-13 w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-ink">{k.label}</span>
                <span className="block text-xs text-muted-foreground">{k.hint}</span>
              </span>
              {set.type === k.type && <Check className="size-5 text-primary" />}
            </button>
          ))}
          <div className="mt-1 border-t border-border/60 pt-1">
            <SheetRow
              icon={<Trash2 />}
              label="刪除這組"
              danger
              onClick={() => {
                onClose();
                onRemove();
              }}
            />
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ---------- Whole workout ---------- */

export function WorkoutMenu({
  open,
  live,
  onClose,
  onOrder,
  onAddMenu,
  onDiscard,
}: {
  open: boolean;
  live: boolean;
  onClose: () => void;
  /** Left out when there is nothing to put in order */
  onOrder?: () => void;
  onAddMenu: () => void;
  onDiscard: () => void;
}) {
  const { restSec, setRestSec } = useFitness();
  const device = useDevicePrefs();
  const base = restSec ?? DEFAULT_REST;
  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return (
    <Sheet open={open} onClose={onClose} title="這次訓練">
      <div className="space-y-5">
        <div className="-mx-2">
          {onOrder && <SheetRow icon={<ArrowDownUp />} label="調整動作順序" onClick={then(onOrder)} />}
          <SheetRow icon={<ListPlus />} label="再加一份菜單" onClick={then(onAddMenu)} />
          {live && (
            <SheetRow icon={<Trash2 />} label="放棄這次訓練" hint="不會留下紀錄" danger onClick={then(onDiscard)} />
          )}
        </div>
        {live && (
          <div className="space-y-4 border-t border-border/60 pt-4">
            <ChipRow label="預設組間休息">
              {[30, 60, 90, 120, 150, 180].map((s) => (
                <Chip key={s} active={base === s} onClick={() => setRestSec(s)}>
                  {restText(s)}
                </Chip>
              ))}
            </ChipRow>
            <div className="divide-y divide-border/60 rounded-2xl bg-wash px-3.5">
              <Toggle
                checked={device.sound}
                onChange={(sound) => {
                  setDevicePrefs({ sound });
                  if (sound) unlockSound();
                }}
                label="休息結束發出聲音"
                hint="手機靜音、鎖定，或切到別的 App 時不會響"
              />
              <Toggle
                checked={device.awake}
                onChange={(awake) => setDevicePrefs({ awake })}
                label="訓練時螢幕保持亮著"
              />
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function OrderSheet({
  open,
  draft,
  exerciseById,
  act,
  onClose,
}: {
  open: boolean;
  draft: Draft;
  exerciseById: Map<string, Exercise>;
  act: (a: DraftAction) => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="調整順序" description="按住左邊的把手拖曳">
      <SortableList items={draft.entries} keyOf={(e) => e.k} onMove={(from, to) => act({ t: "move", from, to })}>
        {(e, i, dragging) => (
          <div
            className={`flex h-13 items-center rounded-xl border bg-card pl-1 pr-3 ${dragging ? "border-primary shadow-xl" : "border-border/70"}`}
          >
            <DragHandle label={exerciseById.get(e.exerciseId)?.name ?? "動作"} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-ink">
              {i + 1}. {exerciseById.get(e.exerciseId)?.name ?? "已刪除的動作"}
            </span>
            {entryDone(e) && <Check className="size-4 shrink-0 text-primary" />}
          </div>
        )}
      </SortableList>
    </Sheet>
  );
}

/** Menus to choose from: tap one and it is used right away. */
export function RoutineChooser({
  open,
  title,
  description,
  exclude,
  footer,
  onClose,
  onPick,
}: {
  open: boolean;
  title: string;
  description?: string;
  exclude?: Set<string>;
  footer?: ReactNode;
  onClose: () => void;
  onPick: (routine: Routine) => void;
}) {
  const { routines, allExercises, exerciseById } = useFitness();
  const list = routines.filter((r) => !exclude?.has(r.id));
  return (
    <Sheet open={open} onClose={onClose} title={title} description={description} footer={footer}>
      {list.length === 0 ? (
        <Empty>沒有其他菜單了</Empty>
      ) : (
        <ul className="-mx-2">
          {list.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPick(r);
                }}
                className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
              >
                <Tone color={r.color} className="h-9 w-1.5 rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-ink">{r.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {r.items.length} 個動作・約 {routineMinutes(r, allExercises)} 分・
                    {routineMuscles(r, exerciseById)
                      .slice(0, 3)
                      .map(([m]) => m)
                      .join("、")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
