"use client";

import { useMemo, useState } from "react";
import type { EditorSeed } from "@/components/fitness/routine-editor";
import { BigButton, Chip, FullScreen, ScreenBar, Segmented, TAP, Toggle } from "@/components/fitness/ui";
import { WEEKDAYS } from "@/lib/dates";
import { itemSummary, MUSCLES, routineMinutes, type Muscle, type RoutineItem } from "@/lib/fitness";
import {
  buildRoutine,
  DURATIONS,
  GEARS,
  PROGRAMS,
  routineName,
  type Gear,
  type Program,
} from "@/lib/routine-builder";
import { useFitness } from "@/store/fitness-store";
import { ChevronDown, PencilLine, RefreshCw } from "lucide-react";

/** A new menu: pick body parts and get one right away, take a whole program, or start from nothing. */
export function NewRoutine({
  open,
  onClose,
  onEdit,
}: {
  open: boolean;
  onClose: () => void;
  /** Continue in the editor */
  onEdit: (seed: EditorSeed) => void;
}) {
  return (
    <FullScreen open={open} onClose={onClose} label="新菜單">
      <Body onClose={onClose} onEdit={onEdit} />
    </FullScreen>
  );
}

function Body({ onClose, onEdit }: { onClose: () => void; onEdit: (seed: EditorSeed) => void }) {
  const { importProgram } = useFitness();
  const [mode, setMode] = useState<"build" | "program">("build");
  const [seed, setSeed] = useState<EditorSeed | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  const [schedule, setSchedule] = useState(true);
  const edit = (next: EditorSeed) => {
    onClose();
    onEdit(next);
  };
  return (
    <>
      <ScreenBar title="新菜單" onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-4">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "build", label: "選部位，幫我排" },
            { value: "program", label: "整套課表" },
          ]}
        />
        <div className="mt-5">
          {mode === "build" ? (
            <Builder onSeed={setSeed} />
          ) : (
            <Programs program={program} onProgram={setProgram} />
          )}
        </div>
      </div>
      <div className="shrink-0 space-y-2 border-t border-border/60 bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {mode === "build" ? (
          <div className="flex gap-2">
            <BigButton tone="plain" className="flex-1" onClick={() => edit({})}>
              <PencilLine />
              自己挑
            </BigButton>
            <BigButton className="flex-[1.6]" disabled={!seed} onClick={() => seed && edit(seed)}>
              {seed ? "用這份，再微調" : "先選部位"}
            </BigButton>
          </div>
        ) : (
          <>
            {program && (
              <Toggle checked={schedule} onChange={setSchedule} label="排進每週課表" hint="原本排好的菜單不會動" />
            )}
            <BigButton
              disabled={!program}
              onClick={() => {
                if (!program) return;
                importProgram(program, schedule);
                onClose();
              }}
            >
              {program ? `加入 ${program.routines.length} 份菜單` : "先選一套"}
            </BigButton>
          </>
        )}
      </div>
    </>
  );
}

function Builder({ onSeed }: { onSeed: (seed: EditorSeed | null) => void }) {
  const { allExercises, history } = useFitness();
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  const [minutes, setMinutes] = useState(60);
  const [gear, setGear] = useState<Gear>("gym");
  const [round, setRound] = useState(0);

  const make = (m: Muscle[], min: number, g: Gear, r: number) =>
    m.length ? buildRoutine({ muscles: m, minutes: min, gear: g, exercises: allExercises, history, round: r }) : [];
  const items = make(muscles, minutes, gear, round);

  /** Every change shows its result at once. */
  function update(next: { muscles?: Muscle[]; minutes?: number; gear?: Gear; round?: number }) {
    const m = next.muscles ?? muscles;
    const min = next.minutes ?? minutes;
    const g = next.gear ?? gear;
    const r = next.round ?? round;
    setMuscles(m);
    setMinutes(min);
    setGear(g);
    setRound(r);
    const list = make(m, min, g, r);
    onSeed(list.length ? { name: routineName(m), items: list } : null);
  }

  return (
    <div className="space-y-5">
      <Choice label="練哪裡（可以選好幾個）">
        {MUSCLES.map((m) => (
          <Chip
            key={m}
            className="h-11 px-4 text-[15px]"
            active={muscles.includes(m)}
            onClick={() => update({ muscles: muscles.includes(m) ? muscles.filter((x) => x !== m) : [...muscles, m], round: 0 })}
          >
            {m}
          </Chip>
        ))}
      </Choice>
      <Choice label="大概多久">
        {DURATIONS.map((v) => (
          <Chip key={v} active={minutes === v} onClick={() => update({ minutes: v })}>
            {v} 分
          </Chip>
        ))}
      </Choice>
      <Choice label="有什麼器材">
        {GEARS.map((g) => (
          <Chip key={g.id} active={gear === g.id} onClick={() => update({ gear: g.id, round: 0 })}>
            {g.label}
          </Chip>
        ))}
      </Choice>

      {items.length > 0 && (
        <section className="rounded-2xl border border-border/70 bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display truncate text-lg text-ink">{routineName(muscles)}</h3>
              <p className="text-xs tabular-nums text-muted-foreground">
                {items.length} 個動作・約 {routineMinutes({ items }, allExercises)} 分
              </p>
            </div>
            <button
              type="button"
              onClick={() => update({ round: round + 1 })}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-wash px-3.5 text-sm text-ink outline-none active:bg-border focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP}`}
            >
              <RefreshCw className="size-4" />
              換一批
            </button>
          </div>
          <ItemList items={items} />
        </section>
      )}
      {muscles.length > 0 && items.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">這個器材練不到這個部位，換一種器材試試</p>
      )}
    </div>
  );
}

export function ItemList({ items }: { items: RoutineItem[] }) {
  const { exerciseById } = useFitness();
  return (
    <ol className="mt-3 space-y-2">
      {items.map((it, i) => {
        const ex = exerciseById.get(it.exerciseId);
        return (
          <li key={i} className="flex items-baseline gap-2.5 text-[15px]">
            <span className="w-4 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-ink">{ex?.name ?? "已刪除的動作"}</span>
            <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{itemSummary(it, ex)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Programs({ program, onProgram }: { program: Program | null; onProgram: (p: Program | null) => void }) {
  const days = useMemo(
    () => new Map(PROGRAMS.map((p) => [p.name, p.routines.reduce((a, r) => a + r.days.length, 0)])),
    [],
  );
  return (
    <ul className="space-y-2">
      {PROGRAMS.map((p) => {
        const open = program?.name === p.name;
        return (
          <li key={p.name} className={`rounded-2xl border bg-card ${open ? "border-primary" : "border-border/70"}`}>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => onProgram(open ? null : p)}
              className={`flex w-full items-center gap-3 p-4 text-left outline-none focus-visible:underline ${TAP}`}
            >
              <span className="min-w-0 flex-1">
                <span className="font-display block text-lg text-ink">{p.name}</span>
                <span className="block text-sm text-muted-foreground">{p.desc}</span>
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">一週 {days.get(p.name)} 天</span>
              <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
              <div className="space-y-4 border-t border-border/60 px-4 pb-4 pt-3">
                {p.routines.map((r) => (
                  <div key={r.name}>
                    <p className="flex items-baseline justify-between gap-3">
                      <span className="font-medium text-ink">{r.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        每週{r.days.map((d) => WEEKDAYS[d - 1]).join("、")}
                      </span>
                    </p>
                    {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
                    <ItemList items={r.items} />
                  </div>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
