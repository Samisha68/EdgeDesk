// Proof-settlement spike: prove a real match stat on-chain via validateStat.
// Read-only .view() — no tokens, no liquidity. This is the foundation of the
// proof-settled product. Run: pnpm -C worker exec tsx src/txodds/validate-spike.ts

import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, ComputeBudgetProgram } from "@solana/web3.js";
import axios from "axios";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const S = (p: string) => resolve(__dirname, "../../.secrets/" + p);
const secrets = JSON.parse(readFileSync(S("spike-output.json"), "utf8"));
const PROGRAM = new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");

const BN = (n: number | string) => new anchor.BN(n);
const nodes = (arr: any[]) => (arr || []).map((p) => ({ hash: p.hash, isRightSibling: p.isRightSibling }));

async function main() {
  const conn = new Connection("https://api.devnet.solana.com", "confirmed");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(S("devnet-keypair.json"), "utf8"))));
  const provider = new anchor.AnchorProvider(conn, new anchor.Wallet(kp), { commitment: "confirmed" });
  anchor.setProvider(provider);
  const idl = await anchor.Program.fetchIdl(PROGRAM, provider);
  if (!idl) throw new Error("no IDL");
  const program = new anchor.Program(idl as anchor.Idl, provider);

  const api = axios.create({
    baseURL: "https://txline-dev.txodds.com",
    headers: { Authorization: `Bearer ${secrets.jwt}`, "X-Api-Token": secrets.apiToken },
  });

  // Documented example: a real finished-match stat with a published root.
  const { data: v } = await api.get("/api/scores/stat-validation", {
    params: { fixtureId: 17952170, seq: 941, statKey: 1002 },
  });
  console.log(`proof: fixture ${v.summary.fixtureId}, stat key=${v.statToProve.key} value=${v.statToProve.value} period=${v.statToProve.period}`);
  console.log(`proof sizes: statProof=${v.statProof?.length} subTree=${v.subTreeProof?.length} mainTree=${v.mainTreeProof?.length}`);

  const targetTs = v.summary.updateStats.minTimestamp;
  const epochDay = Math.floor(targetTs / (24 * 60 * 60 * 1000));
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("daily_scores_roots"), new anchor.BN(epochDay).toArrayLike(Buffer, "le", 2)],
    program.programId,
  );
  console.log("daily_scores_roots PDA:", pda.toBase58(), "epochDay:", epochDay);
  console.log("root account exists on-chain:", !!(await conn.getAccountInfo(pda)));

  const fixtureSummary = {
    fixtureId: BN(v.summary.fixtureId),
    updateStats: {
      updateCount: v.summary.updateStats.updateCount,
      minTimestamp: BN(v.summary.updateStats.minTimestamp),
      maxTimestamp: BN(v.summary.updateStats.maxTimestamp),
    },
    eventsSubTreeRoot: v.summary.eventStatsSubTreeRoot,
  };
  const statA = {
    statToProve: { key: v.statToProve.key, value: v.statToProve.value, period: v.statToProve.period },
    eventStatRoot: v.eventStatRoot,
    statProof: nodes(v.statProof),
  };
  // Predicate we are proving: "value > 0". Proven value is 1 -> expect true.
  const predicate = { threshold: 0, comparison: { greaterThan: {} } };
  const computeIx = ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 });

  // IDL doesn't mark validateStat as a view, so simulate and read the return data.
  const ix = await program.methods
    .validateStat(BN(targetTs), fixtureSummary, nodes(v.subTreeProof), nodes(v.mainTreeProof), predicate, statA, null, null)
    .accounts({ dailyScoresMerkleRoots: pda })
    .instruction();

  const tx = new anchor.web3.Transaction().add(computeIx, ix);
  tx.feePayer = kp.publicKey;
  tx.recentBlockhash = (await conn.getLatestBlockhash()).blockhash;
  const sim = await conn.simulateTransaction(tx);

  if (sim.value.err) {
    console.error("simulation error:", JSON.stringify(sim.value.err));
    console.error((sim.value.logs ?? []).join("\n"));
    process.exit(1);
  }
  const rd = sim.value.returnData;
  const result = rd?.data?.[0] ? Buffer.from(rd.data[0], "base64")[0] === 1 : null;
  console.log((sim.value.logs ?? []).filter((l) => /validate|stat|result|Program log/i.test(l)).join("\n"));
  console.log(`\n>>> validateStat("value > 0") = ${result}  (proven on-chain value = ${v.statToProve.value})`);
}

main().catch((e) => {
  console.error("validate-spike FAILED:", e?.message ?? e);
  if (e?.logs) console.error(e.logs.join("\n"));
  process.exit(1);
});
