// The Edge engine: reads the current odds and makes its own calls.
// Pre-match, it calls the favored side to score (a settleable single-stat claim:
// that participant's full-match goals > 0). Deduped to one call per match+stat,
// so running every tick doesn't spam. seq is resolved at settle time, once the
// match has actually produced the stat on-chain.

import { createTxOddsClient } from "./txodds/client.js";
import { q } from "./db.js";

export async function generateCalls() {
  const client = createTxOddsClient();
  const fixtures = await client.worldCupFixtures();
  let made = 0;

  for (const f of fixtures) {
    const odds = await client.oddsFor(f.fixtureId);
    const latest = odds.slice().sort((a, b) => b.ts - a.ts)[0];
    if (!latest) continue;

    const favoredSide: "home" | "away" = latest.pHome >= latest.pAway ? "home" : "away";
    const favoredTeam = favoredSide === "home" ? f.home : f.away;
    // statKey 1 = Participant 1 goals, 2 = Participant 2 goals (period 0 = full match)
    const participant1 = f.participant1IsHome ? f.home : f.away;
    const statKey = favoredTeam === participant1 ? 1 : 2;
    const claim = `${favoredTeam} to score`;
    const id = String(f.fixtureId);

    const r = await q(
      `insert into predictions
         (match_id, fixture_id, maker, maker_label, seq, stat_key, period, threshold, comparison, claim_text)
       select $1, $2, 'algo', 'EdgeDesk Algo', null, $3, 0, 0, 'greaterThan', $4
       where not exists (
         select 1 from predictions where match_id = $1 and maker = 'algo' and stat_key = $3
       )`,
      [id, f.fixtureId, statKey, claim],
    );
    made += r.rowCount ?? 0;
  }
  return { made };
}
