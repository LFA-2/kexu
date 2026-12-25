"use client";

import { useNow } from "@/components/fitness/clock";
import { TAP } from "@/components/fitness/ui";
import { formatClock } from "@/lib/fitness";
import { draftProgress, type Draft } from "@/lib/workout";
import { ChevronUp } from "lucide-react";

/** The running workout while you look at something else. Sits next to the ＋ button. */
export function MiniBar({ draft, onOpen }: { draft: Draft; onOpen: () => void }) {
  const p = draftProgress(draft);
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`fixed bottom-[calc(4.25rem+env(safe-area-inset-bottom))] left-4 right-[5.25rem] z-40 flex h-14 items-center gap-3 rounded-2xl bg-chip px-4 text-left text-chip-foreground shadow-lg outline-none transition-[scale] active:scale-[0.98] focus-visible:ring-3 focus-visible:ring-ring/50 sm:bottom-6 sm:left-1/2 sm:right-auto sm:w-96 sm:-translate-x-1/2 ${TAP}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{draft.title}</span>
        <span className="block truncate text-xs tabular-nums opacity-80">
          <Elapsed since={draft.startedAt} />
          ・{p.done}/{p.total} 組
        </span>
      </span>
      {draft.rest && <RestLeft endsAt={draft.rest.endsAt} />}
      <ChevronUp className="size-5 shrink-0" />
    </button>
  );
}

/** Time since the workout began; one left over from another day shows when that was. */
export function Elapsed({ since }: { since: string }) {
  const now = useNow();
  const start = new Date(since);
  const sec = (now - start.getTime()) / 1000;
  if (sec > 8 * 3600) return <>{`${start.getMonth() + 1}/${start.getDate()} 開始`}</>;
  return <>{formatClock(sec)}</>;
}

function RestLeft({ endsAt }: { endsAt: number }) {
  const now = useNow();
  const left = (endsAt - now) / 1000;
  return (
    <span className="shrink-0 text-right">
      <span className="block text-xl font-medium leading-none tabular-nums">
        {left > 0 ? formatClock(Math.ceil(left)) : `+${formatClock(-left)}`}
      </span>
      <span className="text-[11px] opacity-80">{left > 0 ? "休息" : "休息夠了"}</span>
    </span>
  );
}
