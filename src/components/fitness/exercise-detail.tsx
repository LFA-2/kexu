"use client";

import { useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { TrendChart } from "@/components/fitness/charts";
import { ago } from "@/components/fitness/exercise-picker";
import { BigButton, Empty, Sheet, TAP } from "@/components/fitness/ui";
import { formatShortDate } from "@/lib/dates";
import { exerciseTag } from "@/lib/fitness";
import { bestDay, exerciseDays, metricsFor } from "@/lib/progress";
import { useFitness } from "@/store/fitness-store";
import { Pin } from "lucide-react";

const CHART_DAYS = 40;
const FIRST_ROWS = 8;

/** Everything known about one exercise: bests, trend, and every time it was done. */
export function ExerciseDetail({
  open,
  exerciseId,
  onClose,
}: {
  open: boolean;
  exerciseId: string | null;
  onClose: () => void;
}) {
  const { exerciseById, history } = useFitness();
  const ex = exerciseId ? exerciseById.get(exerciseId) : undefined;
  const times = exerciseId ? new Set(history.get(exerciseId)?.map((p) => p.sessionId)).size : 0;
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ex?.name ?? "已刪除的動作"}
      description={[exerciseTag(ex), times ? `練過 ${times} 次` : "還沒練過"].filter(Boolean).join("・")}
    >
      {exerciseId && <Body key={exerciseId} id={exerciseId} />}
    </Sheet>
  );
}

function Body({ id }: { id: string }) {
  const { exerciseById, history, prefs } = useFitness();
  const ex = exerciseById.get(id);
  const past = history.get(id);
  const days = useMemo(() => exerciseDays(past ?? [], ex), [past, ex]);
  const metrics = useMemo(() => metricsFor(ex, days), [ex, days]);
  const [key, setKey] = useState(metrics[0].key);
  const [all, setAll] = useState(false);
  const metric = metrics.find((m) => m.key === key) ?? metrics[0];
  const points = days
    .filter((d) => metric.of(d) > 0)
    .slice(-CHART_DAYS)
    .map((d) => ({ date: d.date, value: metric.of(d) }));
  const newest = [...days].reverse();
  const note = prefs?.[id]?.note;

  return (
    <div className="space-y-5">
      {note && (
        <p className="flex gap-2 rounded-xl bg-wash px-3 py-2.5 text-sm text-ink">
          <Pin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span className="whitespace-pre-wrap">{note}</span>
        </p>
      )}
      {days.length === 0 ? (
        <Empty>完成一次之後，這裡會有最佳紀錄和進步曲線。</Empty>
      ) : (
        <>
          <div className="flex gap-2">
            {metrics.map((m) => {
              const best = bestDay(m, days);
              return (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={m.key === metric.key}
                  onClick={() => setKey(m.key)}
                  className={`min-w-0 flex-1 rounded-2xl border px-2.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP} ${
                    m.key === metric.key ? "border-primary bg-card" : "border-transparent bg-wash"
                  }`}
                >
                  <span className="block truncate text-xs text-muted-foreground">{m.label}</span>
                  <span className="block truncate text-ink">
                    <span className="font-display text-xl">{best ? m.format(m.of(best)) : "–"}</span>
                    <span className="text-xs text-muted-foreground">{best && m.unit}</span>
                  </span>
                  <span className="block truncate text-xs tabular-nums text-muted-foreground">
                    {best ? format(parseISO(best.date), "yyyy/M/d") : ""}
                  </span>
                </button>
              );
            })}
          </div>
          {points.length > 1 ? (
            <div className="rounded-2xl bg-card p-3">
              <TrendChart
                points={points}
                format={metric.format}
                unit={metric.unit}
                lowerIsBetter={metric.lowerIsBetter}
                label={`${ex?.name ?? ""}${metric.label}`}
              />
            </div>
          ) : (
            <p className="text-center text-sm text-muted-foreground">再練一次就會有曲線</p>
          )}
          <section>
            <h3 className="font-display mb-1 text-base text-ink">過去的紀錄</h3>
            <ul className="divide-y divide-border/60">
              {(all ? newest : newest.slice(0, FIRST_ROWS)).map((d) => (
                <li key={d.date} className="flex gap-3 py-2.5 text-sm">
                  <span className="w-24 shrink-0 text-muted-foreground">
                    <span className="block tabular-nums text-ink">{formatShortDate(d.date)}</span>
                    <span className="text-xs">{ago(d.date)}</span>
                  </span>
                  <span className="min-w-0 flex-1 leading-relaxed tabular-nums text-ink">{d.text || "—"}</span>
                </li>
              ))}
            </ul>
            {!all && newest.length > FIRST_ROWS && (
              <BigButton tone="plain" className="mt-2" onClick={() => setAll(true)}>
                看全部 {newest.length} 次
              </BigButton>
            )}
          </section>
        </>
      )}
    </div>
  );
}
