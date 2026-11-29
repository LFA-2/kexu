/**
 * Expected remaining for 1A2B (4 digits, repeats allowed, scored like private.score_ab).
 *
 * For each turn: how many secrets were still possible, and how many the guess played
 * was expected to leave. A guess is judged by what it could be expected to rule out,
 * not by the answer it happened to get.
 *
 * Expected remaining for a guess g over candidates S (|S| = N):
 *   E(g) = Σ n_k² / N  over the answer groups k, where n_k secrets give answer k.
 * The 4A group counts as 0: guessing the secret leaves nothing to find.
 */

const N_ALL = 10000;
const DIGITS = new Uint8Array(N_ALL * 4);
for (let n = 0; n < N_ALL; n++) {
  DIGITS[n * 4] = Math.floor(n / 1000);
  DIGITS[n * 4 + 1] = Math.floor(n / 100) % 10;
  DIGITS[n * 4 + 2] = Math.floor(n / 10) % 10;
  DIGITS[n * 4 + 3] = n % 10;
}

/** COUNTS[n*10+d]: how many times digit d appears in n. */
const COUNTS = new Uint8Array(N_ALL * 10);
/** DISTINCT[n*5]: number of distinct digits in n, then those digits. */
const DISTINCT = new Uint8Array(N_ALL * 5);
for (let n = 0; n < N_ALL; n++) {
  let k = 0;
  for (let i = 0; i < 4; i++) {
    const d = DIGITS[n * 4 + i];
    if (COUNTS[n * 10 + d]++ === 0) DISTINCT[n * 5 + 1 + k++] = d;
  }
  DISTINCT[n * 5] = k;
}

const SOLVED = 4 * 5; // outcome code of 4A0B

/**
 * Outcome code a*5+b, matching the server. Digits in common (by multiplicity) minus the
 * exact matches gives B, which is the same as the server's "A excluded" rule.
 */
function outcome(secret: number, guess: number): number {
  const s = secret * 4;
  const g = guess * 4;
  const a =
    +(DIGITS[s] === DIGITS[g]) +
    +(DIGITS[s + 1] === DIGITS[g + 1]) +
    +(DIGITS[s + 2] === DIGITS[g + 2]) +
    +(DIGITS[s + 3] === DIGITS[g + 3]);
  let common = 0;
  const k = DISTINCT[guess * 5];
  for (let j = 1; j <= k; j++) {
    const d = DISTINCT[guess * 5 + j];
    const x = COUNTS[secret * 10 + d];
    const y = COUNTS[guess * 10 + d];
    common += x < y ? x : y;
  }
  return a * 5 + common - a;
}

export function scoreAb(secret: string, guess: string) {
  const code = outcome(Number(secret), Number(guess));
  return { a: Math.floor(code / 5), b: code % 5 };
}

export type Turn = { guess: string; a: number; b: number };

function candidatesAfter(history: Turn[]): number[] {
  let list = Array.from({ length: N_ALL }, (_, n) => n);
  for (const t of history) {
    const g = Number(t.guess);
    const code = t.a * 5 + t.b;
    list = list.filter((n) => outcome(n, g) === code);
  }
  return list;
}

const counts = new Uint32Array(25);
function expectedRemaining(guess: number, candidates: number[]): number {
  counts.fill(0);
  for (const s of candidates) counts[outcome(s, guess)]++;
  let sum = 0;
  for (let k = 0; k < 25; k++) if (k !== SOLVED) sum += counts[k] * counts[k];
  return sum / candidates.length;
}

export type TurnReview = {
  /** Secrets still possible before this guess. */
  before: number;
  /** Expected secrets left after the guess that was played. */
  played: number;
};

const cache = new Map<string, TurnReview | null>();

const turnKey = (history: Turn[], guess: string) =>
  `${history.map((t) => `${t.guess}${t.a}${t.b}`).join(",")}|${guess}`;

/** Expected remaining after playing `guess` given `history`. Null if the history is inconsistent. */
export function reviewTurn(history: Turn[], guess: string): TurnReview | null {
  const key = turnKey(history, guess);
  if (cache.has(key)) return cache.get(key)!;
  const candidates = candidatesAfter(history);
  const result =
    candidates.length === 0
      ? null
      : { before: candidates.length, played: expectedRemaining(Number(guess), candidates) };
  cache.set(key, result);
  return result;
}
