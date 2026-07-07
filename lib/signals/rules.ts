// Signal engine — seed of the settleable (directional) rules.
// Pure functions over an odds series; the worker will call these on each new
// snapshot in later days. Kept minimal for Day 1; full ruleset lands Day 5.

import type { OddsPoint, Outcome } from "../types";

export interface RuleHit {
  rule: string;
  outcome: Outcome; // call_outcome for settlement
  deltaPp: number; // magnitude in percentage points
  atMinute: number;
}

function probFor(p: OddsPoint, o: Outcome): number {
  return o === "home" ? p.pHome : o === "draw" ? p.pDraw : p.pAway;
}

/** Rule 1 — Rapid Move: |Δp| >= threshold within a short window. */
export function rapidMove(
  series: OddsPoint[],
  windowMs = 90_000,
  thresholdPp = 8,
): RuleHit | null {
  if (series.length < 2) return null;
  const last = series[series.length - 1];
  // find the earliest point still inside the window
  let base = series[series.length - 2];
  for (let i = series.length - 2; i >= 0; i--) {
    if (last.t - series[i].t <= windowMs) base = series[i];
    else break;
  }
  const outcomes: Outcome[] = ["home", "draw", "away"];
  let best: RuleHit | null = null;
  for (const o of outcomes) {
    const deltaPp = (probFor(last, o) - probFor(base, o)) * 100;
    if (deltaPp >= thresholdPp && (!best || deltaPp > best.deltaPp)) {
      best = { rule: "rapid_move", outcome: o, deltaPp: +deltaPp.toFixed(1), atMinute: last.minute };
    }
  }
  return best;
}

/** Rule 6 — Trend Confirmation: N consecutive same-direction ticks for an outcome. */
export function trendConfirmation(
  series: OddsPoint[],
  ticks = 4,
): RuleHit | null {
  if (series.length < ticks + 1) return null;
  const window = series.slice(-(ticks + 1));
  const outcomes: Outcome[] = ["home", "draw", "away"];
  for (const o of outcomes) {
    let up = true;
    for (let i = 1; i < window.length; i++) {
      if (probFor(window[i], o) <= probFor(window[i - 1], o)) { up = false; break; }
    }
    if (up) {
      const deltaPp = (probFor(window[window.length - 1], o) - probFor(window[0], o)) * 100;
      return { rule: "trend_confirmation", outcome: o, deltaPp: +deltaPp.toFixed(1), atMinute: window[window.length - 1].minute };
    }
  }
  return null;
}
