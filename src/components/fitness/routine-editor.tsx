"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExerciseDetail } from "@/components/fitness/exercise-detail";
import { ago, ExercisePicker, topSet } from "@/components/fitness/exercise-picker";
import { DragHandle, moveItem, SortableList } from "@/components/fitness/sortable";
import {
  BigButton,
  Confirm,
  FullScreen,
  IconButton,
  NumberPad,
  ScreenBar,
  Sheet,
  SheetRow,
  TAP,
  Tone,
  useSheet,
} from "@/components/fitness/ui";
import { WEEKDAYS } from "@/lib/dates";
import { defaultItem } from "@/lib/exercise-library";
import {
  exerciseTag,
  formatKg,
  hasDistance,
  isCardio,
  isTimed,
  MUSCLE_COLORS,
  ROUTINE_COLORS,
  routineDays,
  routineMinutes,
  routineMuscles,
  type Exercise,
  type Routine,
  type RoutineItem,
} from "@/lib/fitness";
import { padValue, stepValue, typeKey, type PadText } from "@/lib/keypad";
import { routineName } from "@/lib/routine-builder";
import { uid } from "@/lib/utils";
import { straightSets, type PastEntry } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { ChevronDown, Copy, Ellipsis, History, Plus, Replace, Trash2 } from "lucide-react";

type Item = RoutineItem & { k: string };
type Field = "sets" | "reps" | "weight" | "minutes" | "distance";
type Pad = { k: string; field: Field; text: PadText };

/** What the editor opens with: a saved menu, or the start of a new one. */
export type EditorSeed = { routine?: Routine; name?: string; items?: RoutineItem[]; days?: number[] };

const fieldsOf = (ex: Exercise | undefined): Field[] =>
  isCardio(ex) ? (hasDistance(ex) ? ["minutes", "distance"] : ["minutes"]) : ["sets", "reps", "weight"];

export function RoutineEditor({
  open,
  seed,
  onClose,
}: {
  open: boolean;
  seed: EditorSeed | null;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const tryClose = () => (dirty ? setLeaving(true) : onClose());
  return (
    <FullScreen open={open} onClose={tryClose} label="編輯菜單">
      {seed && <EditorBody seed={seed} onDirty={setDirty} onCancel={tryClose} onDone={onClose} />}
      <Confirm
        open={leaving}
        onClose={() => setLeaving(false)}
        title="還沒儲存"
        body="離開的話，這次的修改不會留下來。"
        actions={[{ label: "不儲存，離開", danger: true, onClick: onClose }]}
        cancel="繼續編輯"
      />
    </FullScreen>
  );
}

function EditorBody({
  seed,
  onDirty,
  onCancel,
  onDone,
}: {
  seed: EditorSeed;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const { allExercises, exerciseById, history, weekPlan, stepOf, saveRoutine, removeRoutine } = useFitness();
  const old = seed.routine;
  const [first] = useState(() => ({
    name: old?.name ?? seed.name ?? "",
    note: old?.note ?? "",
    color: old?.color ?? "",
    days: old ? routineDays(weekPlan, old.id) : (seed.days ?? []),
    items: (old?.items ?? seed.items ?? []).map((it): Item => ({ ...it, k: uid("i") })),
  }));
  const [name, setName] = useState(first.name);
  const [note, setNote] = useState(first.note);
  const [color, setColor] = useState(first.color);
  const [days, setDays] = useState(first.days);
  const [items, setItems] = useState(first.items);
  const [pad, setPad] = useState<Pad | null>(null);
  const [picking, setPicking] = useState<{ replace?: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [more, setMore] = useState(false);
  const menu = useSheet<string>();
  const detail = useSheet<string>();
  const scroller = useRef<HTMLDivElement>(null);

  const dirty =
    (!old && items.length > 0) ||
    name !== first.name ||
    note !== first.note ||
    color !== first.color ||
    days.join() !== first.days.join() ||
    items !== first.items;
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const muscles = useMemo(() => routineMuscles({ items }, exerciseById), [items, exerciseById]);
  const autoName = routineName(muscles.slice(0, 3).map(([m]) => m)) || "新菜單";
  const autoColor = muscles[0] ? MUSCLE_COLORS[muscles[0][0]] : ROUTINE_COLORS[0];
  const shownColor = color || autoColor;
  const sets = items.reduce((a, it) => a + (isCardio(exerciseById.get(it.exerciseId)) ? 0 : (it.sets ?? 3)), 0);
  const colors = [...new Set([...ROUTINE_COLORS, ...Object.values(MUSCLE_COLORS)])];

  const patch = (k: string, p: Partial<RoutineItem>) =>
    setItems((xs) => xs.map((x) => (x.k === k ? { ...x, ...p } : x)));

  function openPicker(replace?: string) {
    setPad(null);
    setPicking({ replace });
    setPickerOpen(true);
  }

  function picked(list: Exercise[]) {
    const target = picking?.replace;
    if (target) {
      const ex = list[0];
      setItems((xs) =>
        xs.map((x) => {
          if (x.k !== target) return x;
          const base = defaultItem(ex, history.get(ex.id)?.[0]?.entry);
          // Same number of sets and reps as before when both are counted the same way.
          const before = exerciseById.get(x.exerciseId);
          const keep = !isCardio(ex) && !isCardio(before) && isTimed(ex) === isTimed(before);
          return { ...base, ...(keep ? { sets: x.sets, reps: x.reps } : {}), k: x.k };
        }),
      );
      return;
    }
    const added = list.map((ex): Item => ({ ...defaultItem(ex, history.get(ex.id)?.[0]?.entry), k: uid("i") }));
    setItems((xs) => [...xs, ...added]);
    requestAnimationFrame(() =>
      scroller.current?.querySelector(`[data-item="${added[0]?.k}"]`)?.scrollIntoView({ block: "center" }),
    );
  }

  function openPad(k: string, field: Field) {
    setPad({ k, field, text: null });
    requestAnimationFrame(() =>
      scroller.current?.querySelector(`[data-item="${k}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }

  function setField(k: string, field: Field, value: number | undefined) {
    if (field === "weight") patch(k, { weight: value || undefined, weightAt: new Date().toISOString() });
    else if (field === "distance") patch(k, { distance: value || undefined });
    else patch(k, { [field]: value });
  }

  function save() {
    const cleaned = items.map((row): RoutineItem => {
      const it: RoutineItem & { k?: string } = { ...row };
      delete it.k;
      const ex = exerciseById.get(it.exerciseId);
      return isCardio(ex)
        ? { ...it, minutes: it.minutes || 30 }
        : { ...it, sets: it.sets || 1, reps: it.reps || (isTimed(ex) ? 30 : 10) };
    });
    const main = muscles[0];
    saveRoutine(
      {
        ...(old ? { id: old.id } : {}),
        name: name.trim().slice(0, 40) || autoName,
        color: shownColor,
        muscle: main && (muscles.length === 1 || main[1] >= 0.6 * muscles.reduce((a, [, n]) => a + n, 0)) ? main[0] : undefined,
        note: note.trim(),
        items: cleaned,
      },
      days,
    );
    onDone();
  }

  const padItem = pad ? items.find((x) => x.k === pad.k) : undefined;
  const padEx = padItem ? exerciseById.get(padItem.exerciseId) : undefined;
  const menuItem = items.find((x) => x.k === menu.data);
  const menuEx = menuItem ? exerciseById.get(menuItem.exerciseId) : undefined;
  const replacing = picking?.replace
    ? exerciseById.get(items.find((x) => x.k === picking.replace)?.exerciseId ?? "")
    : undefined;

  return (
    <>
      <ScreenBar title={old ? "編輯菜單" : "新菜單"} onClose={onCancel} />
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-4">
        <div className="flex items-center gap-2.5">
          <Tone color={shownColor} className="h-9 w-1.5 rounded-full" />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={() => setPad(null)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
            placeholder={autoName}
            aria-label="菜單名稱"
            maxLength={40}
            autoComplete="off"
            enterKeyHint="done"
            className="font-display h-12 min-w-0 flex-1 rounded-xl bg-transparent text-2xl text-ink outline-none placeholder:text-muted-foreground/60"
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-1">
          <span className="mr-1 shrink-0 text-sm text-muted-foreground">每週</span>
          {WEEKDAYS.map((label, i) => {
            const on = days.includes(i + 1);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                aria-label={`星期${label}`}
                onClick={() => setDays((xs) => (on ? xs.filter((d) => d !== i + 1) : [...xs, i + 1].sort()))}
                className={`flex size-10 items-center justify-center rounded-full text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP} ${
                  on ? "bg-chip font-medium text-chip-foreground" : "bg-card text-muted-foreground"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="mb-3 mt-5 flex items-baseline justify-between gap-3">
          <h3 className="font-display text-lg text-ink">動作</h3>
          {items.length > 0 && (
            <p className="truncate text-xs tabular-nums text-muted-foreground">
              {items.length} 個・{sets > 0 && `${sets} 組・`}約 {routineMinutes({ items }, allExercises)} 分・
              {muscles.slice(0, 3).map(([m, n]) => (m === "有氧" ? m : `${m} ${n}`)).join("・")}
            </p>
          )}
        </div>

        <SortableList items={items} keyOf={(it) => it.k} onMove={(a, b) => setItems((xs) => moveItem(xs, a, b))}>
          {(it, i, dragging) => {
            const ex = exerciseById.get(it.exerciseId);
            const past = history.get(it.exerciseId)?.[0];
            return (
              <div
                data-item={it.k}
                className={`flex scroll-my-4 rounded-2xl border bg-card py-2 pl-1 pr-1.5 ${
                  dragging ? "border-primary shadow-xl" : pad?.k === it.k ? "border-primary" : "border-border/70"
                }`}
              >
                <DragHandle label={ex?.name ?? "動作"} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => detail.show(it.exerciseId)}
                      className={`min-w-0 flex-1 rounded-lg py-1 text-left outline-none focus-visible:bg-wash ${TAP}`}
                    >
                      <span className="block truncate text-[15px] font-medium text-ink">
                        {i + 1}. {ex?.name ?? "已刪除的動作"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[exerciseTag(ex), past ? `${ago(past.date)} ${topSet(past, ex)}` : ""]
                          .filter(Boolean)
                          .join("・")}
                      </span>
                    </button>
                    <IconButton
                      label={`${ex?.name ?? ""} 更多`}
                      className="text-muted-foreground"
                      onClick={() => {
                        setPad(null);
                        menu.show(it.k);
                      }}
                    >
                      <Ellipsis />
                    </IconButton>
                  </div>
                  <div className="mt-1 flex gap-1.5 pr-1">
                    {fieldsOf(ex).map((field) => {
                      const editing = pad?.k === it.k && pad.field === field;
                      return (
                        <Pill
                          key={field}
                          active={editing}
                          text={editing && pad.text !== null ? pad.text : fieldText(it, field)}
                          unit={fieldUnit(field, ex)}
                          empty={field === "weight" ? (ex?.bodyweight ? "自重" : past ? "用上次重量" : "重量") : "—"}
                          onClick={() => openPad(it.k, field)}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          }}
        </SortableList>

        <button
          type="button"
          onClick={() => openPicker()}
          className={`mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-[15px] font-medium text-primary outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
        >
          <Plus className="size-5" />
          加入動作
        </button>

        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
          className={`mt-6 flex h-11 w-full items-center justify-between text-sm text-muted-foreground outline-none ${TAP}`}
        >
          顏色和備註
          <ChevronDown className={`size-4 transition-transform ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`顏色 ${c}`}
                  aria-pressed={shownColor === c}
                  onClick={() => setColor(c)}
                  className={`flex size-11 items-center justify-center rounded-full outline-none ${TAP} ${
                    shownColor === c ? "ring-2 ring-ink ring-inset" : ""
                  }`}
                >
                  <Tone color={c} className="size-7 rounded-full" />
                </button>
              ))}
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onFocus={() => setPad(null)}
              maxLength={200}
              rows={2}
              placeholder="備註，例如：能說話的速度"
              aria-label="備註"
              className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            />
            {old && (
              <BigButton tone="danger" onClick={() => setDeleting(true)}>
                <Trash2 />
                刪除菜單
              </BigButton>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 bg-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {pad && padItem ? (
          <ItemPad
            key={pad.k}
            pad={pad}
            item={padItem}
            ex={padEx}
            step={stepOf(padItem.exerciseId)}
            past={history.get(padItem.exerciseId)?.[0]}
            onPad={setPad}
            onField={(field, v) => setField(pad.k, field, v)}
            onNextItem={() => {
              const next = items[items.findIndex((x) => x.k === pad.k) + 1];
              if (next) openPad(next.k, fieldsOf(exerciseById.get(next.exerciseId))[0]);
              else setPad(null);
            }}
            isLast={items.at(-1)?.k === pad.k}
          />
        ) : (
          <BigButton onClick={save} disabled={items.length === 0 && !old}>
            {items.length === 0 && !old ? "先加入動作" : "儲存菜單"}
          </BigButton>
        )}
      </div>

      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={picked}
        title={picking?.replace ? "換一個動作" : "加入動作"}
        muscle={muscles[0]?.[0]}
        replacing={replacing}
        single={!!picking?.replace}
        inUse={new Set(items.map((it) => it.exerciseId))}
      />

      <Sheet open={menu.open} onClose={menu.hide} title={menuEx?.name ?? "動作"}>
        {menuItem && (
          <div className="-mx-2">
            <SheetRow
              icon={<Replace />}
              label="換一個動作"
              hint="保留組數和次數"
              onClick={() => {
                menu.hide();
                openPicker(menuItem.k);
              }}
            />
            <SheetRow
              icon={<Copy />}
              label="再加一次這個動作"
              onClick={() => {
                menu.hide();
                setItems((xs) => xs.flatMap((x) => (x.k === menuItem.k ? [x, { ...x, k: uid("i") }] : [x])));
              }}
            />
            <SheetRow
              icon={<History />}
              label="看過去的紀錄"
              onClick={() => {
                menu.hide();
                detail.show(menuItem.exerciseId);
              }}
            />
            <SheetRow
              icon={<Trash2 />}
              label="從菜單移除"
              danger
              onClick={() => {
                menu.hide();
                setItems((xs) => xs.filter((x) => x.k !== menuItem.k));
              }}
            />
          </div>
        )}
      </Sheet>
      <ExerciseDetail open={detail.open} exerciseId={detail.data} onClose={detail.hide} />
      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`刪除「${old?.name ?? ""}」？`}
        body="過去的訓練紀錄會保留。"
        actions={[
          {
            label: "刪除菜單",
            danger: true,
            onClick: () => {
              if (old) removeRoutine(old.id);
              onDone();
            },
          },
        ]}
      />
    </>
  );
}

const FIELD_LABEL: Record<Field, string> = { sets: "組數", reps: "次數", weight: "重量", minutes: "時間", distance: "距離" };

function fieldUnit(field: Field, ex: Exercise | undefined) {
  if (field === "reps") return isTimed(ex) ? "秒" : "下";
  return { sets: "組", weight: "kg", minutes: "分", distance: "km" }[field];
}

function fieldText(it: RoutineItem, field: Field) {
  const v = it[field];
  return v === undefined ? "" : formatKg(v);
}

function Pill({
  text,
  unit,
  empty,
  active,
  onClick,
}: {
  text: string;
  unit: string;
  empty: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-10 min-w-0 flex-1 items-center justify-center gap-0.5 rounded-xl px-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP} ${
        active ? "bg-card ring-2 ring-primary ring-inset" : "bg-wash"
      }`}
    >
      {text ? (
        <>
          <span className="text-lg tabular-nums text-ink">{text}</span>
          <span className="text-xs text-muted-foreground">{unit}</span>
        </>
      ) : (
        <span className="truncate text-xs text-muted-foreground">{active ? unit : empty}</span>
      )}
    </button>
  );
}

function ItemPad({
  pad,
  item,
  ex,
  step,
  past,
  isLast,
  onPad,
  onField,
  onNextItem,
}: {
  pad: Pad;
  item: Item;
  ex: Exercise | undefined;
  step: number;
  /** Last time this exercise was done */
  past: PastEntry | undefined;
  isLast: boolean;
  onPad: (pad: Pad | null) => void;
  onField: (field: Field, value: number | undefined) => void;
  onNextItem: () => void;
}) {
  const fields = fieldsOf(ex);
  const i = fields.indexOf(pad.field);
  const by = { sets: 1, reps: isTimed(ex) ? 5 : 1, weight: step, minutes: 5, distance: 0.5 }[pad.field];
  const max = { sets: 20, reps: isTimed(ex) ? 3600 : 200, weight: 999, minutes: 600, distance: 300 }[pad.field];
  const decimals = pad.field === "weight" || pad.field === "distance";
  const go = (field: Field) => onPad({ ...pad, field, text: null });
  const lastText = topSet(past, ex);
  const before =
    past && ex
      ? { ...defaultItem(ex, past.entry), weight: Math.max(0, ...straightSets(past.entry.sets).map((x) => x.weight)) }
      : undefined;
  const last = before?.[pad.field];
  return (
    <NumberPad
      tabs={fields.map((f) => ({
        key: f,
        label: FIELD_LABEL[f],
        unit: f === "weight" && !fieldText(item, f) ? "" : fieldUnit(f, ex),
        text: f === pad.field && pad.text !== null ? pad.text : fieldText(item, f) || (f === "weight" ? "自動" : ""),
      }))}
      active={pad.field}
      onTab={(k) => go(k as Field)}
      decimals={decimals}
      onKey={(key) => {
        const text = typeKey(pad.text, key, { decimals, max });
        onPad({ ...pad, text });
        onField(pad.field, text === "" ? undefined : padValue(text));
      }}
      step={by}
      onStep={(dir) => {
        onPad({ ...pad, text: null });
        onField(pad.field, Math.min(max, stepValue(item[pad.field] ?? 0, dir * by)));
      }}
      last={last ? formatKg(last) : undefined}
      onLast={
        last
          ? () => {
              onPad({ ...pad, text: null });
              onField(pad.field, last);
            }
          : undefined
      }
      hint={
        pad.field === "weight"
          ? `重量可以不填，訓練時會自動帶入上次做的${lastText ? `（${lastText}）` : ""}`
          : `${ex?.name ?? ""}${lastText ? `・上次 ${lastText}` : ""}`
      }
      next={
        i < fields.length - 1
          ? { label: "下一格", onPress: () => go(fields[i + 1]) }
          : { label: isLast ? "好了" : "下個動作", done: true, onPress: onNextItem }
      }
      onClose={() => onPad(null)}
    />
  );
}
