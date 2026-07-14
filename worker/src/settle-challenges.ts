import * as anchor from "@coral-xyz/anchor";
import { ComputeBudgetProgram, Connection, Keypair, PublicKey } from "@solana/web3.js";
import axios from "axios";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTxOddsClient } from "./txodds/client.js";

const here = dirname(fileURLToPath(import.meta.url));
const TXLINE = new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");
const EDGEDESK = new PublicKey("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");
const FINISHED = /finish|ended|full.?time|\bft\b|complete|result|won|awarded/i;
const BN = (n: number | string) => new anchor.BN(n);
const nodes = (items: any[]) => (items ?? []).map((p) => ({ hash: p.hash, isRightSibling: p.isRightSibling }));
const enumName = (value: Record<string, unknown>) => Object.keys(value)[0];

function loadAuth() {
  let jwt = process.env.TXODDS_JWT || "";
  let apiToken = process.env.TXODDS_API_TOKEN || "";
  const path = resolve(here, "../.secrets/spike-output.json");
  if ((!jwt || !apiToken) && existsSync(path)) {
    const stored = JSON.parse(readFileSync(path, "utf8"));
    jwt ||= stored.jwt; apiToken ||= stored.apiToken;
  }
  if (!jwt || !apiToken) throw new Error("TxLINE settlement auth is missing");
  return { jwt, apiToken };
}

function loadPayer() {
  if (process.env.SOLANA_SETTLER_SECRET) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.SOLANA_SETTLER_SECRET)));
  }
  const path = process.env.SOLANA_SETTLER_KEYPAIR || resolve(here, "../.secrets/devnet-keypair.json");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
}

const profilePda = (owner: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("profile"), owner.toBuffer()], EDGEDESK)[0];

export async function settleChallenges() {
  const connection = new Connection(process.env.SOLANA_RPC || "https://api.devnet.solana.com", "confirmed");
  const payer = loadPayer();
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(payer), { commitment: "confirmed" });
  const edgedeskIdl = JSON.parse(readFileSync(resolve(here, "../../lib/solana/edgedesk-idl.json"), "utf8"));
  const edgedesk = new anchor.Program(edgedeskIdl, provider);
  const txlineIdl = await anchor.Program.fetchIdl(TXLINE, provider);
  if (!txlineIdl) throw new Error("TxLINE IDL is unavailable");
  const txline = new anchor.Program(txlineIdl, provider);
  const auth = loadAuth();
  const api = axios.create({ baseURL: "https://txline-dev.txodds.com", headers: { Authorization: `Bearer ${auth.jwt}`, "X-Api-Token": auth.apiToken }, timeout: 20_000 });
  const txodds = createTxOddsClient();
  const accounts = await (edgedesk.account as any).challenge.all();
  let settled = 0, finalized = 0, reconciled = 0, expired = 0, errors = 0;

  for (const entry of accounts) {
    try {
      let challenge = entry.account as any;
      let status = enumName(challenge.status);
      const kickoffPassed = Math.floor(Date.now() / 1000) >= challenge.kickoff.toNumber();

      if (status === "open" && kickoffPassed) {
        const signature = await edgedesk.methods.expireOpenChallenge().accounts({
          challenge: entry.publicKey,
          challenger: challenge.challenger,
          challengerPrediction: challenge.challengerPrediction,
          challengerProfile: profilePda(challenge.challenger),
        }).rpc();
        console.log(JSON.stringify({ scope: "challenge", action: "expire-open", challenge: entry.publicKey.toBase58(), signature }));
        expired++;
        continue;
      }

      if (status === "committed") {
        const [challengerPrediction, inviteePrediction] = await Promise.all([
          (edgedesk.account as any).prediction.fetch(challenge.challengerPrediction),
          (edgedesk.account as any).prediction.fetch(challenge.inviteePrediction),
        ]);
        const bothRevealed = enumName(challengerPrediction.status) === "revealed" && enumName(inviteePrediction.status) === "revealed";
        if (bothRevealed) {
          const signature = await edgedesk.methods.markRevealed().accounts({
            challenge: entry.publicKey,
            challengerPrediction: challenge.challengerPrediction,
            inviteePrediction: challenge.inviteePrediction,
          }).rpc();
          console.log(JSON.stringify({ scope: "challenge", action: "mark-revealed", challenge: entry.publicKey.toBase58(), signature }));
          reconciled++;
          challenge = await (edgedesk.account as any).challenge.fetch(entry.publicKey);
          status = enumName(challenge.status);
        } else if (kickoffPassed) {
          const signature = await edgedesk.methods.expireCommittedChallenge().accounts({
            challenge: entry.publicKey,
            challenger: challenge.challenger,
            invitee: challenge.invitee,
            challengerPrediction: challenge.challengerPrediction,
            inviteePrediction: challenge.inviteePrediction,
            challengerProfile: profilePda(challenge.challenger),
            inviteeProfile: profilePda(challenge.invitee),
          }).rpc();
          console.log(JSON.stringify({ scope: "challenge", action: "expire-committed", challenge: entry.publicKey.toBase58(), signature }));
          expired++;
          continue;
        }
      }

      if (!["revealed", "settling"].includes(status)) continue;
      const events = await txodds.eventsFor(challenge.fixtureId.toNumber());
      const latest = events.sort((a, b) => b.seq - a.seq)[0];
      if (!latest?.gameState || !FINISHED.test(latest.gameState)) continue;
      const statKey = challenge.team + 1;
      const { data: v } = await api.get("/api/scores/stat-validation", { params: { fixtureId: challenge.fixtureId.toNumber(), seq: latest.seq, statKey } });
      const targetTs = v.summary.updateStats.minTimestamp;
      const epochDay = Math.floor(targetTs / 86_400_000);
      const [dailyRoot] = PublicKey.findProgramAddressSync([Buffer.from("daily_scores_roots"), BN(epochDay).toArrayLike(Buffer, "le", 2)], TXLINE);
      const fixtureSummary = { fixtureId: BN(v.summary.fixtureId), updateStats: { updateCount: v.summary.updateStats.updateCount, minTimestamp: BN(v.summary.updateStats.minTimestamp), maxTimestamp: BN(v.summary.updateStats.maxTimestamp) }, eventsSubTreeRoot: v.summary.eventStatsSubTreeRoot };
      const statA = { statToProve: { key: v.statToProve.key, value: v.statToProve.value, period: v.statToProve.period }, eventStatRoot: v.eventStatRoot, statProof: nodes(v.statProof) };
      const inner = await txline.methods.validateStat(BN(targetTs), fixtureSummary, nodes(v.subTreeProof), nodes(v.mainTreeProof), { threshold: 0, comparison: { greaterThan: {} } }, statA, null, null).accounts({ dailyScoresMerkleRoots: dailyRoot }).instruction();

      for (const predictionKey of [challenge.challengerPrediction, challenge.inviteePrediction] as PublicKey[]) {
        const prediction = await (edgedesk.account as any).prediction.fetch(predictionKey);
        if (enumName(prediction.status) !== "revealed") continue;
        const signature = await edgedesk.methods.settlePrediction(Buffer.from(inner.data)).accounts({ challenge: entry.publicKey, fixture: challenge.fixture, prediction: predictionKey, txlineProgram: TXLINE, dailyScoresMerkleRoots: dailyRoot }).preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 1_300_000 })]).rpc();
        console.log(JSON.stringify({ scope: "prediction", action: "settle", challenge: entry.publicKey.toBase58(), prediction: predictionKey.toBase58(), signature }));
        settled++;
      }

      challenge = await (edgedesk.account as any).challenge.fetch(entry.publicKey);
      const [challengerPrediction, inviteePrediction] = await Promise.all([
        (edgedesk.account as any).prediction.fetch(challenge.challengerPrediction),
        (edgedesk.account as any).prediction.fetch(challenge.inviteePrediction),
      ]);
      if (enumName(challengerPrediction.status) === "settled" && enumName(inviteePrediction.status) === "settled") {
        const signature = await edgedesk.methods.finalizeChallenge().accounts({
          challenge: entry.publicKey,
          challenger: challenge.challenger,
          invitee: challenge.invitee,
          challengerPrediction: challenge.challengerPrediction,
          inviteePrediction: challenge.inviteePrediction,
          challengerProfile: profilePda(challenge.challenger),
          inviteeProfile: profilePda(challenge.invitee),
        }).rpc();
        console.log(JSON.stringify({ scope: "challenge", action: "finalize", challenge: entry.publicKey.toBase58(), signature }));
        finalized++;
      }
    } catch (error) {
      errors++;
      console.error(JSON.stringify({ scope: "challenge", action: "error", challenge: entry.publicKey.toBase58(), error: error instanceof Error ? error.message : String(error) }));
    }
  }
  return { settled, finalized, reconciled, expired, errors };
}
