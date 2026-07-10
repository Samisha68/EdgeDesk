// Probe fixtures for real odds/scores data. Reuses the saved jwt+apiToken from
// the spike (no on-chain tx). Finds fixtures that actually have data and dumps
// the first non-empty odds + scores records so we can see the true shapes.

import axios from "axios";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SECRETS = resolve(__dirname, "../../.secrets");
const spike = JSON.parse(readFileSync(resolve(SECRETS, "spike-output.json"), "utf8"));

const api = axios.create({
  baseURL: "https://txline-dev.txodds.com/api",
  headers: { Authorization: `Bearer ${spike.jwt}`, "X-Api-Token": spike.apiToken },
  timeout: 15000,
});

async function getFixtures(): Promise<any[]> {
  const all = (await api.get("/fixtures/snapshot")).data as any[];
  let wc: any[] = [];
  try { wc = (await api.get("/fixtures/snapshot", { params: { competitionId: 72 } })).data; } catch {}
  const byId = new Map<number, any>();
  for (const f of [...all, ...wc]) byId.set(f.FixtureId, f);
  return [...byId.values()];
}

async function main() {
  const fixtures = await getFixtures();
  console.log(`fixtures: ${fixtures.length}`);
  for (const f of fixtures) {
    console.log(`  ${f.FixtureId}  ${f.Competition}(${f.CompetitionId})  gs=${f.GameState ?? "-"}  ${f.Participant1} v ${f.Participant2}  start=${new Date(f.StartTime).toISOString()}`);
  }

  const out: any = { probed: [] };
  for (const f of fixtures) {
    const rec: any = { fixtureId: f.FixtureId, comp: f.Competition, gameState: f.GameState };
    try { const o = (await api.get(`/odds/snapshot/${f.FixtureId}`)).data; rec.odds = Array.isArray(o) ? o.length : o; if (Array.isArray(o) && o.length && !out.firstOdds) out.firstOdds = { fixtureId: f.FixtureId, sample: o.slice(0, 3) }; }
    catch (e: any) { rec.oddsErr = e?.response?.status ?? String(e); }
    try { const s = (await api.get(`/scores/snapshot/${f.FixtureId}`)).data; rec.scores = Array.isArray(s) ? s.length : (s ? "obj" : 0); if (s && ((Array.isArray(s) && s.length) || (!Array.isArray(s) && Object.keys(s).length)) && !out.firstScores) out.firstScores = { fixtureId: f.FixtureId, sample: Array.isArray(s) ? s.slice(0, 5) : s }; }
    catch (e: any) { rec.scoresErr = e?.response?.status ?? String(e); }
    out.probed.push(rec);
    console.log("  probed", JSON.stringify(rec));
  }

  writeFileSync(resolve(SECRETS, "sample-output.json"), JSON.stringify(out, null, 2));
  console.log("\nfirstOdds fixture:", out.firstOdds?.fixtureId ?? "NONE");
  console.log("firstScores fixture:", out.firstScores?.fixtureId ?? "NONE");
}
main().catch((e) => { console.error("sample failed:", e?.response?.status, e?.message ?? e); process.exit(1); });
