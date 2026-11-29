"use client";

import { useMemo } from "react";
import { reviewTurn, type Turn, type TurnReview } from "@/lib/ab-solver";

const plain = (t: Turn): Turn => ({ guess: t.guess, a: t.a, b: t.b });

/** Expected remaining after each turn. Null if that turn's history is inconsistent. */
export function useAbReviews(turns: Turn[]): (TurnReview | null)[] {
  const signature = turns.map((t) => `${t.guess}${t.a}${t.b}`).join(";");
  return useMemo(() => {
    const list = turns.map(plain);
    return list.map((t, i) => reviewTurn(list.slice(0, i), t.guess));
    // `turns` is described fully by the signature.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}
