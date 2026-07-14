// Replay mode — re-streams a recorded match from JSON so the demo works even
// when no match is live during judging. Built out on Day 2.

import { readFile } from "node:fs/promises";
import type { NormEvent, NormMatch, NormOdds } from "./txodds/client.js";

export interface ReplayFixture {
  match: NormMatch;
  odds: NormOdds[]; // ordered by ts
  events: NormEvent[];
}

export async function loadFixture(path: string): Promise<ReplayFixture> {
  const raw = await readFile(path, "utf8");
  return JSON.parse(raw) as ReplayFixture;
}

/**
 * Yields odds snapshots in order. `speed` compresses wall-clock time
 * (e.g. 60 => one match-minute per second). Day-2 work wires this into ingest.
 */
export async function* streamFixture(
  fixture: ReplayFixture,
  speed = 60,
): AsyncGenerator<NormOdds> {
  const sorted = [...fixture.odds].sort((a, b) => a.ts - b.ts);
  let prev = sorted[0]?.ts ?? 0;
  for (const o of sorted) {
    const waitMs = Math.max(0, (o.ts - prev) / speed);
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    prev = o.ts;
    yield o;
  }
}
