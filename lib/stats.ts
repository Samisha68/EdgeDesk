// TxLINE soccer stat-key dictionary. key = period*1000 + baseKey.
// Base keys 1-8 (full match); period multipliers add the half/ET/pens.

export const BASE_STAT: Record<number, { metric: string; participant: 1 | 2 }> = {
  1: { metric: "goals", participant: 1 },
  2: { metric: "goals", participant: 2 },
  3: { metric: "yellow cards", participant: 1 },
  4: { metric: "yellow cards", participant: 2 },
  5: { metric: "red cards", participant: 1 },
  6: { metric: "red cards", participant: 2 },
  7: { metric: "corners", participant: 1 },
  8: { metric: "corners", participant: 2 },
};

export const PERIOD_LABEL: Record<number, string> = {
  0: "full match",
  1: "first half",
  2: "second half",
  3: "extra time 1",
  4: "extra time 2",
  5: "penalties",
};

export function decodeStatKey(key: number) {
  const base = key % 1000;
  const period = Math.floor(key / 1000);
  const b = BASE_STAT[base];
  return {
    base,
    period,
    metric: b?.metric ?? `stat ${base}`,
    participant: b?.participant ?? 1,
    periodLabel: PERIOD_LABEL[period] ?? `period ${period}`,
  };
}

const SYM: Record<string, string> = { greaterThan: ">", lessThan: "<", equalTo: "=" };

/** Human claim, e.g. "France first-half goals > 0". */
export function claimText(
  key: number,
  threshold: number,
  comparison: string,
  home?: string,
  away?: string,
): string {
  const d = decodeStatKey(key);
  const team = d.participant === 1 ? home : away;
  const who = team ?? `Participant ${d.participant}`;
  return `${who} ${d.periodLabel} ${d.metric} ${SYM[comparison] ?? comparison} ${threshold}`;
}
