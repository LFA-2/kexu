"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { BigButton, ScreenBar, Segmented, Sheet, Stepper, TAP, Toggle } from "@/components/fitness/ui";
import { formatShortDate, toDateKey } from "@/lib/dates";
import {
  formatEntry,
  formatKg,
  formatSet,
  formatVolume,
  sessionCardio,
  sessionSets,
  sessionVolume,
  type Routine,
  type Session,
} from "@/lib/fitness";
import {
  changedRoutines,
  draftProgress,
  finishDraft,
  itemsFromEntries,
  type Draft,
  type DraftAction,
  type SessionRecord,
} from "@/lib/workout";
import { useFitness } from "@/store/fitness-store";
import { Check, Trophy } from "lucide-react";

/** Stored as 1–10; five steps are enough to choose from. */
const EFFORT: [number, string][] = [
  [2, "很輕鬆"],
  [4, "輕鬆"],
  [6, "剛好"],
  [8, "很累"],
  [10, "極限"],
];

export type MenuUpdate = { routine?: Routine; name: string; items: Routine["items"] };

export function FinishSheet({
  open,
  live,
  isNew,
  draft,
  act,
  onClose,
  onSave,
  onDiscard,
}: {
  open: boolean;
  live: boolean;
  /** Not saved before (a finished workout being corrected is not new) */
  isNew: boolean;
  draft: Draft;
  act: (a: DraftAction) => void;
  onClose: () => void;
  onSave: (session: Session, menus: MenuUpdate[]) => void;
  onDiscard: () => void;
}) {
  const { routines } = useFitness();
  const [keep, setKeep] = useState(!live);
  const [update, setUpdate] = useState<string[]>([]);
  const [saveAs, setSaveAs] = useState(false);
  const [details, setDetails] = useState(!live);
  const p = draftProgress(draft);
  const undone = p.total - p.done;
  const changed = isNew ? changedRoutines(draft, routines) : [];
  const own = isNew && draft.entries.length > 0 && !draft.entries.some((e) => e.from);
  const session = finishDraft(draft, keep, routines);
  const nothing = session.entries.length === 0;
  const effort = draft.rpe ? Math.ceil(draft.rpe / 2) * 2 : 0;

  function save() {
    const menus: MenuUpdate[] = changed
      .filter((r) => update.includes(r.id))
      .map((r) => ({
        routine: r,
        name: r.name,
        items: itemsFromEntries(draft.entries.filter((e) => e.from === r.id), r.items),
      }));
    if (own && saveAs) menus.push({ name: session.title, items: itemsFromEntries(draft.entries) });
    onSave(session, menus);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={live ? "結束訓練" : isNew ? "儲存這次訓練" : "儲存修改"}
      description={
        nothing
          ? undefined
          : [`${draft.durationMin} 分`, sessionSets(session) ? `${sessionSets(session)} 組` : "", sessionVolume(session) ? formatVolume(sessionVolume(session)) : ""]
              .filter(Boolean)
              .join("・")
      }
      footer={
        <div className="space-y-2">
          <BigButton disabled={nothing} onClick={save}>
            <Check />
            {nothing ? "還沒有完成任何一組" : "儲存"}
          </BigButton>
          {live && nothing && (
            <BigButton tone="danger" onClick={onDiscard}>
              放棄這次訓練
            </BigButton>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {undone > 0 && (
          <div>
            <p className="mb-2 text-sm text-ink">還有 {undone} 組沒打勾</p>
            <Segmented
              value={keep ? "keep" : "drop"}
              onChange={(v) => setKeep(v === "keep")}
              options={[
                { value: "drop", label: "不算進去" },
                { value: "keep", label: "其實都做了" },
              ]}
            />
          </div>
        )}

        <div>
          <p className="mb-2 text-sm text-muted-foreground">這次感覺（可以不選）</p>
          <div className="grid grid-cols-5 gap-1.5">
            {EFFORT.map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={effort === v}
                onClick={() => act({ t: "meta", patch: { rpe: effort === v ? undefined : v } })}
                className={`h-11 rounded-xl text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP} ${
                  effort === v ? "bg-chip font-medium text-chip-foreground" : "bg-wash text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={draft.note}
          onChange={(e) => act({ t: "meta", patch: { note: e.target.value } })}
          rows={2}
          maxLength={500}
          placeholder="筆記，例如：左肩有點緊"
          aria-label="筆記"
          className="w-full rounded-xl border border-border bg-card px-3.5 py-2.5 text-base text-ink outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        />

        {(changed.length > 0 || own) && (
          <div className="divide-y divide-border/60 rounded-2xl bg-wash px-3.5">
            {changed.map((r) => (
              <Toggle
                key={r.id}
                checked={update.includes(r.id)}
                onChange={(on) => setUpdate((xs) => (on ? [...xs, r.id] : xs.filter((x) => x !== r.id)))}
                label={`把改動存回「${r.name}」`}
                hint="今天的動作、順序或組數和菜單不一樣"
              />
            ))}
            {own && <Toggle checked={saveAs} onChange={setSaveAs} label="存成新菜單" hint="下次可以直接開始" />}
          </div>
        )}

        {details ? (
          <div className="space-y-3 border-t border-border/60 pt-4">
            <label className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-sm text-muted-foreground">名稱</span>
              <input
                value={draft.title}
                onChange={(e) => act({ t: "meta", patch: { title: e.target.value } })}
                maxLength={60}
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </label>
            <label className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-sm text-muted-foreground">日期</span>
              <input
                type="date"
                value={draft.date}
                max={toDateKey(new Date())}
                onChange={(e) => e.target.value && act({ t: "meta", patch: { date: e.target.value } })}
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-3 text-base text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            </label>
            <div className="flex items-center gap-3">
              <span className="w-12 shrink-0 text-sm text-muted-foreground">時間</span>
              <Stepper
                label="訓練時間"
                value={String(draft.durationMin)}
                unit="分"
                onMinus={() => act({ t: "meta", patch: { durationMin: Math.max(5, Math.ceil(draft.durationMin / 5) * 5 - 5) } })}
                onPlus={() => act({ t: "meta", patch: { durationMin: Math.floor(draft.durationMin / 5) * 5 + 5 } })}
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setDetails(true)}
            className={`flex min-h-11 w-full items-center justify-between gap-3 border-t border-border/60 pt-3 text-left text-sm text-muted-foreground outline-none ${TAP}`}
          >
            <span className="min-w-0 truncate">
              {session.title}・{formatShortDate(draft.date)}・{draft.durationMin} 分
            </span>
            <span className="shrink-0 text-primary">修改</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}

/** Shown once after saving. */
export function Summary({
  session,
  records,
  before,
  weekCount,
  onClose,
}: {
  session: Session;
  records: SessionRecord[];
  /** Last time the same menu was trained */
  before: Session | null;
  weekCount: number;
  onClose: () => void;
}) {
  const { exerciseById } = useFitness();
  const volume = sessionVolume(session);
  const cardio = sessionCardio(session);
  const sets = sessionSets(session);
  const beforeVolume = before ? sessionVolume(before) : 0;
  const diff = beforeVolume > 0 && volume > 0 ? Math.round((volume / beforeVolume - 1) * 100) : null;
  const tiles = [
    { label: "時間", value: String(session.durationMin), unit: "分" },
    ...(sets ? [{ label: "組數", value: String(sets), unit: "組" }] : []),
    ...(volume ? [{ label: "訓練量", value: Math.round(volume).toLocaleString(), unit: "kg" }] : []),
    ...(cardio.distance ? [{ label: "距離", value: formatKg(cardio.distance), unit: "km" }] : []),
  ];
  return (
    <>
      <ScreenBar title="" onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-8">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-accent text-primary">
          {records.length > 0 ? <Trophy className="size-8" /> : <Check className="size-9 stroke-[2.5]" />}
        </div>
        <h2 className="font-display mt-4 text-center text-3xl text-ink">練完了</h2>
        <p className="mt-1.5 text-center text-sm text-muted-foreground">
          {session.title}・{formatShortDate(session.date)}・本週第 {weekCount} 次
        </p>

        <div className="mt-7 flex gap-2">
          {tiles.map((t) => (
            <div key={t.label} className="min-w-0 flex-1 rounded-2xl bg-card px-2 py-3 text-center">
              <p className="text-xs text-muted-foreground">{t.label}</p>
              <p className="mt-0.5 truncate text-ink">
                <span className="font-display text-2xl">{t.value}</span>
                <span className="ml-0.5 text-xs text-muted-foreground">{t.unit}</span>
              </p>
            </div>
          ))}
        </div>
        {diff !== null && before && (
          <p className="mt-3 text-center text-sm text-muted-foreground">
            訓練量比上次（{format(parseISO(before.date), "M/d")}）
            <span className="font-medium text-ink">{diff === 0 ? "一樣" : diff > 0 ? `多 ${diff}%` : `少 ${-diff}%`}</span>
          </p>
        )}

        {records.length > 0 && (
          <section className="mt-7">
            <h3 className="font-display mb-2 text-lg text-ink">{records.length} 個新紀錄</h3>
            <ul className="divide-y divide-border/60 rounded-2xl bg-card px-4">
              {records.map((r) => {
                const ex = exerciseById.get(r.exerciseId);
                return (
                  <li key={r.exerciseId} className="flex items-center gap-3 py-3">
                    <Trophy className="size-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{ex?.name ?? "動作"}</span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[15px] font-medium tabular-nums text-ink">
                        {r.set ? formatSet(r.set, ex) : `${formatKg(r.distance ?? 0)} km`}
                      </span>
                      <span className="block text-xs text-muted-foreground">{r.kind}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="mt-7">
          <h3 className="font-display mb-2 text-lg text-ink">做了什麼</h3>
          <ul className="divide-y divide-border/60 rounded-2xl bg-card px-4">
            {session.entries.map((e, i) => {
              const ex = exerciseById.get(e.exerciseId);
              return (
                <li key={i} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="min-w-0 truncate text-[15px] text-ink">{ex?.name ?? "動作"}</span>
                  <span className="max-w-[60%] shrink-0 text-right text-sm tabular-nums text-muted-foreground">
                    {formatEntry(e, ex) || "只有熱身"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
      <div className="shrink-0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
        <BigButton onClick={onClose}>好</BigButton>
      </div>
    </>
  );
}
