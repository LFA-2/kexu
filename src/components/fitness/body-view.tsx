"use client";

import { useMemo, useState } from "react";
import { format, parseISO, subDays } from "date-fns";
import { TrendChart } from "@/components/fitness/charts";
import { BigButton, Chip, Empty, NumberPad, Segmented, Sheet, TAP, useSheet } from "@/components/fitness/ui";
import { formatShortDate, toDateKey } from "@/lib/dates";
import { formatKg } from "@/lib/fitness";
import { padValue, stepValue, typeKey, type PadText } from "@/lib/keypad";
import { useFitness } from "@/store/fitness-store";
import { ChevronRight, Plus, Trash2 } from "lucide-react";

const RANGES = [
  { value: 30, label: "30 天" },
  { value: 90, label: "90 天" },
  { value: 365, label: "1 年" },
];
const FIRST = 10;
const one = (v: number) => v.toFixed(1);

export function BodyView() {
  const { body, readOnly } = useFitness();
  const sheet = useSheet<string>();
  const [range, setRange] = useState(90);
  const [all, setAll] = useState(false);
  const today = toDateKey(new Date());

  /** Oldest first */
  const logs = useMemo(
    () =>
      Object.entries(body)
        .filter(([, v]) => v.weight || v.fat)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, v]) => ({ date, ...v })),
    [body],
  );
  const from = toDateKey(subDays(new Date(), range - 1));
  const within = logs.filter((l) => l.date >= from);
  const weights = within.flatMap((l) => (l.weight ? [{ date: l.date, value: l.weight }] : []));
  const fats = within.flatMap((l) => (l.fat ? [{ date: l.date, value: l.fat }] : []));
  const latest = logs.findLast((l) => l.weight);
  const change = weights.length > 1 ? weights[weights.length - 1].value - weights[0].value : null;
  const newest = [...logs].reverse();

  return (
    <div className="space-y-5">
      <section className="flex items-center gap-4 rounded-2xl border border-border/70 bg-card p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{latest ? `體重・${formatShortDate(latest.date)}` : "體重"}</p>
          <p className="text-ink">
            <span className="font-display text-4xl">{latest ? formatKg(latest.weight!) : "–"}</span>
            <span className="ml-1 text-sm text-muted-foreground">kg</span>
          </p>
        </div>
        {!readOnly && (
          <BigButton className="w-auto px-5" onClick={() => sheet.show(today)}>
            <Plus />
            {body[today] ? "改今天的" : "記今天"}
          </BigButton>
        )}
      </section>

      {logs.length === 0 ? (
        <Empty>{readOnly ? "還沒有體重紀錄" : "每天同一個時間量，曲線比較準"}</Empty>
      ) : (
        <>
          <section className="rounded-2xl border border-border/70 bg-card p-4">
            <Segmented value={range} options={RANGES} onChange={setRange} />
            <div className="mb-1 mt-4 flex items-baseline justify-between gap-3">
              <h2 className="font-display text-lg text-ink">體重</h2>
              {change !== null && (
                <p className="text-sm tabular-nums text-muted-foreground">
                  這段時間 {change > 0 ? "+" : change < 0 ? "−" : ""}
                  {one(Math.abs(change))} kg
                </p>
              )}
            </div>
            <TrendChart points={weights} from={from} to={today} format={one} unit=" kg" label="體重" />
            {fats.length > 0 && (
              <>
                <h2 className="font-display mb-1 mt-5 text-lg text-ink">體脂</h2>
                <TrendChart points={fats} from={from} to={today} format={one} unit="%" label="體脂" height={150} />
              </>
            )}
          </section>

          <section>
            <h2 className="font-display mb-2 text-lg text-ink">紀錄</h2>
            <ul className="divide-y divide-border/60 rounded-2xl border border-border/70 bg-card">
              {(all ? newest : newest.slice(0, FIRST)).map((l) => (
                <li key={l.date}>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => sheet.show(l.date)}
                    className={`flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-left text-[15px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
                  >
                    <span className="min-w-0 flex-1 text-muted-foreground">{formatShortDate(l.date)}</span>
                    {l.fat && <span className="text-sm text-muted-foreground">{formatKg(l.fat)}%</span>}
                    <span className="w-20 text-right font-medium text-ink">{l.weight ? `${formatKg(l.weight)} kg` : "–"}</span>
                    {!readOnly && <ChevronRight className="size-4 text-muted-foreground" />}
                  </button>
                </li>
              ))}
            </ul>
            {!all && newest.length > FIRST && (
              <BigButton tone="plain" className="mt-2" onClick={() => setAll(true)}>
                看全部 {newest.length} 筆
              </BigButton>
            )}
          </section>
        </>
      )}

      <Sheet open={sheet.open} onClose={sheet.hide} title="體重和體脂">
        {sheet.data && <Entry key={sheet.data} first={sheet.data} lastWeight={latest?.weight} onDone={sheet.hide} />}
      </Sheet>
    </div>
  );
}

type Field = "weight" | "fat";
const LIMIT = { weight: 400, fat: 75 };

function Entry({ first, lastWeight, onDone }: { first: string; lastWeight: number | undefined; onDone: () => void }) {
  const { body, setBody } = useFitness();
  const today = toDateKey(new Date());
  const yesterday = toDateKey(subDays(new Date(), 1));
  const [date, setDate] = useState(first);
  const [value, setValue] = useState<Record<Field, number>>({
    weight: body[first]?.weight ?? lastWeight ?? 60,
    fat: body[first]?.fat ?? 0,
  });
  const [field, setField] = useState<Field>("weight");
  const [text, setText] = useState<PadText>(null);
  const saved = body[date];

  function pick(next: string) {
    setDate(next);
    setText(null);
    setValue({ weight: body[next]?.weight ?? lastWeight ?? 60, fat: body[next]?.fat ?? 0 });
  }
  const change = (v: number) => setValue((x) => ({ ...x, [field]: Math.min(LIMIT[field], v) }));

  function save() {
    setBody(date, {
      ...(value.weight > 0 ? { weight: value.weight } : {}),
      ...(value.fat > 0 ? { fat: value.fat } : {}),
    });
    onDone();
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <Chip active={date === today} onClick={() => pick(today)}>
          今天
        </Chip>
        <Chip active={date === yesterday} onClick={() => pick(yesterday)}>
          昨天
        </Chip>
        <input
          type="date"
          aria-label="日期"
          value={date}
          max={today}
          onChange={(e) => e.target.value && pick(e.target.value)}
          className={`h-9 min-w-0 flex-1 rounded-full border px-3.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${
            date !== today && date !== yesterday ? "border-chip bg-card text-ink" : "border-border bg-card text-muted-foreground"
          }`}
        />
        {saved && (
          <button
            type="button"
            aria-label={`刪除 ${format(parseISO(date), "M/d")} 的紀錄`}
            onClick={() => {
              setBody(date, null);
              onDone();
            }}
            className={`flex size-11 shrink-0 items-center justify-center rounded-full text-destructive outline-none active:bg-wash focus-visible:ring-2 focus-visible:ring-ring/50 ${TAP}`}
          >
            <Trash2 className="size-5" />
          </button>
        )}
      </div>
      <NumberPad
        tabs={[
          { key: "weight", label: "體重", unit: "kg", text: field === "weight" && text !== null ? text : formatKg(value.weight) },
          { key: "fat", label: "體脂（可不填）", unit: "%", text: field === "fat" && text !== null ? text : value.fat ? formatKg(value.fat) : "" },
        ]}
        active={field}
        onTab={(k) => {
          setField(k as Field);
          setText(null);
        }}
        decimals
        onKey={(key) => {
          const next = typeKey(text, key, { decimals: true, max: LIMIT[field] });
          setText(next);
          change(padValue(next));
        }}
        step={0.1}
        onStep={(dir) => {
          setText(null);
          change(stepValue(value[field], dir * 0.1));
        }}
        last={field === "weight" && lastWeight ? formatKg(lastWeight) : undefined}
        onLast={
          field === "weight" && lastWeight
            ? () => {
                setText(null);
                change(lastWeight);
              }
            : undefined
        }
        next={{ label: "儲存", done: true, disabled: value.weight <= 0 && value.fat <= 0, onPress: save }}
      />
    </>
  );
}
