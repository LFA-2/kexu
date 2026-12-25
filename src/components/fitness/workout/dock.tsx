"use client";

import type { ReactNode } from "react";
import { useNow } from "@/components/fitness/clock";
import { BigButton, NumberPad, Stepper, TAP, type PadTab } from "@/components/fitness/ui";
import {
  DEFAULT_REST,
  formatClock,
  formatKg,
  formatPace,
  hasDistance,
  isCardio,
  isTimed,
  type CardioLog,
  type Exercise,
  type ExercisePref,
  type SetLog,
} from "@/lib/fitness";
import { unlockSound } from "@/lib/device";
import { padValue, stepValue, typeKey, type PadText } from "@/lib/keypad";
import {
  linkedSets,
  nextOpen,
  platesText,
  restAfter,
  setLabels,
  type Draft,
  type DraftAction,
  type DraftEntry,
  type Rest,
} from "@/lib/workout";
import { Check, ChevronRight, Flag, PencilLine, Play, Plus, Square } from "lucide-react";

export type Field = "weight" | "reps" | "minutes" | "distance" | "calories" | "avgHr";
/** `also`: later sets that take the same weight while it is being typed */
export type Pad = { field: Field; text: PadText; also: number[] };

const LIMIT: Record<Field, number> = {
  weight: 999,
  reps: 3600,
  minutes: 1440,
  distance: 500,
  calories: 9999,
  avgHr: 250,
};

export const DEFAULT_BAR = 20;
const BOUNCE_MS = 350;

export type DockProps = {
  /** Past workouts are corrected without timers. */
  live: boolean;
  draft: Draft;
  act: (a: DraftAction) => void;
  exerciseById: Map<string, Exercise>;
  prefs: Record<string, ExercisePref> | undefined;
  restSec: number | undefined;
  /** One press of ± on the weight */
  step: number;
  /** What this very set was last time */
  lastSet: SetLog | undefined;
  lastCardio: CardioLog | undefined;
  /** No weight yet for this set: ask for it instead of saving 0 kg */
  unknown: boolean;
  pad: Pad | null;
  onPad: (pad: Pad | null) => void;
  onAdd: () => void;
  onFinish: () => void;
};

/** The thumb zone: always the current set, always in the same place. */
export function Dock(props: DockProps) {
  const { live, draft, act, exerciseById, prefs, restSec, onPad, onAdd, onFinish } = props;
  const entry = draft.entries[draft.at.e] as DraftEntry | undefined;
  const ex = entry && exerciseById.get(entry.exerciseId);
  const next = nextOpen(draft.entries, draft.at);

  const rest = (set: SetLog | undefined) =>
    live ? restAfter(set, prefs?.[entry?.exerciseId ?? ""]?.rest ?? restSec ?? DEFAULT_REST) : 0;

  function tick() {
    const now = Date.now();
    // The button already means the next set by the time a finger bounces.
    if (live && draft.lastAt && now - draft.lastAt < BOUNCE_MS) return;
    unlockSound();
    onPad(null);
    act({ t: "tick", e: draft.at.e, s: draft.at.s, now, rest: rest(entry?.sets?.[draft.at.s]) });
  }

  let body: ReactNode;
  if (!entry) {
    body = (
      <BigButton onClick={onAdd}>
        <Plus />
        加入第一個動作
      </BigButton>
    );
  } else if (!next && !props.pad) {
    body = (
      <div className="flex gap-2">
        {entry.sets && (
          <BigButton tone="plain" className="h-14 flex-1" onClick={() => act({ t: "addSet", e: draft.at.e })}>
            <Plus />
            再一組
          </BigButton>
        )}
        <BigButton className="h-14 flex-[1.6]" onClick={onFinish}>
          <Flag />
          {live ? "全部做完，結束" : "儲存"}
        </BigButton>
      </div>
    );
  } else if (isCardio(ex) || entry.cardio) {
    body = <CardioDock {...props} entry={entry} ex={ex} next={next} />;
  } else if (!entry.sets?.[draft.at.s]) {
    body = (
      <BigButton className="h-14" onClick={() => act({ t: "addSet", e: draft.at.e })}>
        <Plus />
        加一組
      </BigButton>
    );
  } else {
    body = <SetDock {...props} entry={entry} set={entry.sets[draft.at.s]} ex={ex} next={next} onTick={tick} />;
  }

  return (
    <div className="shrink-0 border-t border-border/60 bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-6px_20px_rgb(0_0_0/0.06)]">
      {live && draft.rest && <RestBar rest={draft.rest} act={act} />}
      {body}
    </div>
  );
}

/* ---------- Rest ---------- */

function RestBar({ rest, act }: { rest: Rest; act: (a: DraftAction) => void }) {
  const now = useNow();
  const left = (rest.endsAt - now) / 1000;
  const over = left <= 0;
  const small = `h-10 shrink-0 rounded-xl px-2.5 text-sm font-medium outline-none active:bg-border focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`;
  return (
    <div
      className={`mb-2.5 flex items-center gap-2 rounded-2xl p-1.5 pl-3 ${over ? "bg-accent" : "bg-wash"}`}
      data-rest={over ? "over" : "running"}
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-1.5">
          <span className={`text-2xl font-medium leading-none tabular-nums ${over ? "text-primary" : "text-ink"}`}>
            {over ? `+${formatClock(-left)}` : formatClock(Math.ceil(left))}
          </span>
          <span className="truncate text-xs text-muted-foreground">{over ? "休息夠了" : "休息"}</span>
        </p>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-border">
          <span
            className="block h-full rounded-full bg-primary"
            style={{ width: `${over ? 100 : Math.max(0, Math.min(100, (left / rest.total) * 100))}%` }}
          />
        </span>
      </div>
      <button type="button" className={`${small} bg-card text-ink`} onClick={() => act({ t: "restBy", sec: -15, now: Date.now() })} disabled={over}>
        −15
      </button>
      <button type="button" className={`${small} bg-card text-ink`} onClick={() => act({ t: "restBy", sec: 15, now: Date.now() })}>
        ＋15
      </button>
      <button type="button" className={`${small} text-primary`} onClick={() => act({ t: "rest", rest: null })}>
        {over ? "關閉" : "跳過"}
      </button>
    </div>
  );
}

/* ---------- Sets ---------- */

function SetDock({
  live,
  draft,
  act,
  exerciseById,
  prefs,
  step: weightStep,
  lastSet,
  unknown,
  pad,
  onPad,
  entry,
  set,
  ex,
  next,
  onTick,
}: DockProps & {
  entry: DraftEntry;
  set: SetLog;
  ex: Exercise | undefined;
  next: { e: number; s: number } | null;
  onTick: () => void;
}) {
  const { e, s } = draft.at;
  const pref = prefs?.[entry.exerciseId];
  const timed = isTimed(ex);
  const barbell = ex?.equipment === "槓鈴";
  const bar = pref?.bar ?? DEFAULT_BAR;
  const by = { weight: weightStep, reps: timed ? 5 : 1 };
  const label = setLabels(entry.sets ?? [])[s];
  const setName = /^\d+$/.test(label) ? `第 ${label} 組` : { 熱: "熱身組", 遞: "遞減組", 竭: "力竭組" }[label];
  const plates = barbell ? platesText(set.weight, bar) : "";
  const running = live && draft.watch?.k === entry.k ? draft.watch : null;

  const change = (field: "weight" | "reps", value: number, also: number[]) =>
    act({ t: "value", e, s, patch: { [field]: Math.min(LIMIT[field], value) }, also });
  const step = (field: "weight" | "reps", dir: 1 | -1, also = linkedSets(entry, s)) =>
    change(field, stepValue(set[field], dir * by[field], field === "weight" && barbell ? bar : 0), also);
  const open = (field: "weight" | "reps") => onPad({ field, text: null, also: linkedSets(entry, s) });

  if (pad && (pad.field === "weight" || pad.field === "reps")) {
    const field = pad.field;
    const last = lastSet && (field === "weight" ? (lastSet.weight ? formatKg(lastSet.weight) : "") : String(lastSet.reps));
    const tabs: PadTab[] = [
      { key: "weight", label: ex?.bodyweight ? "加重" : "重量", unit: "kg", text: unknown ? "" : formatKg(set.weight) },
      { key: "reps", label: timed ? "時間" : "次數", unit: timed ? "秒" : "下", text: String(set.reps) },
    ];
    return (
      <NumberPad
        tabs={tabs.map((t) => (t.key === field && pad.text !== null ? { ...t, text: pad.text } : t))}
        active={field}
        onTab={(k) => onPad({ ...pad, field: k as Field, text: null })}
        decimals={field === "weight"}
        onKey={(key) => {
          const text = typeKey(pad.text, key, { decimals: field === "weight", max: LIMIT[field] });
          onPad({ ...pad, text });
          change(field, padValue(text), pad.also);
        }}
        step={by[field]}
        onStep={(dir) => {
          onPad({ ...pad, text: null });
          step(field, dir, pad.also);
        }}
        last={last || undefined}
        onLast={
          last
            ? () => {
                onPad({ ...pad, text: null });
                change(field, lastSet![field], pad.also);
              }
            : undefined
        }
        hint={[setName, field === "weight" && plates, field === "weight" && pad.also.length > 0 && `後面 ${pad.also.length} 組一起改`]
          .filter(Boolean)
          .join("・")}
        next={
          field === "weight"
            ? { label: "下一格", onPress: () => onPad({ ...pad, field: "reps", text: null }) }
            : set.done
              ? { label: "好了", done: true, onPress: () => onPad(null) }
              : { label: "完成", done: true, disabled: set.reps <= 0, onPress: onTick }
        }
        onClose={() => onPad(null)}
      />
    );
  }

  const upNext = next && draft.entries[next.e];
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-3 px-1 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          <span className="font-medium text-ink">{ex?.name ?? "動作"}</span>・{setName}
          {set.done && "（已完成）"}
        </span>
        <span className="shrink-0 tabular-nums">{plates}</span>
      </p>
      {running ? (
        <HoldTimer startedAt={running.startedAt} target={set.reps} />
      ) : (
        <div className="flex gap-2">
          <Stepper
            label={ex?.bodyweight ? "加重" : "重量"}
            value={unknown ? "–" : set.weight === 0 && ex?.bodyweight ? "自重" : formatKg(set.weight)}
            unit={set.weight === 0 && ex?.bodyweight ? "" : "kg"}
            onMinus={() => step("weight", -1)}
            onPlus={() => step("weight", 1)}
            onOpen={() => open("weight")}
          />
          <Stepper
            label={timed ? "秒數" : "次數"}
            value={String(set.reps)}
            unit={timed ? "秒" : "下"}
            onMinus={() => step("reps", -1)}
            onPlus={() => step("reps", 1)}
            onOpen={() => open("reps")}
          />
        </div>
      )}
      {set.done ? (
        next && (
          <BigButton className="h-14" onClick={() => act({ t: "focus", e: next.e, s: next.s })}>
            繼續{next.e === e ? "下一組" : `「${exerciseById.get(upNext?.exerciseId ?? "")?.name ?? "下一個動作"}」`}
            <ChevronRight />
          </BigButton>
        )
      ) : running ? (
        <BigButton
          className="h-14"
          onClick={() => {
            const seconds = Math.max(1, Math.round((Date.now() - running.startedAt) / 1000));
            act({ t: "value", e, s, patch: { reps: Math.min(LIMIT.reps, seconds) } });
            onTick();
          }}
        >
          <Square className="fill-current" />
          停止並完成
        </BigButton>
      ) : (
        <div className="flex gap-2">
          {timed && live && (
            <BigButton
              tone="plain"
              className="h-14 flex-1"
              onClick={() => {
                unlockSound();
                act({ t: "rest", rest: null });
                act({ t: "watch", watch: { k: entry.k, startedAt: Date.now() } });
              }}
            >
              <Play className="fill-current" />
              計時
            </BigButton>
          )}
          {unknown ? (
            <BigButton className="h-14 flex-[1.6] text-lg" onClick={() => open("weight")}>
              <PencilLine />
              輸入重量
            </BigButton>
          ) : (
            <BigButton className="h-14 flex-[1.6] text-lg" disabled={set.reps <= 0} onClick={onTick}>
              <Check className="size-6! stroke-[2.5]" />
              完成{setName}
            </BigButton>
          )}
        </div>
      )}
    </div>
  );
}

function HoldTimer({ startedAt, target }: { startedAt: number; target: number }) {
  const now = useNow();
  const sec = Math.max(0, (now - startedAt) / 1000);
  return (
    <div className={`flex h-14 items-center justify-center gap-2 rounded-2xl ${sec >= target ? "bg-accent" : "bg-wash"}`}>
      <span className="text-3xl font-medium leading-none tabular-nums text-ink">{formatClock(sec)}</span>
      <span className="text-sm text-muted-foreground">
        {sec >= target ? "達標，能撐就繼續" : `目標 ${target} 秒`}
      </span>
    </div>
  );
}

/* ---------- Cardio ---------- */

const CARDIO_FIELDS: { key: "minutes" | "distance" | "calories" | "avgHr"; label: string; unit: string; by: number }[] = [
  { key: "minutes", label: "時間", unit: "分", by: 1 },
  { key: "distance", label: "距離", unit: "km", by: 0.1 },
  { key: "calories", label: "熱量", unit: "大卡", by: 10 },
  { key: "avgHr", label: "心率", unit: "", by: 1 },
];

function CardioDock({
  live,
  draft,
  act,
  exerciseById,
  lastCardio,
  pad,
  onPad,
  entry,
  ex,
  next,
}: DockProps & { entry: DraftEntry; ex: Exercise | undefined; next: { e: number; s: number } | null }) {
  const { e } = draft.at;
  const cardio = entry.cardio ?? { minutes: 0 };
  const fields = CARDIO_FIELDS.filter((f) => f.key !== "distance" || hasDistance(ex));
  const running = live && draft.watch?.k === entry.k ? draft.watch : null;
  const change = (key: (typeof CARDIO_FIELDS)[number]["key"], v: number) =>
    act({ t: "cardio", e, patch: { [key]: Math.min(LIMIT[key], v) } });
  const done = () => {
    unlockSound();
    onPad(null);
    act({ t: "cardioDone", e, done: true, now: Date.now() });
  };

  const field = pad && fields.find((f) => f.key === pad.field);
  if (pad && field) {
    const i = fields.indexOf(field);
    const last = lastCardio?.[field.key];
    const decimals = field.key === "minutes" || field.key === "distance";
    const go = (key: Field) => onPad({ field: key, text: null, also: [] });
    return (
      <NumberPad
        tabs={fields.map((f) => ({
          key: f.key,
          label: f.label,
          unit: f.key === "calories" ? "" : f.unit,
          text: f.key === field.key && pad.text !== null ? pad.text : cardio[f.key] ? formatKg(cardio[f.key]!) : "",
        }))}
        active={field.key}
        onTab={(k) => go(k as Field)}
        decimals={decimals}
        onKey={(key) => {
          const text = typeKey(pad.text, key, { decimals, max: LIMIT[field.key] });
          onPad({ ...pad, text });
          change(field.key, padValue(text));
        }}
        step={field.by}
        onStep={(dir) => {
          onPad({ ...pad, text: null });
          change(field.key, stepValue(cardio[field.key] ?? 0, dir * field.by));
        }}
        last={last ? formatKg(last) : undefined}
        onLast={
          last
            ? () => {
                onPad({ ...pad, text: null });
                change(field.key, last);
              }
            : undefined
        }
        hint={cardio.distance ? `配速 ${formatPace(cardio.minutes, cardio.distance)}` : "熱量和心率可以不填"}
        next={
          i < Math.min(fields.length, 2) - 1
            ? { label: "下一格", onPress: () => go(fields[i + 1].key) }
            : { label: "好了", done: true, onPress: () => onPad(null) }
        }
        onClose={() => onPad(null)}
      />
    );
  }

  const open = (key: Field) => onPad({ field: key, text: null, also: [] });
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-3 px-1 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          <span className="font-medium text-ink">{ex?.name ?? "有氧"}</span>
          {entry.cardioDone && "（已完成）"}
        </span>
        <span className="shrink-0 tabular-nums">
          {cardio.distance ? formatPace(cardio.minutes, cardio.distance) : ""}
        </span>
      </p>
      {running ? (
        <CardioTimer startedAt={running.startedAt} target={cardio.minutes} />
      ) : (
        <div className="flex gap-2">
          <Stepper
            label="時間"
            value={formatKg(cardio.minutes)}
            unit="分"
            onMinus={() => change("minutes", stepValue(cardio.minutes, -1))}
            onPlus={() => change("minutes", stepValue(cardio.minutes, 1))}
            onOpen={() => open("minutes")}
          />
          {hasDistance(ex) && (
            <Stepper
              label="距離"
              value={formatKg(cardio.distance ?? 0)}
              unit="km"
              onMinus={() => change("distance", stepValue(cardio.distance ?? 0, -0.1))}
              onPlus={() => change("distance", stepValue(cardio.distance ?? 0, 0.1))}
              onOpen={() => open("distance")}
            />
          )}
        </div>
      )}
      {running ? (
        <BigButton
          className="h-14"
          onClick={() => {
            const minutes = Math.max(0.1, Math.round((Date.now() - running.startedAt) / 6000) / 10);
            change("minutes", minutes);
            act({ t: "watch", watch: null });
            if (hasDistance(ex)) open("distance");
          }}
        >
          <Square className="fill-current" />
          停止，記下時間
        </BigButton>
      ) : entry.cardioDone ? (
        next && (
          <BigButton className="h-14" onClick={() => act({ t: "focus", e: next.e, s: next.s })}>
            繼續「{exerciseById.get(draft.entries[next.e]?.exerciseId)?.name ?? "下一個動作"}」
            <ChevronRight />
          </BigButton>
        )
      ) : (
        <div className="flex gap-2">
          {live && (
            <BigButton
              tone="plain"
              className="h-14 flex-1"
              onClick={() => {
                unlockSound();
                act({ t: "rest", rest: null });
                act({ t: "watch", watch: { k: entry.k, startedAt: Date.now() } });
              }}
            >
              <Play className="fill-current" />
              計時
            </BigButton>
          )}
          <BigButton className="h-14 flex-[1.6] text-lg" disabled={cardio.minutes <= 0} onClick={done}>
            <Check className="size-6! stroke-[2.5]" />
            完成
          </BigButton>
        </div>
      )}
    </div>
  );
}

function CardioTimer({ startedAt, target }: { startedAt: number; target: number }) {
  const now = useNow();
  return (
    <div className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-wash">
      <span className="text-3xl font-medium leading-none tabular-nums text-ink">{formatClock((now - startedAt) / 1000)}</span>
      {target > 0 && <span className="text-sm text-muted-foreground">目標 {formatKg(target)} 分</span>}
    </div>
  );
}
