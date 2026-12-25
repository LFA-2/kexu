"use client";

import { BigButton } from "@/components/fitness/ui";
import { RoutineChooser } from "@/components/fitness/workout/menus";
import { useWorkout } from "@/components/fitness/workout/provider";
import { formatShortDate } from "@/lib/dates";

/** Write down a workout from an earlier day: which menu was it? */
export function RecordSheet({ open, date, onClose }: { open: boolean; date: string | null; onClose: () => void }) {
  const workout = useWorkout();
  return (
    <RoutineChooser
      open={open}
      title={`補記 ${date ? formatShortDate(date) : ""}`}
      description="那天練了哪一份？"
      onClose={onClose}
      onPick={(r) => date && workout.record(date, [r])}
      footer={
        <BigButton
          tone="plain"
          onClick={() => {
            onClose();
            if (date) workout.record(date, []);
          }}
        >
          都不是，自己加動作
        </BigButton>
      }
    />
  );
}
