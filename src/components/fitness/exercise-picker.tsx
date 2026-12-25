"use client";

import { memo, useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  BigButton,
  Chip,
  Empty,
  FullScreen,
  IconButton,
  ScreenBar,
  SearchBox,
  Segmented,
  TAP,
} from "@/components/fitness/ui";
import { searchExercises, similarExercises, STARTER_IDS } from "@/lib/exercise-library";
import {
  e1rm,
  EQUIPMENT,
  exerciseTag,
  formatCardio,
  formatSet,
  gearText,
  isTimed,
  MUSCLES,
  type Equipment,
  type Exercise,
  type Muscle,
} from "@/lib/fitness";
import { straightSets, type HistoryIndex, type PastEntry } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { Check, Pencil, Plus, X } from "lucide-react";

type Shelf = "常用" | Muscle | "自訂";
const SHELVES: Shelf[] = ["常用", ...MUSCLES, "自訂"];
const GEAR = EQUIPMENT.filter((x) => x !== "其他");

export function ago(date: string) {
  const n = differenceInCalendarDays(new Date(), parseISO(date));
  if (n <= 0) return "今天";
  if (n === 1) return "昨天";
  if (n < 14) return `${n} 天前`;
  if (n < 60) return `${Math.round(n / 7)} 週前`;
  return `${Math.round(n / 30)} 個月前`;
}

/** The heaviest set of a past workout, as shown next to an exercise. */
export function topSet(past: PastEntry | undefined, ex: Exercise | undefined) {
  if (!past) return "";
  const sets = straightSets(past.entry.sets);
  if (sets.length === 0) return formatCardio(past.entry.cardio);
  const best = sets.reduce((a, b) => (e1rm(b.weight, b.reps) > e1rm(a.weight, a.reps) || (b.weight === 0 && b.reps > a.reps) ? b : a));
  return formatSet(best, ex);
}

/** What the person has been doing lately counts more than what they did last year. */
function habitScore(list: PastEntry[] | undefined, today: Date) {
  let score = 0;
  for (const p of list ?? []) {
    const days = differenceInCalendarDays(today, parseISO(p.date));
    score += days < 30 ? 1 : days < 90 ? 0.4 : 0.1;
  }
  return score;
}

export function ExercisePicker({
  open,
  onClose,
  onPick,
  title = "加入動作",
  muscle,
  replacing,
  single = false,
  inUse,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (picked: Exercise[]) => void;
  title?: string;
  /** Shelf to start on */
  muscle?: Muscle;
  /** Swap mode: one tap picks, similar moves come first */
  replacing?: Exercise;
  single?: boolean;
  inUse?: Set<string>;
}) {
  return (
    <FullScreen open={open} onClose={onClose} label={title}>
      <PickerBody
        onClose={onClose}
        onPick={(list) => {
          onClose();
          onPick(list);
        }}
        title={title}
        muscle={muscle}
        replacing={replacing}
        single={single || !!replacing}
        inUse={inUse}
      />
    </FullScreen>
  );
}

function PickerBody({
  onClose,
  onPick,
  title,
  muscle,
  replacing,
  single,
  inUse,
}: {
  onClose: () => void;
  onPick: (picked: Exercise[]) => void;
  title: string;
  muscle?: Muscle;
  replacing?: Exercise;
  single: boolean;
  inUse?: Set<string>;
}) {
  const { allExercises, exerciseById, history, usage, addExercise, updateExercise, removeExercise } = useFitness();
  const [shelf, setShelf] = useState<Shelf>(replacing?.muscle ?? muscle ?? "常用");
  const [gear, setGear] = useState<Equipment | null>(null);
  const [query, setQuery] = useState("");
  /** Goes up to empty the search box */
  const [cleared, setCleared] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [form, setForm] = useState<{ name: string; edit?: Exercise } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const q = useDeferredValue(query);

  const groups = useMemo(() => {
    const visible = allExercises.filter((ex) => !ex.hidden && (!gear || ex.equipment === gear) && ex.id !== replacing?.id);
    if (q) return [{ label: "", list: searchExercises(visible, q, usage) }];
    if (shelf === "自訂") return [{ label: "", list: visible.filter((ex) => ex.custom) }];
    if (shelf === "常用") {
      const today = new Date();
      const score = new Map([...history].map(([id, list]) => [id, habitScore(list, today)]));
      const often = visible
        .filter((ex) => score.has(ex.id))
        .sort((a, b) => score.get(b.id)! - score.get(a.id)!)
        .slice(0, 24);
      const starters = STARTER_IDS.flatMap((id) => visible.find((ex) => ex.id === id && !score.has(id)) ?? []);
      return often.length >= 10
        ? [{ label: "", list: often }]
        : [
            { label: often.length ? "你練過的" : "", list: often },
            { label: "很多人從這些開始", list: starters },
          ].filter((g) => g.list.length > 0);
    }
    if (replacing && shelf === replacing.muscle) {
      const similar = similarExercises(visible, replacing, usage);
      const same = similar.filter((ex) => replacing.pattern && ex.pattern === replacing.pattern);
      return [
        { label: "類似的動作", list: same },
        { label: same.length ? `其他${shelf}動作` : "", list: similar.filter((ex) => !same.includes(ex)) },
      ].filter((g) => g.list.length > 0);
    }
    const inShelf = visible.filter((ex) => ex.muscle === shelf);
    const mine = inShelf.filter((ex) => usage.has(ex.id)).sort((a, b) => usage.get(b.id)! - usage.get(a.id)!);
    const rest = inShelf.filter((ex) => !usage.has(ex.id)).sort((a, b) => (a.level ?? 2) - (b.level ?? 2));
    return [
      { label: mine.length && rest.length ? "你練過的" : "", list: mine },
      { label: mine.length && rest.length ? "其他" : "", list: rest },
    ].filter((g) => g.list.length > 0);
  }, [allExercises, gear, q, shelf, history, usage, replacing]);

  const chosen = picked.flatMap((id) => exerciseById.get(id) ?? []);
  const count = groups.reduce((a, g) => a + g.list.length, 0);
  const exact = q && groups[0]?.list.some((ex) => ex.name === q);

  const dismissKeyboard = () => {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
  };

  const choose = useCallback(
    (ex: Exercise) => {
      if (single) {
        onPick([ex]);
        return;
      }
      dismissKeyboard();
      setPicked((xs) => (xs.includes(ex.id) ? xs.filter((x) => x !== ex.id) : [...xs, ex.id]));
    },
    [single, onPick],
  );
  const edit = useCallback((ex: Exercise) => setForm({ name: ex.name, edit: ex }), []);

  const toTop = () => scroller.current?.scrollTo({ top: 0 });
  function show(next: Shelf) {
    setShelf(next);
    setQuery("");
    setCleared((n) => n + 1);
    toTop();
  }
  function pickGear(next: Equipment | null) {
    setGear(next);
    toTop();
  }

  if (form) {
    return (
      <ExerciseForm
        name={form.name}
        exercise={form.edit}
        muscle={form.edit?.muscle ?? (MUSCLES as readonly string[]).find((m) => m === shelf) as Muscle | undefined}
        onClose={() => setForm(null)}
        onSave={(input) => {
          setForm(null);
          if (form.edit) {
            updateExercise({ ...form.edit, ...input });
            return;
          }
          const ex = addExercise(input);
          if (single) onPick([ex]);
          else {
            setPicked((xs) => [...xs, ex.id]);
            show("自訂");
          }
        }}
        onRemove={
          form.edit
            ? () => {
                removeExercise(form.edit!.id);
                setPicked((xs) => xs.filter((x) => x !== form.edit!.id));
                setForm(null);
              }
            : undefined
        }
      />
    );
  }

  return (
    <>
      <ScreenBar title={title} subtitle={replacing ? `換掉「${replacing.name}」` : undefined} onClose={onClose} />
      <div className="shrink-0 bg-card px-3 pt-2.5">
        <SearchBox
          key={cleared}
          placeholder="搜尋動作，中英文都可以"
          onQuery={(text) => {
            setQuery(text);
            toTop();
          }}
        />
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 py-2.5 [scrollbar-width:none]">
          <Chip className="h-8 px-3 text-xs" active={gear === null} onClick={() => pickGear(null)}>
            全部器材
          </Chip>
          {GEAR.map((g) => (
            <Chip key={g} className="h-8 px-3 text-xs" active={gear === g} onClick={() => pickGear(gear === g ? null : g)}>
              {g}
            </Chip>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 border-t border-border/60">
        {!q && (
          <nav aria-label="部位" className="w-[4.5rem] shrink-0 overflow-y-auto overscroll-contain bg-wash pb-6 [scrollbar-width:none]">
            {SHELVES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={shelf === s}
                onClick={() => show(s)}
                className={`relative flex h-11 w-full items-center justify-center text-sm outline-none focus-visible:underline ${TAP} ${
                  shelf === s ? "bg-background font-medium text-ink" : "text-muted-foreground"
                }`}
              >
                {shelf === s && <span className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-primary" />}
                {s}
              </button>
            ))}
          </nav>
        )}
        <div
          ref={scroller}
          className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-6"
          onTouchMove={dismissKeyboard}
        >
          {groups.map((g, i) => (
            <section key={g.label || i}>
              {g.label && <h3 className="px-2 pb-1 pt-3 text-xs text-muted-foreground">{g.label}</h3>}
              <ul>
                {g.list.map((ex) => (
                  <Row
                    key={ex.id}
                    ex={ex}
                    history={history}
                    order={picked.indexOf(ex.id) + 1}
                    single={single}
                    used={inUse?.has(ex.id) ?? false}
                    showMuscle={!!q || shelf === "常用" || shelf === "自訂"}
                    onChoose={choose}
                    onEdit={edit}
                  />
                ))}
              </ul>
            </section>
          ))}
          {count === 0 && (
            <div className="px-2 pt-6">
              <Empty>
                {q ? `找不到「${q}」` : shelf === "自訂" ? "還沒有自訂動作" : "這個器材沒有對應的動作"}
                {gear && (
                  <button type="button" className="mt-2 block w-full text-primary underline" onClick={() => pickGear(null)}>
                    看全部器材
                  </button>
                )}
              </Empty>
            </div>
          )}
          {!exact && (
            <button
              type="button"
              onClick={() => setForm({ name: q })}
              className={`mt-2 flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-sm text-primary outline-none active:bg-wash focus-visible:bg-wash ${TAP}`}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-primary">
                <Plus className="size-4" />
              </span>
              {q ? `新增自訂動作「${q}」` : "新增自訂動作"}
            </button>
          )}
        </div>
      </div>

      {!single && (
        <div className="shrink-0 border-t border-border/60 bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {chosen.length > 0 && (
            <div className="-mx-3 mb-2.5 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none]">
              {chosen.map((ex, i) => (
                <button
                  key={ex.id}
                  type="button"
                  aria-label={`取消 ${ex.name}`}
                  onClick={() => choose(ex)}
                  className={`flex h-8 shrink-0 items-center gap-1 rounded-full bg-wash pl-2.5 pr-2 text-xs text-ink ${TAP}`}
                >
                  <span className="tabular-nums text-muted-foreground">{i + 1}</span>
                  {ex.name}
                  <X className="size-3.5 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
          <BigButton disabled={chosen.length === 0} onClick={() => onPick(chosen)}>
            {chosen.length === 0 ? "點動作來選，可以一次選很多個" : `加入 ${chosen.length} 個動作`}
          </BigButton>
        </div>
      )}
    </>
  );
}

const Row = memo(function Row({
  ex,
  history,
  order,
  single,
  used,
  showMuscle,
  onChoose,
  onEdit,
}: {
  ex: Exercise;
  history: HistoryIndex;
  /** 1-based position in the selection, 0 when not picked */
  order: number;
  single: boolean;
  used: boolean;
  showMuscle: boolean;
  onChoose: (ex: Exercise) => void;
  onEdit: (ex: Exercise) => void;
}) {
  const last = history.get(ex.id)?.[0];
  const meta = [showMuscle ? exerciseTag(ex) : gearText(ex), used ? "已加入" : ""].filter(Boolean).join("・");
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={() => onChoose(ex)}
        aria-pressed={single ? undefined : order > 0}
        className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none active:bg-wash focus-visible:bg-wash ${TAP} ${
          order > 0 ? "bg-accent" : ""
        }`}
      >
        {!single && (
          <span
            className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm tabular-nums ${
              order > 0 ? "border-transparent bg-primary font-medium text-primary-foreground" : "border-border text-muted-foreground"
            }`}
          >
            {order > 0 ? order : <Plus className="size-4" />}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] text-ink">{ex.name}</span>
          {meta && <span className="block truncate text-xs text-muted-foreground">{meta}</span>}
        </span>
        {last && (
          <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
            <span className="block text-ink">{topSet(last, ex)}</span>
            {ago(last.date)}
          </span>
        )}
      </button>
      {ex.custom && (
        <IconButton label={`編輯 ${ex.name}`} className="text-muted-foreground" onClick={() => onEdit(ex)}>
          <Pencil className="size-4!" />
        </IconButton>
      )}
    </li>
  );
});

type Count = "reps" | "time" | "cardio" | "minutes";

function ExerciseForm({
  name: initialName,
  exercise,
  muscle: initialMuscle,
  onClose,
  onSave,
  onRemove,
}: {
  name: string;
  exercise?: Exercise;
  muscle?: Muscle;
  onClose: () => void;
  onSave: (input: Omit<Exercise, "id" | "custom">) => void;
  onRemove?: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [muscle, setMuscle] = useState<Muscle>(initialMuscle ?? "胸");
  const [equipment, setEquipment] = useState<Equipment | undefined>(
    exercise?.equipment ?? (exercise?.bodyweight ? "徒手" : undefined),
  );
  const [count, setCount] = useState<Count>(
    exercise?.kind === "cardio"
      ? exercise.measure === "time" ? "minutes" : "cardio"
      : isTimed(exercise) ? "time" : initialMuscle === "有氧" ? "cardio" : "reps",
  );
  const cardio = count === "cardio" || count === "minutes";

  return (
    <>
      <ScreenBar title={exercise ? "編輯動作" : "新增自訂動作"} onClose={onClose} />
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
        <label className="block">
          <span className="text-sm text-muted-foreground">名稱</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="例如：地雷管划船"
            autoComplete="off"
            className="mt-1.5 h-12 w-full rounded-xl border border-border bg-card px-3.5 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </label>
        <div>
          <p className="mb-1.5 text-sm text-muted-foreground">怎麼記錄</p>
          <Segmented
            value={count}
            onChange={(v) => {
              setCount(v);
              if (v === "cardio" || v === "minutes") setMuscle("有氧");
              else if (muscle === "有氧") setMuscle("全身");
            }}
            options={[
              { value: "reps", label: "重量×次數" },
              { value: "time", label: "秒數" },
              { value: "cardio", label: "時間＋距離" },
              { value: "minutes", label: "只有時間" },
            ]}
          />
        </div>
        {!cardio && (
          <div>
            <p className="mb-1.5 text-sm text-muted-foreground">主要部位</p>
            <div className="flex flex-wrap gap-2">
              {MUSCLES.filter((m) => m !== "有氧").map((m) => (
                <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>
                  {m}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div>
          <p className="mb-1.5 text-sm text-muted-foreground">器材（可以不選）</p>
          <div className="flex flex-wrap gap-2">
            {EQUIPMENT.map((x) => (
              <Chip key={x} active={equipment === x} onClick={() => setEquipment(equipment === x ? undefined : x)}>
                {x}
              </Chip>
            ))}
          </div>
        </div>
        {onRemove && (
          <div className="border-t border-border/60 pt-5">
            <BigButton tone="danger" onClick={onRemove}>
              刪除這個動作
            </BigButton>
            <p className="mt-2 text-center text-xs text-muted-foreground">過去的訓練紀錄會保留</p>
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-border/60 bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <BigButton
          disabled={!name.trim()}
          onClick={() =>
            onSave({
              name: name.trim().slice(0, 40),
              kind: cardio ? "cardio" : "strength",
              muscle: cardio ? "有氧" : muscle,
              equipment,
              bodyweight: !cardio && equipment === "徒手" ? true : undefined,
              measure: count === "time" || count === "minutes" ? "time" : undefined,
            })
          }
        >
          <Check />
          {exercise ? "儲存" : "新增並選取"}
        </BigButton>
      </div>
    </>
  );
}
