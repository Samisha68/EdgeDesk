// EdgeDesk worker entry.
//   default : ingest loop (TxLINE -> Postgres) every INGEST_INTERVAL_S seconds
//   --once  : single ingest pass then exit
//   --replay <file> : re-stream a recorded match (demo safety net)

import { ingestOnce } from "./ingest.js";
import { generateCalls } from "./engine.js";
import { loadFixture, streamFixture } from "./replay.js";

const args = process.argv.slice(2);
const replayIdx = args.indexOf("--replay");
const replayPath = replayIdx >= 0 ? args[replayIdx + 1] : null;
const once = args.includes("--once");
const INTERVAL_S = Number(process.env.INGEST_INTERVAL_S ?? 30);

async function ingestLoop() {
  const tick = async () => {
    try {
      const r = await ingestOnce();
      const g = await generateCalls();
      console.log(`[ingest] fixtures=${r.fixtures} matches=${r.matches} new-odds=${r.oddsPts} | [engine] new-calls=${g.made}`);
    } catch (e) {
      console.error("[ingest] error:", (e as Error).message);
    }
  };
  await tick();
  if (once) return;
  console.log(`[worker] ingest loop every ${INTERVAL_S}s. Ctrl-C to stop.`);
  setInterval(tick, INTERVAL_S * 1000);
}

async function main() {
  if (replayPath) {
    console.log(`[worker] replay mode: ${replayPath}`);
    const fixture = await loadFixture(replayPath);
    for await (const odds of streamFixture(fixture)) {
      console.log(`[replay] ${odds.matchId} ${odds.minute}' ${odds.market}`);
    }
    return;
  }
  await ingestLoop();
}

main().catch((e) => {
  console.error("[worker] fatal", e);
  process.exit(1);
});
