// EdgeDesk worker — entry point (skeleton).
//
// Day 2:  ingest loop (poll TxODDS or replay) -> normalize -> persist snapshots
// Day 5:  run signal engine on each new snapshot -> persist signals
// Day 6:  attest calls on Solana (canonical hash, confirmation gate)
// Day 7:  settle calls on match resolution (state machine, idempotent)
//
// Crash-safety note (from review): rolling windows must rehydrate from
// odds_snapshots on boot; all attest/settle writes must be idempotent.

import { createTxOddsClient } from "./txodds/client.js";
import { loadFixture, streamFixture } from "./replay.js";

const args = process.argv.slice(2);
const replayIdx = args.indexOf("--replay");
const replayPath = replayIdx >= 0 ? args[replayIdx + 1] : null;

async function main() {
  if (replayPath) {
    console.log(`[worker] replay mode: ${replayPath}`);
    const fixture = await loadFixture(replayPath);
    for await (const odds of streamFixture(fixture)) {
      // TODO(day2): normalize -> persist -> run signal engine
      console.log(`[replay] ${odds.matchId} ${odds.minute}' ${odds.market}`);
    }
    console.log("[worker] replay complete.");
    return;
  }

  const client = createTxOddsClient();
  console.log("[worker] live mode. Polling TxODDS…");
  // TODO(day2): setInterval poll loop; graceful shutdown; checkpoint last ts.
  const matches = await client.liveMatches();
  console.log(`[worker] ${matches.length} live matches (stub).`);
}

main().catch((e) => {
  console.error("[worker] fatal", e);
  process.exit(1);
});
