"use client";

import { useMemo, useState } from "react";
import { addDays, format } from "date-fns";
import { MAIN } from "@/components/charts";
import { ActivityGrid, Spark, WeekBars } from "@/components/fitness/charts";
import { ExerciseDetail } from "@/components/fitness/exercise-detail";
import { ago } from "@/components/fitness/exercise-picker";
import { BigButton, Empty, SearchBox, Segmented, TAP, useSheet } from "@/components/fitness/ui";
import { toDateKey } from "@/lib/dates";
import { searchExercises } from "@/lib/exercise-library";
import { MUSCLES, type Exercise } from "@/lib/fitness";
import { exerciseDays, metricsFor, muscleSets, statsBetween, weekStart, type WeekStats } from "@/lib/progress";
import { useFitness } from "@/store/fitness-store";
import { ChevronRight } from "lucide-react";

export function InsightsView() {
  const { sessions } = useFitness();
  if (sessions.length === 0) return <Empty>完成第一次訓練後，這裡會開始有圖。</Empty>;
  return (
    <div className="space-y-5">
      <MuscleWeek />
      <Trend />
      <Exercises />
      <Consistency />
    </div>
  );
}

const CARD = "rounded-2xl border border-border/70 bg-card p-4";

/* ---------- Sets per muscle ---------- */

const RANGES = [
  { value: "this", label: "本週" },
  { value: "last", label: "上週" },
  { value: "avg", label: "近 4 週平均" },
] as const;
const LOW = 10;
const HIGH = 20;

function MuscleWeek() {
  const { sessions, exerciseById } = useFitness();
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("this");
  const sets = useMemo(() => {
    const start = weekStart(new Date());
    // The running week is not over yet, so the average looks at the four before it.
    const [from, to, weeks] = range === "this" ? [0, 6, 1] : range === "last" ? [-7, -1, 1] : [-28, -1, 4];
    const map = muscleSets(sessions, exerciseById, toDateKey(addDays(start, from)), toDateKey(addDays(start, to)));
    return MUSCLES.filter((m) => m !== "有氧").map((m) => ({ m, n: Math.round(((map.get(m) ?? 0) / weeks) * 10) / 10 }));
  }, [sessions, exerciseById, range]);
  const max = Math.max(24, ...sets.map((x) => x.n)) * 1.04;
  const pct = (n: number) => `${(n / max) * 100}%`;
  const total = sets.reduce((a, x) => a + x.n, 0);
  const short = sets.filter((x) => x.m !== "全身" && x.n < LOW).map((x) => x.m);

  return (
    <section className={CARD}>
      <h2 className="font-display text-lg text-ink">每個部位一週幾組</h2>
      <p className="mb-3 mt-0.5 text-xs leading-relaxed text-muted-foreground">
        研究常建議每個部位一週 {LOW}–{HIGH} 組（圖上有底色的那段）。只算動作的主要部位，熱身組不算。
      </p>
      <Segmented value={range} options={[...RANGES]} onChange={setRange} />
      <div className="mt-4 grid grid-cols-[2.5rem_minmax(0,1fr)] text-xs">
        <span />
        <span className="relative h-4 tabular-nums text-muted-foreground">
          {[LOW, HIGH].map((n) => (
            <span key={n} className="absolute -translate-x-1/2" style={{ left: pct(n) }}>
              {n}
            </span>
          ))}
        </span>
        {sets.map(({ m, n }) => (
          <div key={m} className="contents">
            <span className="flex h-7 items-center text-sm text-ink">{m}</span>
            <span className="relative flex h-7 items-center">
              <span
                className="absolute inset-y-0 border-x border-border bg-wash"
                style={{ left: pct(LOW), width: pct(HIGH - LOW) }}
              />
              <span className="relative h-3 rounded-r-[4px]" style={{ width: pct(n), background: MAIN }} />
              <span className={`relative pl-1.5 text-sm tabular-nums ${n ? "font-medium text-ink" : "text-muted-foreground"}`}>
                {n}
              </span>
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {total === 0
          ? range === "this"
            ? "這週還沒有重訓"
            : "這段時間沒有重訓"
          : short.length
            ? `不到 ${LOW} 組：${short.join("、")}`
            : `每個部位都有 ${LOW} 組以上`}
      </p>
    </section>
  );
}

/* ---------- 12 weeks ---------- */

const TRENDS: { value: keyof WeekStats; label: string; unit: string; format: (v: number) => string }[] = [
  { value: "volume", label: "訓練量", unit: " kg", format: (v) => Math.round(v).toLocaleString() },
  { value: "minutes", label: "時間", unit: " 分", format: (v) => Math.round(v).toLocaleString() },
  { value: "count", label: "次數", unit: " 次", format: (v) => String(Math.round(v * 10) / 10) },
  { value: "distance", label: "距離", unit: " km", format: (v) => String(Math.round(v * 10) / 10) },
];

function Trend() {
  const { sessions } = useFitness();
  const weeks = useMemo(() => {
    const start = weekStart(new Date());
    return Array.from({ length: 12 }, (_, i) => {
      const from = addDays(start, (i - 11) * 7);
      return { from, stats: statsBetween(sessions, toDateKey(from), toDateKey(addDays(from, 6))) };
    });
  }, [sessions]);
  const options = TRENDS.filter((t) => t.value === "count" || t.value === "minutes" || weeks.some((w) => w.stats[t.value] > 0));
  const [key, setKey] = useState<keyof WeekStats>("volume");
  const trend = options.find((t) => t.value === key) ?? options[0];
  return (
    <section className={CARD}>
      <h2 className="font-display mb-3 text-lg text-ink">近 12 週</h2>
      <Segmented value={trend.value} options={options} onChange={setKey} />
      <div className="mt-3">
        <WeekBars
          label={`近 12 週${trend.label}`}
          format={trend.format}
          data={weeks.map((w) => ({
            key: toDateKey(w.from),
            label: format(w.from, "M/d"),
            value: w.stats[trend.value],
            tip: `${trend.format(w.stats[trend.value])}${trend.unit}`,
          }))}
        />
      </div>
    </section>
  );
}

/* ---------- Exercises ---------- */

const FIRST = 8;

function Exercises() {
  const { exerciseById, history, usage } = useFitness();
  const detail = useSheet<string>();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const rows = useMemo(() => {
    const recent = toDateKey(addDays(new Date(), -90));
    return [...history]
      .flatMap(([id, past]) => {
        const ex = exerciseById.get(id);
        if (!ex) return [];
        const days = exerciseDays(past, ex);
        const metric = metricsFor(ex, days)[0];
        const values = days.map(metric.of).filter((v) => v > 0);
        return [{ ex, metric, values: values.slice(-12), last: past[0].date, score: past.filter((p) => p.date >= recent).length }];
      })
      .sort((a, b) => b.score - a.score || b.last.localeCompare(a.last));
  }, [history, exerciseById]);

  const found = useMemo(() => {
    if (!query) return rows;
    const byId = new Map(rows.map((r) => [r.ex.id, r]));
    return searchExercises(rows.map((r) => r.ex) as Exercise[], query, usage).flatMap((ex) => byId.get(ex.id) ?? []);
  }, [rows, query, usage]);
  const list = all || query ? found : found.slice(0, FIRST);

  return (
    <section className={CARD}>
      <h2 className="font-display mb-3 text-lg text-ink">每個動作的進步</h2>
      {rows.length > FIRST && <SearchBox placeholder="搜尋練過的動作" onQuery={setQuery} className="mb-1.5" />}
      <ul className="divide-y divide-border/60">
        {list.map(({ ex, metric, values, last }) => (
          <li key={ex.id}>
            <button
              type="button"
              onClick={() => detail.show(ex.id)}
              className={`flex min-h-14 w-full items-center gap-2.5 rounded-lg py-2 text-left outline-none focus-visible:bg-wash ${TAP}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-ink">{ex.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {ex.muscle}・{ago(last)}
                </span>
              </span>
              <Spark values={values} />
              <span className="w-[4.75rem] shrink-0 text-right">
                <span className="block truncate text-[15px] font-medium tabular-nums text-ink">
                  {values.length ? metric.format(values[values.length - 1]) : "–"}
                  <span className="text-xs font-normal text-muted-foreground">{values.length ? metric.unit : ""}</span>
                </span>
                <span className="block truncate text-xs text-muted-foreground">{NOW_LABEL[metric.key]}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      {query && list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">沒練過「{query}」</p>}
      {!all && !query && rows.length > FIRST && (
        <BigButton tone="plain" className="mt-2" onClick={() => setAll(true)}>
          看全部 {rows.length} 個動作
        </BigButton>
      )}
      <ExerciseDetail open={detail.open} exerciseId={detail.data} onClose={detail.hide} />
    </section>
  );
}

/** The latest value is shown here, not the best one, so the names differ from the tiles in the detail sheet. */
const NOW_LABEL: Record<string, string> = {
  one: "估計 1RM",
  reps: "最近一次",
  distance: "最近一次",
  minutes: "最近一次",
};

/* ---------- 16 weeks ---------- */

function Consistency() {
  const { sessions } = useFitness();
  const minutes = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) map.set(s.date, (map.get(s.date) ?? 0) + s.durationMin);
    return map;
  }, [sessions]);
  return (
    <section className={CARD}>
      <h2 className="font-display mb-3 text-lg text-ink">近 16 週哪幾天有動</h2>
      <ActivityGrid minutes={minutes} />
    </section>
  );
}
