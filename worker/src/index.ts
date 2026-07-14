// EdgeDesk worker entry.
//   default : ingest loop (TxLINE -> Postgres) every INGEST_INTERVAL_S seconds
//   --once  : single ingest pass then exit
//   --replay <file> : re-stream a recorded match (demo safety net)

import { ingestOnce } from "./ingest.js";
import { generateCalls } from "./engine.js";
import { loadFixture, streamFixture } from "./replay.js";
import { settleChallenges } from "./settle-challenges.js";
import { createServer } from "node:http";

const args = process.argv.slice(2);
const replayIdx = args.indexOf("--replay");
const replayPath = replayIdx >= 0 ? args[replayIdx + 1] : null;
const once = args.includes("--once");
const INTERVAL_S = Number(process.env.INGEST_INTERVAL_S ?? 30);
const PORT = Number(process.env.PORT ?? 8787);

const health = {
  startedAt: new Date().toISOString(),
  ready: false,
  lastStartedAt: null as string | null,
  lastSuccessAt: null as string | null,
  lastError: null as string | null,
};

function startHealthServer() {
  const server = createServer((req, res) => {
    if (req.url !== "/healthz") { res.writeHead(404).end(); return; }
    const staleAfterMs = Math.max(INTERVAL_S * 3, 90) * 1000;
    const stale = health.lastSuccessAt !== null && Date.now() - Date.parse(health.lastSuccessAt) > staleAfterMs;
    const healthy = health.ready && health.lastError === null && !stale;
    res.writeHead(healthy ? 200 : 503, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: healthy, ...health }));
  });
  server.listen(PORT, () => console.log(`[worker] health http://0.0.0.0:${PORT}/healthz`));
  const stop = () => server.close(() => process.exit(0));
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

async function ingestLoop() {
  const tick = async () => {
    health.lastStartedAt = new Date().toISOString();
    try {
      const r = await ingestOnce();
      const g = await generateCalls();
      const s = await settleChallenges();
      console.log(`[ingest] fixtures=${r.fixtures} matches=${r.matches} new-odds=${r.oddsPts} | [engine] new-calls=${g.made} | [chain] reconciled=${s.reconciled} expired=${s.expired} settled=${s.settled} finalized=${s.finalized} errors=${s.errors}`);
      health.lastSuccessAt = new Date().toISOString();
      health.lastError = null;
      health.ready = true;
    } catch (e) {
      health.lastError = (e as Error).message;
      console.error("[ingest] error:", health.lastError);
    }
  };
  if (!once) startHealthServer();
  await tick();
  if (once) return;
  console.log(`[worker] ingest loop every ${INTERVAL_S}s. Ctrl-C to stop.`);
  const schedule = () => setTimeout(async () => { await tick(); schedule(); }, INTERVAL_S * 1000);
  schedule();
}

async function main() {
  if (replayPath) {
    console.log(`[worker] replay mode: ${replayPath}`);
    const fixture = await loadFixture(replayPath);
    for await (const odds of streamFixture(fixture)) {
      console.log(`[replay] fixture=${odds.fixtureId} ts=${odds.ts} ${odds.market}`);
    }
    return;
  }
  await ingestLoop();
}

main().catch((e) => {
  console.error("[worker] fatal", e);
  process.exit(1);
});
