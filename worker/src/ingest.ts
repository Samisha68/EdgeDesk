// Ingest: pull World Cup fixtures + 1X2 StablePrice odds from TxLINE and persist.
// Idempotent: matches upsert on id; odds insert one point per distinct ts.

import { createTxOddsClient } from "./txodds/client.js";
import { q } from "./db.js";

function code(name: string): string {
  return name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
}

export async function ingestOnce() {
  const client = createTxOddsClient();
  const fixtures = await client.worldCupFixtures();
  let matches = 0;
  let oddsPts = 0;

  for (const f of fixtures) {
    const id = String(f.fixtureId);
    const home = f.participant1IsHome ? f.home : f.away;
    const away = f.participant1IsHome ? f.away : f.home;
    const odds = await client.oddsFor(f.fixtureId);
    const latest = odds.slice().sort((a, b) => b.ts - a.ts)[0];
    const status = latest?.inRunning ? "live" : "scheduled";

    await q(
      `insert into matches (id, home_team, away_team, competition, kickoff, status, minute, home_score, away_score, participant1_is_home, updated_at)
       values ($1,$2,$3,$4,to_timestamp($5/1000.0),$6,0,0,0,$7,now())
       on conflict (id) do update set home_team=excluded.home_team, away_team=excluded.away_team,
         competition=excluded.competition, kickoff=excluded.kickoff, status=excluded.status,
         participant1_is_home=excluded.participant1_is_home, updated_at=now()`,
      [id, home, away, f.competition, f.startTime, status, f.participant1IsHome],
    );
    matches++;

    if (latest) {
      const r = await q(
        `insert into odds_snapshots (match_id, book, market, ts, minute, home, draw, away, p_home, p_draw, p_away, overround)
         select $1,'stableprice','1x2',to_timestamp($2/1000.0),0,$3,$4,$5,$6,$7,$8,0
         where not exists (
           select 1 from odds_snapshots
           where match_id=$1 and market='1x2' and ts=to_timestamp($2/1000.0)
         )`,
        [id, latest.ts, latest.decHome, latest.decDraw, latest.decAway, latest.pHome, latest.pDraw, latest.pAway],
      );
      oddsPts += r.rowCount ?? 0;
    }
  }
  return { fixtures: fixtures.length, matches, oddsPts };
}

// codes are derived at read time in the API too; exported for reuse/tests
export { code };
