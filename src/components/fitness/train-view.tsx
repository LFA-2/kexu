"use client";

import { useMemo, useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { ago, topSet } from "@/components/fitness/exercise-picker";
import { RecordSheet } from "@/components/fitness/record-sheet";
import type { EditorSeed } from "@/components/fitness/routine-editor";
import { NewRoutine } from "@/components/fitness/routine-new";
import { sessionLine } from "@/components/fitness/session-detail";
import { BigButton, Empty, Sheet, TAP, Tone, useSheet } from "@/components/fitness/ui";
import { useWorkout } from "@/components/fitness/workout/provider";
import { formatShortDate, isoWeekday, toDateKey, WEEKDAYS } from "@/lib/dates";
import {
  dayRoutineIds,
  dayRoutines,
  formatVolume,
  itemSummary,
  routineDays,
  routineMinutes,
  sessionHasRoutine,
  type Routine,
  type Session,
} from "@/lib/fitness";
import { lastTrained, statsBetween, weekStart, weekStreak } from "@/lib/progress";
import { newestFirst } from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { Check, ChevronRight, Dumbbell, Flame, Pencil, Play, Plus } from "lucide-react";

export function TrainView({
  onSession,
  onEditor,
}: {
  onSession: (id: string) => void;
  onEditor: (seed: EditorSeed) => void;
}) {
  const fitness = useFitness();
  const { routines, sessions, readOnly } = fitness;
  const workout = useWorkout();
  const today = toDateKey(new Date());
  const [day, setDay] = useState(today);
  const [creating, setCreating] = useState(false);
  const plan = useSheet<number>();
  const preview = useSheet<string>();
  const recording = useSheet<string>();

  const newMenu = () => setCreating(true);
  const sheets = (
    <>
      <NewRoutine open={creating} onClose={() => setCreating(false)} onEdit={onEditor} />
      <DayPlanSheet open={plan.open} day={plan.data ?? 1} onClose={plan.hide} onNew={newMenu} />
      <RoutineSheet open={preview.open} id={preview.data} onClose={preview.hide} onEditor={onEditor} />
      <RecordSheet open={recording.open} date={recording.data} onClose={recording.hide} />
    </>
  );

  if (routines.length === 0 && sessions.length === 0) {
    return (
      <>
        {readOnly ? <Empty>還沒有菜單，也還沒有訓練紀錄</Empty> : <Welcome onNew={newMenu} onFree={() => workout.start([])} />}
        {sheets}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <WeekLine />
      <section className="overflow-hidden rounded-2xl border border-border/70 bg-card">
        <WeekStrip day={day} onDay={setDay} />
        <DayCard
          key={day}
          day={day}
          onSession={onSession}
          onPreview={preview.show}
          onPlan={() => plan.show(isoWeekday(parseISO(day)))}
          onRecord={() => {
            const planned = dayRoutines(fitness, isoWeekday(parseISO(day)));
            if (planned.length === 1 && routines.length === 1) workout.record(day, planned);
            else recording.show(day);
          }}
        />
      </section>

      <section>
        {/* Beside the title, not at the right edge: the shared ＋ floats there and would cover it. */}
        <div className="mb-1 flex items-center gap-1">
          <h2 className="font-display text-lg text-ink">菜單</h2>
          {!readOnly && (
            <button
              type="button"
              onClick={newMenu}
              className={`flex h-11 items-center gap-1 rounded-full px-3 text-sm font-medium text-primary outline-none active:bg-wash focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
            >
              <Plus className="size-4" />
              新菜單
            </button>
          )}
        </div>
        {routines.length === 0 ? (
          <Empty>還沒有菜單</Empty>
        ) : (
          <ul className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-card">
            {routines.map((r) => (
              <RoutineRow key={r.id} routine={r} onOpen={() => preview.show(r.id)} />
            ))}
          </ul>
        )}
      </section>

      {!readOnly && (
        <BigButton tone="outline" onClick={() => workout.start([])}>
          <Dumbbell />
          不用菜單，直接開始
        </BigButton>
      )}
      {sheets}
    </div>
  );
}

function Welcome({ onNew, onFree }: { onNew: () => void; onFree: () => void }) {
  return (
    <section className="rounded-2xl border border-border/70 bg-card px-5 py-8 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent text-primary">
        <Dumbbell className="size-7" />
      </span>
      <h2 className="font-display mt-4 text-2xl text-ink">先做一份菜單</h2>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">
        選部位和時間就會排好一份，也可以直接拿一整套課表。之後每次打開，今天練什麼都在這裡。
      </p>
      <div className="mx-auto mt-6 max-w-xs space-y-2">
        <BigButton onClick={onNew}>
          <Plus />
          做一份菜單
        </BigButton>
        <BigButton tone="plain" onClick={onFree}>
          不用菜單，直接開始
        </BigButton>
      </div>
    </section>
  );
}

function WeekLine() {
  const { sessions } = useFitness();
  const { week, streak } = useMemo(() => {
    const now = new Date();
    return {
      week: statsBetween(sessions, toDateKey(weekStart(now)), toDateKey(now)),
      streak: weekStreak(sessions, now),
    };
  }, [sessions]);
  return (
    <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-sm text-muted-foreground">
      <span className="tabular-nums">
        本週 <span className="font-medium text-ink">{week.count} 次</span>
        {week.minutes > 0 && `・${week.minutes} 分`}
        {week.volume > 0 && `・${formatVolume(week.volume)}`}
        {week.distance > 0 && `・${Math.round(week.distance * 10) / 10} km`}
      </span>
      {streak > 1 && (
        <span className="flex items-center gap-1">
          <Flame className="size-4 text-primary" />
          連續 {streak} 週
        </span>
      )}
    </p>
  );
}

function WeekStrip({ day, onDay }: { day: string; onDay: (day: string) => void }) {
  const fitness = useFitness();
  const today = toDateKey(new Date());
  const start = weekStart(new Date());
  const trained = new Set(fitness.sessions.map((s) => s.date));
  return (
    <div className="grid grid-cols-7 border-b border-border/60 px-1.5 py-2">
      {WEEKDAYS.map((label, i) => {
        const key = toDateKey(addDays(start, i));
        const planned = dayRoutines(fitness, i + 1);
        const done = trained.has(key);
        const on = key === day;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            aria-label={`${formatShortDate(key)}${done ? "，有訓練" : planned.length ? `，${planned.map((r) => r.name).join("、")}` : ""}`}
            onClick={() => onDay(key)}
            className={`flex flex-col items-center gap-1 rounded-xl py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
          >
            <span className={`text-xs ${key === today ? "font-medium text-primary" : "text-muted-foreground"}`}>
              {key === today ? "今天" : label}
            </span>
            <span
              className={`flex size-9 items-center justify-center rounded-full text-[15px] tabular-nums ${
                on ? "bg-chip font-medium text-chip-foreground" : key === today ? "text-primary" : "text-ink"
              }`}
            >
              {format(parseISO(key), "d")}
            </span>
            <span className="flex h-3.5 items-center justify-center gap-0.5">
              {done ? (
                <Check className="size-3.5 stroke-[3] text-primary" />
              ) : (
                planned.slice(0, 3).map((r) => <Tone key={r.id} color={r.color} className="size-1.5 rounded-full" />)
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function DayCard({
  day,
  onSession,
  onPreview,
  onPlan,
  onRecord,
}: {
  day: string;
  onSession: (id: string) => void;
  onPreview: (id: string) => void;
  onPlan: () => void;
  onRecord: () => void;
}) {
  const fitness = useFitness();
  const { sessions, routines, allExercises, readOnly } = fitness;
  const workout = useWorkout();
  const today = toDateKey(new Date());
  const isToday = day === today;
  const past = day < today;
  const planned = dayRoutines(fitness, isoWeekday(parseISO(day)));
  const done = sessions.filter((s) => s.date === day).sort(newestFirst);
  const left = planned.filter((r) => !done.some((s) => sessionHasRoutine(s, r)));
  const canStart = !readOnly && !past;
  const minutes = left.reduce((a, r) => a + routineMinutes(r, allExercises), 0);

  const rested = isToday && planned.length === 0 && done.length === 0 && !readOnly ? longestRested(routines, sessions, today) : null;

  return (
    <div className="p-3.5 pt-3">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 className="font-display min-w-0 truncate text-lg text-ink">
          {isToday ? "今天" : formatShortDate(day)}
          {done.length === 0 && planned.length === 0 && (past ? "沒有訓練" : "休息")}
        </h2>
        {!readOnly && !past && (
          <button
            type="button"
            onClick={onPlan}
            className={`-mr-1.5 flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-sm text-muted-foreground outline-none active:bg-wash focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
          >
            <Pencil className="size-3.5" />
            {planned.length ? "換菜單" : "排菜單"}
          </button>
        )}
      </div>

      {done.length > 0 && (
        <ul className="mt-1.5 space-y-1.5">
          {done.map((s) => (
            <li key={s.id}>
              <DoneRow session={s} onOpen={() => onSession(s.id)} />
            </li>
          ))}
        </ul>
      )}

      {left.length > 0 && (
        <ul className="mt-1.5 space-y-1.5">
          {left.map((r) => (
            <li key={r.id} className="flex items-center rounded-xl bg-wash">
              <button
                type="button"
                onClick={() => onPreview(r.id)}
                className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pl-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
              >
                <Tone color={r.color} className="h-9 w-1.5 rounded-full" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{r.name}</span>
                  <span className="block truncate text-xs tabular-nums text-muted-foreground">
                    {r.items.length} 個動作・約 {routineMinutes(r, allExercises)} 分
                    {past && "・沒有練到"}
                  </span>
                </span>
              </button>
              {canStart && !workout.active && isToday && left.length > 1 ? (
                <StartButton name={r.name} onClick={() => workout.start([r])} />
              ) : (
                <ChevronRight className="mx-3 size-4 shrink-0 text-muted-foreground" />
              )}
            </li>
          ))}
        </ul>
      )}

      {rested && (
        <button
          type="button"
          onClick={() => onPreview(rested.routine.id)}
          className={`mt-1.5 flex min-h-12 w-full items-center gap-3 rounded-xl bg-wash px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
        >
          <Tone color={rested.routine.color} />
          <span className="min-w-0 flex-1 text-muted-foreground">
            想動一下的話，最久沒練的是<span className="font-medium text-ink">「{rested.routine.name}」</span>
            <span className="whitespace-nowrap">（{ago(rested.date)}）</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </button>
      )}

      {/* While a workout is running, the bar at the bottom of the screen leads back to it. */}
      {canStart && !workout.active && left.length > 0 && (
        <BigButton className="mt-3" tone={isToday ? "primary" : "plain"} onClick={() => workout.start(left)}>
          <Play className="fill-current" />
          {isToday ? (left.length > 1 ? `全部開始・約 ${minutes} 分` : "開始訓練") : "今天先練這天的"}
        </BigButton>
      )}
      {!readOnly && past && done.length === 0 && (
        <BigButton tone="plain" className="mt-3" onClick={onRecord}>
          <Plus />
          補記這天的訓練
        </BigButton>
      )}
    </div>
  );
}

/** The menu that has waited longest, among those trained at least once. */
function longestRested(routines: Routine[], sessions: Session[], today: string) {
  return (
    routines
      .flatMap((routine) => {
        const date = lastTrained(routine, sessions);
        return date && date < today ? [{ routine, date }] : [];
      })
      .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
  );
}

function DoneRow({ session, onOpen }: { session: Session; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`flex min-h-14 w-full items-center gap-3 rounded-xl bg-accent px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Check className="size-4 stroke-[3]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-ink">{session.title}</span>
        <span className="block truncate text-xs tabular-nums text-muted-foreground">{sessionLine(session)}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** Solid for what is planned today; soft in the list of all menus, so today's stand out. */
function StartButton({ name, soft, onClick }: { name: string; soft?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`開始「${name}」`}
      onClick={onClick}
      className={`flex size-14 shrink-0 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-xl ${TAP}`}
    >
      <span
        className={`flex size-10 items-center justify-center rounded-full ${
          soft ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground"
        }`}
      >
        <Play className="ml-0.5 size-4 fill-current" />
      </span>
    </button>
  );
}

function RoutineRow({ routine: r, onOpen }: { routine: Routine; onOpen: () => void }) {
  const { weekPlan, allExercises, sessions, readOnly } = useFitness();
  const workout = useWorkout();
  const days = routineDays(weekPlan, r.id);
  const last = lastTrained(r, sessions);
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={onOpen}
        className={`flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
      >
        <Tone color={r.color} className="h-9 w-1.5 rounded-full" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-ink">{r.name}</span>
          <span className="block truncate text-xs tabular-nums text-muted-foreground">
            {[
              days.length ? `週${days.map((d) => WEEKDAYS[d - 1]).join("、")}` : "沒排時間",
              `${r.items.length} 個動作`,
              `約 ${routineMinutes(r, allExercises)} 分`,
              last ? ago(last) : "還沒練過",
            ].join("・")}
          </span>
        </span>
      </button>
      {readOnly ? (
        <ChevronRight className="mx-4 size-4 shrink-0 text-muted-foreground" />
      ) : (
        <StartButton soft name={r.name} onClick={() => workout.start([r])} />
      )}
    </li>
  );
}

/** Which menus a weekday has. The order they are ticked in is the order they are trained in. */
function DayPlanSheet({
  open,
  day,
  onClose,
  onNew,
}: {
  open: boolean;
  day: number;
  onClose: () => void;
  onNew: () => void;
}) {
  const { routines, weekPlan, allExercises, setDayPlan } = useFitness();
  const ids = dayRoutineIds(weekPlan, day).filter((id) => routines.some((r) => r.id === id));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`星期${WEEKDAYS[day - 1]}練什麼`}
      description="每週都照這個排，可以選好幾份；都不選就是休息"
      footer={<BigButton onClick={onClose}>好了</BigButton>}
    >
      {routines.length === 0 ? (
        <Empty>還沒有菜單</Empty>
      ) : (
        <ul className="-mx-2">
          {routines.map((r) => {
            const order = ids.indexOf(r.id) + 1;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={order > 0}
                  onClick={() => setDayPlan(day, order ? ids.filter((x) => x !== r.id) : [...ids, r.id])}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none focus-visible:bg-wash ${TAP}`}
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm tabular-nums ${
                      order ? "border-transparent bg-primary font-medium text-primary-foreground" : "border-border"
                    }`}
                  >
                    {order || ""}
                  </span>
                  <Tone color={r.color} className="h-8 w-1.5 rounded-full" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {r.items.length} 個動作・約 {routineMinutes(r, allExercises)} 分
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button
        type="button"
        onClick={() => {
          onClose();
          onNew();
        }}
        className={`mt-1 flex h-12 items-center gap-2 text-sm text-primary outline-none focus-visible:underline ${TAP}`}
      >
        <Plus className="size-4" />
        做一份新菜單
      </button>
    </Sheet>
  );
}

/** What is in a menu, with last time's numbers, before starting or editing it. */
function RoutineSheet({
  open,
  id,
  onClose,
  onEditor,
}: {
  open: boolean;
  id: string | null;
  onClose: () => void;
  onEditor: (seed: EditorSeed) => void;
}) {
  const { routines, weekPlan, allExercises, exerciseById, history, readOnly } = useFitness();
  const workout = useWorkout();
  const found = routines.find((r) => r.id === id);
  const [kept, setKept] = useState(found);
  if (found && found !== kept) setKept(found);
  const r = found ?? (kept?.id === id ? kept : undefined);
  const days = r ? routineDays(weekPlan, r.id) : [];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={r?.name ?? "菜單"}
      description={
        r &&
        [
          days.length ? `每週${days.map((d) => WEEKDAYS[d - 1]).join("、")}` : "",
          `${r.items.length} 個動作`,
          `約 ${routineMinutes(r, allExercises)} 分`,
        ]
          .filter(Boolean)
          .join("・")
      }
      footer={
        r &&
        !readOnly && (
          <div className="flex gap-2">
            <BigButton
              tone="plain"
              className="flex-1"
              onClick={() => {
                onClose();
                onEditor({ routine: r });
              }}
            >
              <Pencil />
              編輯
            </BigButton>
            <BigButton
              className="flex-[1.6]"
              disabled={r.items.length === 0}
              onClick={() => {
                onClose();
                workout.start([r]);
              }}
            >
              <Play className="fill-current" />
              開始訓練
            </BigButton>
          </div>
        )
      }
    >
      {r && (
        <>
          {r.note && <p className="mb-3 whitespace-pre-wrap rounded-xl bg-wash px-3.5 py-2.5 text-sm text-ink">{r.note}</p>}
          <ol className="divide-y divide-border/60">
            {r.items.map((it, i) => {
              const ex = exerciseById.get(it.exerciseId);
              const last = history.get(it.exerciseId)?.[0];
              return (
                <li key={i} className="flex items-center gap-3 py-2.5">
                  <span className="w-5 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] text-ink">{ex?.name ?? "已刪除的動作"}</span>
                    <span className="block truncate text-xs tabular-nums text-muted-foreground">
                      {last ? `${ago(last.date)} ${topSet(last, ex)}` : "還沒做過"}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-ink">{itemSummary(it, ex)}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Sheet>
  );
}
