// SERVER-ONLY. Proof-settlement primitive: verify a real match stat against
// TxLINE's on-chain Merkle roots via validateStat (read-only simulation).
// Extracted from the proven worker spike. No wallet secret needed — the sim
// uses a throwaway fee-payer.

import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  ComputeBudgetProgram,
  VersionedTransaction,
  TransactionMessage,
} from "@solana/web3.js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const PROGRAM = new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");
const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
const TXLINE = "https://txline-dev.txodds.com";

export type Comparison = "greaterThan" | "lessThan" | "equalTo";

export interface VerifyParams {
  fixtureId: number;
  seq: number;
  statKey: number;
  threshold?: number; // default 0
  comparison?: Comparison; // default greaterThan
}

export interface VerifyResult {
  proven: boolean | null;
  fixtureId: number;
  statKey: number;
  value: number;
  period: number;
  predicate: string;
  epochDay: number;
  pda: string;
  rootExists: boolean;
  logs: string[];
  error?: string;
}

function auth(): { jwt: string; apiToken: string } {
  let jwt = process.env.TXODDS_JWT || "";
  let apiToken = process.env.TXODDS_API_TOKEN || "";
  if (!jwt || !apiToken) {
    const p = resolve(process.cwd(), "worker/.secrets/spike-output.json");
    if (existsSync(p)) {
      const s = JSON.parse(readFileSync(p, "utf8"));
      jwt = jwt || s.jwt;
      apiToken = apiToken || s.apiToken;
    }
  }
  if (!jwt || !apiToken) throw new Error("TxLINE auth missing (TXODDS_JWT / TXODDS_API_TOKEN or worker/.secrets)");
  return { jwt, apiToken };
}

const BN = (n: number | string) => new anchor.BN(n);
const nodes = (arr: any[]) => (arr || []).map((p) => ({ hash: p.hash, isRightSibling: p.isRightSibling }));

export async function verifyStat(params: VerifyParams): Promise<VerifyResult> {
  const { fixtureId, seq, statKey, threshold = 0, comparison = "greaterThan" } = params;
  const { jwt, apiToken } = auth();

  // 1. fetch the proof from TxLINE
  const url = `${TXLINE}/api/scores/stat-validation?fixtureId=${fixtureId}&seq=${seq}&statKey=${statKey}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${jwt}`, "X-Api-Token": apiToken } });
  if (!res.ok) throw new Error(`stat-validation ${res.status}`);
  const v = await res.json();

  // 2. anchor program (fetch IDL from chain), throwaway fee-payer for the sim
  const conn = new Connection(RPC, "confirmed");
  // Minimal wallet — we only simulate, so no real signing is needed. Avoids
  // depending on anchor.Wallet (which Next's bundler can mangle).
  const dummy = Keypair.generate();
  const wallet = {
    publicKey: dummy.publicKey,
    signTransaction: async (t: any) => t,
    signAllTransactions: async (t: any) => t,
  };
  const provider = new anchor.AnchorProvider(conn, wallet as anchor.Wallet, { commitment: "confirmed" });

  // Sim fee-payer must be an existing account. Use our funded devnet pubkey
  // (no SOL is spent in a simulation). Falls back to the dummy if unavailable.
  let payer = dummy.publicKey;
  const kpPath = resolve(process.cwd(), "worker/.secrets/devnet-keypair.json");
  if (existsSync(kpPath)) {
    payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(kpPath, "utf8")))).publicKey;
  }
  const idl = await anchor.Program.fetchIdl(PROGRAM, provider);
  if (!idl) throw new Error("no on-chain IDL");
  const program = new anchor.Program(idl as anchor.Idl, provider);

  // 3. derive daily_scores_roots PDA
  const targetTs = v.summary.updateStats.minTimestamp;
  const epochDay = Math.floor(targetTs / 86_400_000);
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("daily_scores_roots"), new anchor.BN(epochDay).toArrayLike(Buffer, "le", 2)],
    program.programId,
  );
  const rootExists = !!(await conn.getAccountInfo(pda));

  // 4. build + simulate validateStat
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
  const predicate = { threshold, comparison: { [comparison]: {} } };
  const computeIx = ComputeBudgetProgram.setComputeUnitLimit({ units: 600_000 });

  const ix = await program.methods
    .validateStat(BN(targetTs), fixtureSummary, nodes(v.subTreeProof), nodes(v.mainTreeProof), predicate, statA, null, null)
    .accounts({ dailyScoresMerkleRoots: pda })
    .instruction();

  // v0 tx + sigVerify:false + replaceRecentBlockhash:true → no funded payer
  // needed (this is how a read-only view simulation works).
  const { blockhash } = await conn.getLatestBlockhash();
  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: blockhash,
    instructions: [computeIx, ix],
  }).compileToV0Message();
  const vtx = new VersionedTransaction(msg);
  const sim = await conn.simulateTransaction(vtx, {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
  });

  const logs = sim.value.logs ?? [];
  const symbol = comparison === "greaterThan" ? ">" : comparison === "lessThan" ? "<" : "=";
  const result: VerifyResult = {
    proven: null,
    fixtureId,
    statKey: v.statToProve.key,
    value: v.statToProve.value,
    period: v.statToProve.period,
    predicate: `stat[${statKey}] ${symbol} ${threshold}`,
    epochDay,
    pda: pda.toBase58(),
    rootExists,
    logs,
  };
  if (sim.value.err) {
    result.error = JSON.stringify(sim.value.err);
    return result;
  }
  const rd = sim.value.returnData;
  result.proven = rd?.data?.[0] ? Buffer.from(rd.data[0], "base64")[0] === 1 : null;
  return result;
}

const FINISHED_RE = /finish|ended|full.?time|\bft\b|after.?extra|after.?pen|complete|result|\bwon\b|awarded/i;
const VOID_RE = /cancel|abandon|postpon|\bvoid\b|suspend|walkover/i;

/** Find the latest score-update sequence for a fixture, and read its game state. */
export async function resolveLatest(
  fixtureId: number,
): Promise<{ seq: number | null; gameState: string | null; finished: boolean; voided: boolean }> {
  const { jwt, apiToken } = auth();
  const res = await fetch(`${TXLINE}/api/scores/snapshot/${fixtureId}`, {
    headers: { Authorization: `Bearer ${jwt}`, "X-Api-Token": apiToken },
  });
  if (!res.ok) return { seq: null, gameState: null, finished: false, voided: false };
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return { seq: null, gameState: null, finished: false, voided: false };

  const sorted = rows.filter((r: any) => typeof r.Seq === "number").sort((a: any, b: any) => b.Seq - a.Seq);
  const top = sorted[0];
  const gameState: string | null = top?.GameState ?? null;
  return {
    seq: top ? top.Seq : null,
    gameState,
    finished: gameState ? FINISHED_RE.test(gameState) : false,
    voided: gameState ? VOID_RE.test(gameState) : false,
  };
}
