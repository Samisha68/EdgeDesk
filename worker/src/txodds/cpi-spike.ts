import * as anchor from "@coral-xyz/anchor";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import axios from "axios";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const secret = (name: string) => resolve(here, "../../.secrets", name);
const root = resolve(here, "../../..");
const TXLINE = new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");
const EDGEDESK = new PublicKey("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");
const BN = (n: number | string) => new anchor.BN(n);
const nodes = (items: any[]) => (items ?? []).map((p) => ({ hash: p.hash, isRightSibling: p.isRightSibling }));

async function main() {
  const auth = JSON.parse(readFileSync(secret("spike-output.json"), "utf8"));
  const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(secret("devnet-keypair.json"), "utf8"))));
  const connection = new Connection(process.env.SOLANA_RPC || "https://api.devnet.solana.com", "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), { commitment: "confirmed" });
  const txlineIdl = await anchor.Program.fetchIdl(TXLINE, provider);
  if (!txlineIdl) throw new Error("TxLINE IDL unavailable");
  const txline = new anchor.Program(txlineIdl, provider);
  const edgedeskIdl = JSON.parse(readFileSync(resolve(root, "lib/solana/edgedesk-idl.json"), "utf8"));
  const edgedesk = new anchor.Program(edgedeskIdl, provider);
  const api = axios.create({ baseURL: "https://txline-dev.txodds.com", headers: { Authorization: `Bearer ${auth.jwt}`, "X-Api-Token": auth.apiToken } });
  const { data: v } = await api.get("/api/scores/stat-validation", { params: { fixtureId: 17952170, seq: 941, statKey: 1 } });
  const targetTs = v.summary.updateStats.minTimestamp;
  const epochDay = Math.floor(targetTs / 86_400_000);
  const [dailyRoot] = PublicKey.findProgramAddressSync([Buffer.from("daily_scores_roots"), BN(epochDay).toArrayLike(Buffer, "le", 2)], TXLINE);
  const fixtureSummary = { fixtureId: BN(v.summary.fixtureId), updateStats: { updateCount: v.summary.updateStats.updateCount, minTimestamp: BN(v.summary.updateStats.minTimestamp), maxTimestamp: BN(v.summary.updateStats.maxTimestamp) }, eventsSubTreeRoot: v.summary.eventStatsSubTreeRoot };
  const statA = { statToProve: { key: v.statToProve.key, value: v.statToProve.value, period: v.statToProve.period }, eventStatRoot: v.eventStatRoot, statProof: nodes(v.statProof) };

  const simulate = async (label: string, instruction: anchor.web3.TransactionInstruction, shouldPass: boolean) => {
    const tx = new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_300_000 }), instruction);
    tx.feePayer = payer.publicKey;
    tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
    const simulation = await connection.simulateTransaction(tx);
    if ((simulation.value.err === null) !== shouldPass) {
      throw new Error(`${label}: expected pass=${shouldPass}, received ${JSON.stringify(simulation.value.err)}\n${simulation.value.logs?.join("\n")}`);
    }
    return { simulation, txBytes: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length };
  };

  for (const [threshold, expected] of [[0, true], [5, false]] as const) {
    const predicate = { threshold, comparison: { greaterThan: {} } };
    const inner = await txline.methods.validateStat(BN(targetTs), fixtureSummary, nodes(v.subTreeProof), nodes(v.mainTreeProof), predicate, statA, null, null).accounts({ dailyScoresMerkleRoots: dailyRoot }).instruction();
    const wrapper = await edgedesk.methods.verifyTxline(Buffer.from(inner.data)).accounts({ txlineProgram: TXLINE, dailyScoresMerkleRoots: dailyRoot }).instruction();
    const { simulation, txBytes } = await simulate(`CPI threshold ${threshold}`, wrapper, true);
    const raw = simulation.value.returnData?.data?.[0];
    const actual = raw ? Buffer.from(raw, "base64")[0] === 1 : null;
    if (actual !== expected) throw new Error(`CPI threshold ${threshold}: expected ${expected}, received ${actual}`);
    console.log(`[cpi] threshold=${threshold} result=${actual} expected=${expected} units=${simulation.value.unitsConsumed} txBytes=${txBytes}`);
  }


  const boundInner = await txline.methods.validateStat(BN(targetTs), fixtureSummary, nodes(v.subTreeProof), nodes(v.mainTreeProof), { threshold: 0, comparison: { greaterThan: {} } }, statA, null, null).accounts({ dailyScoresMerkleRoots: dailyRoot }).instruction();
  const bound = (fixtureId: number, team: number) => edgedesk.methods.verifyBoundTxline(BN(fixtureId), team, Buffer.from(boundInner.data)).accounts({ txlineProgram: TXLINE, dailyScoresMerkleRoots: dailyRoot }).instruction();
  const valid = await simulate("bound proof", await bound(17952170, 0), true);
  await simulate("wrong fixture", await bound(17952171, 0), false);
  await simulate("wrong team", await bound(17952170, 1), false);
  console.log(`[binding] PASS fixture=17952170 team=home units=${valid.simulation.value.unitsConsumed} txBytes=${valid.txBytes}; wrong fixture/team rejected`);
  console.log("[cpi] PASS: TxLINE return data is consumable by the EdgeDesk program");
}

main().catch((error) => { console.error("[cpi] FAIL", error); process.exit(1); });
