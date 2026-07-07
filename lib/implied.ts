// Implied probability helpers.

/** Raw implied probability from decimal odds. */
export function impliedFromDecimal(decimal: number): number {
  return decimal > 0 ? 1 / decimal : 0;
}

/** Bookmaker margin (overround): sum of raw implied probs minus 1. */
export function overround(raw: number[]): number {
  return raw.reduce((a, b) => a + b, 0) - 1;
}

/** De-vig a set of raw implied probs by normalizing to sum = 1. */
export function deVig(raw: number[]): number[] {
  const sum = raw.reduce((a, b) => a + b, 0);
  if (sum <= 0) return raw.map(() => 0);
  return raw.map((p) => p / sum);
}

/** Format a 0..1 probability as a percentage string. */
export function pct(p: number, digits = 0): string {
  return `${(p * 100).toFixed(digits)}%`;
}

/** Probability as integer basis points — used in the canonical hash payload. */
export function toBps(p: number): number {
  return Math.round(p * 10000);
}
