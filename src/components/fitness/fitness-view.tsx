"use client";

import { Fragment, useState } from "react";
import { BodyView } from "@/components/fitness/body-view";
import { useToday } from "@/components/fitness/clock";
import { InsightsView } from "@/components/fitness/insights-view";
import { LogView } from "@/components/fitness/log-view";
import { RoutineEditor, type EditorSeed } from "@/components/fitness/routine-editor";
import { SessionDetail } from "@/components/fitness/session-detail";
import { TrainView } from "@/components/fitness/train-view";
import { TAP, useSheet } from "@/components/fitness/ui";

const TABS = [
  { id: "train", label: "訓練" },
  { id: "log", label: "紀錄" },
  { id: "insights", label: "分析" },
  { id: "body", label: "身體" },
] as const;

export function FitnessView() {
  const today = useToday();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("train");
  const editor = useSheet<{ seed: EditorSeed; n: number }>();
  const session = useSheet<string>();
  const edit = (seed: EditorSeed) => editor.show({ seed, n: (editor.data?.n ?? 0) + 1 });

  return (
    <div className="space-y-4">
      <nav aria-label="運動導覽" className="flex rounded-2xl border border-border/70 bg-card p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => setTab(t.id)}
            className={`h-10 flex-1 rounded-xl text-[15px] outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${TAP} ${
              tab === t.id ? "bg-chip font-medium text-chip-foreground" : "text-muted-foreground hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {/* Phones keep the app open for days. A new day starts these over, so 今天 is never yesterday. */}
      <Fragment key={today}>
        {tab === "train" && <TrainView onSession={session.show} onEditor={edit} />}
        {tab === "log" && <LogView onSession={session.show} />}
        {tab === "insights" && <InsightsView />}
        {tab === "body" && <BodyView />}
      </Fragment>

      <RoutineEditor key={editor.data?.n ?? 0} open={editor.open} seed={editor.data?.seed ?? null} onClose={editor.hide} />
      <SessionDetail open={session.open} id={session.data} onClose={session.hide} onSaveAsMenu={edit} />
    </div>
  );
}
