/** What the number pad has typed so far. null = nothing yet, so the first key replaces the old value. */
export type PadText = string | null;

export type PadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "back";

/** Result of one key press; digits past the limits are ignored. */
export function typeKey(text: PadText, key: PadKey, { decimals = false, max = 999 } = {}): string {
  const cur = text ?? "";
  if (key === "back") return text === null ? "" : cur.slice(0, -1);
  if (key === ".") return !decimals || cur.includes(".") ? cur : `${cur || "0"}.`;
  const next = cur === "0" ? key : cur + key;
  if ((next.split(".")[1]?.length ?? 0) > 2 || Number(next) > max) return cur;
  return next;
}

export const padValue = (text: string) => {
  const n = Number(text);
  return Number.isFinite(n) ? n : 0;
};

/** One press of ±, never below zero. An unloaded barbell starts from the bar itself. */
export function stepValue(value: number, delta: number, from = 0) {
  if (value === 0 && delta > 0 && from > 0) return from;
  return Math.max(0, Math.round((value + delta) * 100) / 100);
}
