import { AnchorProvider, BN, BorshInstructionCoder, Idl, Program } from "@coral-xyz/anchor";
import type { Wallet } from "@coral-xyz/anchor/dist/cjs/provider";
import { Connection, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import idl from "./edgedesk-idl.json";

export const PROGRAM_ID = new PublicKey("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");
export const CONFIDENCE_OPTIONS = [25, 50, 75, 100] as const;
const DOMAIN = new TextEncoder().encode("EDGEDESK_PREDICTION_V1");
const BLOCKHASH_ERROR = /blockhash.*(?:invalid|not found|expired|cannot be validated)|BlockhashNotFound|TransactionExpiredBlockheightExceededError/i;

export type PredictionChoice = "yes" | "no";
export type ChallengeStatus = "open" | "committed" | "revealed" | "settling" | "finalized" | "cancelled" | "expired";
export type PredictionStatus = "committed" | "revealed" | "settled";

export interface RevealSecret {
  challenge: string;
  owner: string;
  choice: PredictionChoice;
  confidence: number;
  salt: string;
}

export interface ProfileAccount {
  owner: PublicKey;
  reputation: BN;
  availableConfidence: number;
  lockedConfidence: number;
  challenges: number;
  wins: number;
  losses: number;
  draws: number;
  hits: number;
  misses: number;
}

export interface FixtureAccount {
  fixtureId: BN;
  participantOneTeam: string;
  participantTwoTeam: string;
  kickoff: BN;
  status: Record<string, unknown>;
}

export interface ChallengeAccount {
  fixture: PublicKey;
  fixtureId: BN;
  challenger: PublicKey;
  invitee: PublicKey;
  challengerPrediction: PublicKey;
  inviteePrediction: PublicKey;
  team: number;
  kickoff: BN;
  nonce: BN;
  status: Record<string, unknown>;
  result: Record<string, unknown>;
  finalizedAt: BN;
}

export interface PredictionAccount {
  owner: PublicKey;
  challenge: PublicKey;
  commitment: number[];
  confidence: number;
  choice: boolean;
  status: Record<string, unknown>;
  correct: boolean;
  provenValue: number;
  createdAt: BN;
  revealedAt: BN;
  settledAt: BN;
}

export interface SettlementEvidence {
  settlementSignatures: string[];
  finalizationSignature: string | null;
  dailyRoot: PublicKey | null;
  lookupError: boolean;
}

export function programFor(connection: Connection, wallet: Wallet): Program {
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  return new Program(idl as Idl, provider);
}

export function readonlyProgram(connection: Connection): Program {
  const wallet: Wallet = {
    publicKey: PublicKey.default,
    signTransaction: async () => { throw new Error("Connect a wallet to sign"); },
    signAllTransactions: async () => { throw new Error("Connect a wallet to sign"); },
  };
  return programFor(connection, wallet);
}

export const profilePda = (owner: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("profile"), owner.toBuffer()], PROGRAM_ID)[0];

export const fixturePda = (fixtureId: number | BN) => {
  const id = BN.isBN(fixtureId) ? fixtureId : new BN(fixtureId);
  return PublicKey.findProgramAddressSync([Buffer.from("fixture"), id.toArrayLike(Buffer, "le", 8)], PROGRAM_ID)[0];
};

export const challengePda = (owner: PublicKey, nonce: BN) =>
  PublicKey.findProgramAddressSync([Buffer.from("challenge"), owner.toBuffer(), nonce.toArrayLike(Buffer, "le", 8)], PROGRAM_ID)[0];

export const predictionPda = (challenge: PublicKey, owner: PublicKey) =>
  PublicKey.findProgramAddressSync([Buffer.from("prediction"), challenge.toBuffer(), owner.toBuffer()], PROGRAM_ID)[0];

export function randomSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(32));
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export async function commitmentHash(
  challenge: PublicKey,
  owner: PublicKey,
  choice: PredictionChoice,
  confidence: number,
  salt: Uint8Array,
): Promise<number[]> {
  const confidenceLe = new Uint8Array(2);
  new DataView(confidenceLe.buffer).setUint16(0, confidence, true);
  const bytes = concat([
    DOMAIN,
    PROGRAM_ID.toBytes(),
    challenge.toBytes(),
    owner.toBytes(),
    new Uint8Array([choice === "yes" ? 1 : 0]),
    confidenceLe,
    salt,
  ]);
  const input = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", input)));
}

const secretKey = (challenge: PublicKey, owner: PublicKey) => `edgedesk:reveal:${challenge}:${owner}`;

export function saveRevealSecret(secret: RevealSecret): void {
  localStorage.setItem(secretKey(new PublicKey(secret.challenge), new PublicKey(secret.owner)), JSON.stringify(secret));
}

export function loadRevealSecret(challenge: PublicKey, owner: PublicKey): RevealSecret | null {
  const raw = localStorage.getItem(secretKey(challenge, owner));
  if (!raw) return null;
  try { return JSON.parse(raw) as RevealSecret; } catch { return null; }
}

export function encodeSecret(secret: RevealSecret): string {
  return btoa(JSON.stringify(secret));
}

export function decodeSecret(backup: string): RevealSecret {
  return JSON.parse(atob(backup.trim())) as RevealSecret;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): number[] {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("Reveal salt is invalid");
  return Array.from({ length: 32 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16));
}

export function enumName(value: Record<string, unknown> | undefined): string {
  return value ? Object.keys(value)[0] ?? "unknown" : "unknown";
}

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  try { return JSON.stringify(error); } catch { return String(error); }
}

export function isBlockhashError(error: unknown): boolean {
  return BLOCKHASH_ERROR.test(errorText(error));
}

async function landedSignature(program: Program, address: PublicKey): Promise<string | null> {
  const connection = program.provider.connection;
  const account = await connection.getAccountInfo(address, "confirmed").catch(() => null);
  if (!account) return null;
  const signatures = await connection.getSignaturesForAddress(address, { limit: 1 }, "confirmed").catch(() => []);
  return signatures[0]?.signature ?? null;
}

async function sendCreatingAccount(
  program: Program,
  createdAccount: PublicKey,
  send: () => Promise<string>,
): Promise<string> {
  try {
    return await send();
  } catch (error) {
    const landed = await landedSignature(program, createdAccount);
    if (landed) return landed;
    if (!isBlockhashError(error)) throw error;

    // Rebuild and re-sign with a blockhash from the RPC's current bank.
    await program.provider.connection.getLatestBlockhash("confirmed");
    try {
      return await send();
    } catch (retryError) {
      const retryLanded = await landedSignature(program, createdAccount);
      if (retryLanded) return retryLanded;
      throw retryError;
    }
  }
}

export async function ensureProfile(program: Program, owner: PublicKey): Promise<PublicKey> {
  const profile = profilePda(owner);
  const existing = await (program.account as any).profile.fetchNullable(profile);
  if (!existing) {
    await sendCreatingAccount(program, profile, () =>
      program.methods.createProfile().accounts({ profile, owner, systemProgram: SystemProgram.programId }).rpc(),
    );
  }
  return profile;
}

export async function createChallenge(args: {
  program: Program;
  owner: PublicKey;
  invitee: PublicKey;
  fixtureId: number;
  team: 0 | 1;
  choice: PredictionChoice;
  confidence: number;
}) {
  const nonce = new BN(Date.now());
  const challenge = challengePda(args.owner, nonce);
  const prediction = predictionPda(challenge, args.owner);
  const fixture = fixturePda(args.fixtureId);
  const profile = await ensureProfile(args.program, args.owner);
  const salt = randomSalt();
  const commitment = await commitmentHash(challenge, args.owner, args.choice, args.confidence, salt);
  const secret: RevealSecret = {
    challenge: challenge.toBase58(), owner: args.owner.toBase58(), choice: args.choice,
    confidence: args.confidence, salt: bytesToHex(salt),
  };
  saveRevealSecret(secret);
  try {
    const signature = await sendCreatingAccount(args.program, challenge, () =>
      args.program.methods
        .createChallenge(nonce, args.team, commitment, args.confidence)
        .accounts({ challenger: args.owner, invitee: args.invitee, fixture, challengerProfile: profile, challenge, prediction, systemProgram: SystemProgram.programId })
        .rpc(),
    );
    return { challenge, signature, backup: encodeSecret(secret) };
  } catch (error) {
    localStorage.removeItem(secretKey(challenge, args.owner));
    throw error;
  }
}

export async function acceptChallenge(args: {
  program: Program; challenge: PublicKey; owner: PublicKey; choice: PredictionChoice; confidence: number;
}) {
  const profile = await ensureProfile(args.program, args.owner);
  const prediction = predictionPda(args.challenge, args.owner);
  const salt = randomSalt();
  const commitment = await commitmentHash(args.challenge, args.owner, args.choice, args.confidence, salt);
  const secret: RevealSecret = {
    challenge: args.challenge.toBase58(), owner: args.owner.toBase58(), choice: args.choice,
    confidence: args.confidence, salt: bytesToHex(salt),
  };
  saveRevealSecret(secret);
  try {
    const signature = await sendCreatingAccount(args.program, prediction, () =>
      args.program.methods.acceptChallenge(commitment, args.confidence)
        .accounts({ invitee: args.owner, challenge: args.challenge, inviteeProfile: profile, prediction, systemProgram: SystemProgram.programId })
        .rpc(),
    );
    return { signature, backup: encodeSecret(secret) };
  } catch (error) {
    localStorage.removeItem(secretKey(args.challenge, args.owner));
    throw error;
  }
}

export async function revealPrediction(program: Program, challenge: PublicKey, owner: PublicKey, imported?: RevealSecret) {
  const secret = imported ?? loadRevealSecret(challenge, owner);
  if (!secret || secret.challenge !== challenge.toBase58() || secret.owner !== owner.toBase58()) {
    throw new Error("Reveal secret not found. Import the backup created when you committed.");
  }
  const prediction = predictionPda(challenge, owner);
  const signature = await program.methods.revealPrediction(secret.choice === "yes", hexToBytes(secret.salt))
    .accounts({ owner, challenge, prediction }).rpc();

  const state = await (program.account as any).challenge.fetch(challenge) as ChallengeAccount;
  const challengerPrediction = await (program.account as any).prediction.fetch(state.challengerPrediction) as PredictionAccount;
  const inviteePrediction = await (program.account as any).prediction.fetch(state.inviteePrediction) as PredictionAccount;
  if (enumName(challengerPrediction.status) === "revealed" && enumName(inviteePrediction.status) === "revealed") {
    await program.methods.markRevealed().accounts({ challenge, challengerPrediction: state.challengerPrediction, inviteePrediction: state.inviteePrediction }).rpc();
  }
  return signature;
}

export async function reconcileChallenge(program: Program, challenge: PublicKey): Promise<string> {
  const state = await (program.account as any).challenge.fetch(challenge) as ChallengeAccount;
  if (enumName(state.status) === "revealed") return "already-revealed";
  const [challengerPrediction, inviteePrediction] = await Promise.all([
    (program.account as any).prediction.fetch(state.challengerPrediction) as Promise<PredictionAccount>,
    (program.account as any).prediction.fetch(state.inviteePrediction) as Promise<PredictionAccount>,
  ]);
  if (enumName(challengerPrediction.status) !== "revealed" || enumName(inviteePrediction.status) !== "revealed") {
    throw new Error("Both participants must reveal before this challenge can advance.");
  }
  return program.methods.markRevealed().accounts({
    challenge,
    challengerPrediction: state.challengerPrediction,
    inviteePrediction: state.inviteePrediction,
  }).rpc();
}

export async function cancelOpenChallenge(program: Program, challenge: PublicKey, owner: PublicKey): Promise<string> {
  const state = await (program.account as any).challenge.fetch(challenge) as ChallengeAccount;
  if (!state.challenger.equals(owner)) throw new Error("Only the challenger can cancel this invitation.");
  return program.methods.cancelChallenge().accounts({
    challenger: owner,
    challenge,
    prediction: state.challengerPrediction,
    challengerProfile: profilePda(owner),
  }).rpc();
}

export async function expireChallenge(program: Program, challenge: PublicKey): Promise<string> {
  const state = await (program.account as any).challenge.fetch(challenge) as ChallengeAccount;
  const status = enumName(state.status);
  if (status === "open") {
    return program.methods.expireOpenChallenge().accounts({
      challenge,
      challenger: state.challenger,
      challengerPrediction: state.challengerPrediction,
      challengerProfile: profilePda(state.challenger),
    }).rpc();
  }
  if (status === "committed") {
    return program.methods.expireCommittedChallenge().accounts({
      challenge,
      challenger: state.challenger,
      invitee: state.invitee,
      challengerPrediction: state.challengerPrediction,
      inviteePrediction: state.inviteePrediction,
      challengerProfile: profilePda(state.challenger),
      inviteeProfile: profilePda(state.invitee),
    }).rpc();
  }
  throw new Error("This challenge is not eligible for expiration.");
}

export function readableProgramError(error: unknown): string {
  const message = errorText(error);
  if (/User rejected|rejected the request/i.test(message)) return "Signature rejected. No on-chain state changed.";
  if (isBlockhashError(error)) return "Solana could not validate a fresh blockhash after retrying. No challenge was created; please try once more.";
  if (/insufficient funds/i.test(message)) return "This wallet needs devnet SOL to pay the transaction fee.";
  if (/Reveal secret not found|InvalidReveal|reveal does not match/i.test(message)) return "The reveal backup does not match this wallet and challenge.";
  if (/ChallengeClosed|RevealClosed|deadline|kickoff/i.test(message)) return "The kickoff deadline has passed. Expire the challenge to release confidence.";
  if (/InsufficientConfidence/i.test(message)) return "Not enough confidence is available. Finish or expire an active challenge first.";
  return message;
}

export function transactionExplorer(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function accountExplorer(address: PublicKey | string): string {
  return `https://explorer.solana.com/address/${address.toString()}?cluster=devnet`;
}

export async function settlementEvidence(connection: Connection, challenge: PublicKey): Promise<SettlementEvidence> {
  try {
    const signatures = await connection.getSignaturesForAddress(challenge, { limit: 16 }, "confirmed");
    if (!signatures.length) return { settlementSignatures: [], finalizationSignature: null, dailyRoot: null, lookupError: false };
    const transactions = await connection.getParsedTransactions(
      signatures.map(({ signature }) => signature),
      { commitment: "confirmed", maxSupportedTransactionVersion: 0 },
    );
    const coder = new BorshInstructionCoder(idl as Idl);
    const settlementSignatures: string[] = [];
    let finalizationSignature: string | null = null;
    let dailyRoot: PublicKey | null = null;

    transactions.forEach((transaction, index) => {
      if (!transaction || transaction.meta?.err) return;
      for (const instruction of transaction.transaction.message.instructions) {
        if (!("data" in instruction) || !instruction.programId.equals(PROGRAM_ID)) continue;
        const decoded = coder.decode(instruction.data, "base58");
        if (decoded?.name === "settlePrediction" || decoded?.name === "settle_prediction") {
          settlementSignatures.push(signatures[index].signature);
          dailyRoot = instruction.accounts[4] ?? dailyRoot;
        } else if (decoded?.name === "finalizeChallenge" || decoded?.name === "finalize_challenge") {
          finalizationSignature ??= signatures[index].signature;
        }
      }
    });
    return { settlementSignatures, finalizationSignature, dailyRoot, lookupError: false };
  } catch {
    return { settlementSignatures: [], finalizationSignature: null, dailyRoot: null, lookupError: true };
  }
}
