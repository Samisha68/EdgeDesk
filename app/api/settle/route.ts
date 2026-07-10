import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { verifyStat, resolveLatest, type Comparison } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Settle every pending prediction by on-chain proof. A prediction becomes
// hit/miss ONLY when validateStat returns a definite boolean; otherwise it
// stays pending (e.g. the match hasn't resolved / no root yet).
async function settleAll() {
  const pending = (await pool.query(`select * from predictions where settle_state = 'pending'`)).rows;
  let hits = 0, misses = 0, voids = 0, stillPending = 0;

  for (const p of pending) {
    try {
      // Always read the match's real state: it decides whether a "no" is a MISS
      // (match over) or just "not yet" (still playing / not kicked off).
      const info = await resolveLatest(Number(p.fixture_id));
      if (info.voided) {
        await pool.query(`update predictions set settle_state='void', verified_at=now() where id=$1`, [p.id]);
        voids++; continue;
      }
      // Fixed seq (a specific point) wins; otherwise use the latest update.
      const seq: number | null = p.seq ?? info.seq;
      if (seq === null || seq === undefined) { stillPending++; continue; }
      const finished = info.finished;

      const r = await verifyStat({
        fixtureId: Number(p.fixture_id), seq, statKey: p.stat_key,
        threshold: p.threshold, comparison: p.comparison as Comparison,
      });

      if (r.proven === true) {
        // predicate already satisfied — HIT (safe: goals/cards/corners only increase)
        await pool.query(
          `update predictions set settle_state='hit', proven=true, on_chain_value=$1, proof_pda=$2, verified_at=now() where id=$3`,
          [r.value, r.pda, p.id],
        );
        hits++;
      } else if (r.proven === false && finished) {
        // not satisfied and the match is over — MISS
        await pool.query(
          `update predictions set settle_state='miss', proven=false, on_chain_value=$1, proof_pda=$2, verified_at=now() where id=$3`,
          [r.value, r.pda, p.id],
        );
        misses++;
      } else {
        stillPending++;  // not satisfied yet, match still going
      }
    } catch {
      stillPending++;
    }
  }
  return { settled: hits + misses, hits, misses, voids, stillPending };
}

export async function POST() {
  try {
    return NextResponse.json(await settleAll());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 200 });
  }
}
export const GET = POST;
