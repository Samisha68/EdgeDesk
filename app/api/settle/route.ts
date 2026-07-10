import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { verifyStat, type Comparison } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Settle every pending prediction by on-chain proof. A prediction becomes
// hit/miss ONLY when validateStat returns a definite boolean; otherwise it
// stays pending (e.g. the match hasn't resolved / no root yet).
async function settleAll() {
  const pending = (await pool.query(`select * from predictions where settle_state = 'pending'`)).rows;
  let hits = 0, misses = 0, stillPending = 0;

  for (const p of pending) {
    // Engine calls have no settling sequence until the match produces the stat.
    if (p.seq === null || p.seq === undefined) { stillPending++; continue; }
    try {
      const r = await verifyStat({
        fixtureId: Number(p.fixture_id),
        seq: p.seq,
        statKey: p.stat_key,
        threshold: p.threshold,
        comparison: p.comparison as Comparison,
      });
      if (r.proven === null) { stillPending++; continue; }
      const state = r.proven ? "hit" : "miss";
      await pool.query(
        `update predictions set settle_state=$1, proven=$2, on_chain_value=$3, proof_pda=$4, verified_at=now() where id=$5`,
        [state, r.proven, r.value, r.pda, p.id],
      );
      r.proven ? hits++ : misses++;
    } catch {
      stillPending++;
    }
  }
  return { settled: hits + misses, hits, misses, stillPending };
}

export async function POST() {
  try {
    return NextResponse.json(await settleAll());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 200 });
  }
}
export const GET = POST;
