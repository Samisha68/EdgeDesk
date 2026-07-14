import * as anchor from "@coral-xyz/anchor";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import {
  Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction,
  SystemProgram, Transaction,
} from "@solana/web3.js";

const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");
const DOMAIN = Buffer.from("EDGEDESK_PREDICTION_V1");
const FIXTURE_ID = Number(process.env.ACCEPTANCE_FIXTURE_ID || 18_237_038);

const pda = {
  fixture: (fixtureId: number) => PublicKey.findProgramAddressSync([Buffer.from("fixture"), new anchor.BN(fixtureId).toArrayLike(Buffer, "le", 8)], PROGRAM_ID)[0],
  profile: (owner: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("profile"), owner.toBuffer()], PROGRAM_ID)[0],
  challenge: (owner: PublicKey, nonce: anchor.BN) => PublicKey.findProgramAddressSync([Buffer.from("challenge"), owner.toBuffer(), nonce.toArrayLike(Buffer, "le", 8)], PROGRAM_ID)[0],
  prediction: (challenge: PublicKey, owner: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("prediction"), challenge.toBuffer(), owner.toBuffer()], PROGRAM_ID)[0],
};

function loadAuthority(): Keypair {
  const configured = process.env.SOLANA_AUTHORITY_KEYPAIR || resolve(homedir(), ".config/solana/id.json");
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(configured, "utf8"))));
}

function program(connection: Connection, signer: Keypair, idl: anchor.Idl): anchor.Program {
  return new anchor.Program(idl, new anchor.AnchorProvider(connection, new anchor.Wallet(signer), { commitment: "confirmed" }));
}

function commitment(challenge: PublicKey, owner: PublicKey, choice: boolean, confidence: number, salt: Buffer): number[] {
  const confidenceLe = Buffer.alloc(2);
  confidenceLe.writeUInt16LE(confidence);
  return Array.from(createHash("sha256").update(Buffer.concat([
    DOMAIN, PROGRAM_ID.toBuffer(), challenge.toBuffer(), owner.toBuffer(),
    Buffer.from([Number(choice)]), confidenceLe, salt,
  ])).digest());
}

const enumName = (value: Record<string, unknown>) => Object.keys(value)[0];

async function expectRejected(label: string, operation: () => Promise<unknown>, rejections: string[]) {
  try {
    await operation();
    throw new Error(`${label} unexpectedly succeeded`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("unexpectedly succeeded")) throw error;
    rejections.push(label);
  }
}

async function main() {
  if (!Number.isSafeInteger(FIXTURE_ID)) throw new Error("ACCEPTANCE_FIXTURE_ID must be a safe integer");
  const connection = new Connection(RPC, "confirmed");
  const authority = loadAuthority();
  const idl = JSON.parse(readFileSync(resolve(process.cwd(), "../lib/solana/edgedesk-idl.json"), "utf8")) as anchor.Idl;
  const authorityProgram = program(connection, authority, idl);
  const fixture = pda.fixture(FIXTURE_ID);
  const fixtureAccount = await (authorityProgram.account as any).fixture.fetch(fixture);
  if (fixtureAccount.kickoff.toNumber() <= Math.floor(Date.now() / 1000)) throw new Error("Acceptance fixture has already kicked off");

  const challenger = Keypair.generate();
  const invitee = Keypair.generate();
  const outsider = Keypair.generate();
  const wallets = [challenger, invitee, outsider];
  const fundingLamports = Math.round(0.025 * LAMPORTS_PER_SOL);
  const required = fundingLamports * wallets.length + 10_000;
  if (await connection.getBalance(authority.publicKey) < required) throw new Error("Authority has insufficient devnet SOL for acceptance wallets");
  const funding = new Transaction();
  for (const wallet of wallets) funding.add(SystemProgram.transfer({ fromPubkey: authority.publicKey, toPubkey: wallet.publicKey, lamports: fundingLamports }));
  const signatures: Record<string, string> = {
    funding: await sendAndConfirmTransaction(connection, funding, [authority], { commitment: "confirmed" }),
  };

  const challengerProgram = program(connection, challenger, idl);
  const inviteeProgram = program(connection, invitee, idl);
  const outsiderProgram = program(connection, outsider, idl);
  for (const [label, wallet, client] of [
    ["challenger", challenger, challengerProgram],
    ["invitee", invitee, inviteeProgram],
    ["outsider", outsider, outsiderProgram],
  ] as const) {
    signatures[`profile_${label}`] = await client.methods.createProfile().accounts({ profile: pda.profile(wallet.publicKey), owner: wallet.publicKey, systemProgram: SystemProgram.programId }).rpc();
  }

  const nonce = new anchor.BN(Date.now());
  const challenge = pda.challenge(challenger.publicKey, nonce);
  const challengerPrediction = pda.prediction(challenge, challenger.publicKey);
  const inviteePrediction = pda.prediction(challenge, invitee.publicKey);
  const outsiderPrediction = pda.prediction(challenge, outsider.publicKey);
  const challengerSalt = randomBytes(32);
  const inviteeSalt = randomBytes(32);
  const outsiderSalt = randomBytes(32);
  const challengerConfidence = 75;
  const inviteeConfidence = 50;
  signatures.create = await challengerProgram.methods
    .createChallenge(nonce, 0, commitment(challenge, challenger.publicKey, true, challengerConfidence, challengerSalt), challengerConfidence)
    .accounts({ challenger: challenger.publicKey, invitee: invitee.publicKey, fixture, challengerProfile: pda.profile(challenger.publicKey), challenge, prediction: challengerPrediction, systemProgram: SystemProgram.programId })
    .rpc();

  const rejections: string[] = [];
  await expectRejected("wrong invitee", () => outsiderProgram.methods
    .acceptChallenge(commitment(challenge, outsider.publicKey, true, 25, outsiderSalt), 25)
    .accounts({ invitee: outsider.publicKey, challenge, inviteeProfile: pda.profile(outsider.publicKey), prediction: outsiderPrediction, systemProgram: SystemProgram.programId }).rpc(), rejections);

  signatures.accept = await inviteeProgram.methods
    .acceptChallenge(commitment(challenge, invitee.publicKey, false, inviteeConfidence, inviteeSalt), inviteeConfidence)
    .accounts({ invitee: invitee.publicKey, challenge, inviteeProfile: pda.profile(invitee.publicKey), prediction: inviteePrediction, systemProgram: SystemProgram.programId })
    .rpc();
  await expectRejected("duplicate acceptance", () => inviteeProgram.methods
    .acceptChallenge(commitment(challenge, invitee.publicKey, false, inviteeConfidence, inviteeSalt), inviteeConfidence)
    .accounts({ invitee: invitee.publicKey, challenge, inviteeProfile: pda.profile(invitee.publicKey), prediction: inviteePrediction, systemProgram: SystemProgram.programId }).rpc(), rejections);
  await expectRejected("cancel after acceptance", () => challengerProgram.methods.cancelChallenge().accounts({ challenger: challenger.publicKey, challenge, prediction: challengerPrediction, challengerProfile: pda.profile(challenger.publicKey) }).rpc(), rejections);
  await expectRejected("invalid reveal salt", () => challengerProgram.methods.revealPrediction(true, Array.from(randomBytes(32))).accounts({ owner: challenger.publicKey, challenge, prediction: challengerPrediction }).rpc(), rejections);

  signatures.reveal_challenger = await challengerProgram.methods.revealPrediction(true, Array.from(challengerSalt)).accounts({ owner: challenger.publicKey, challenge, prediction: challengerPrediction }).rpc();
  await expectRejected("mark before both reveals", () => authorityProgram.methods.markRevealed().accounts({ challenge, challengerPrediction, inviteePrediction }).rpc(), rejections);
  signatures.reveal_invitee = await inviteeProgram.methods.revealPrediction(false, Array.from(inviteeSalt)).accounts({ owner: invitee.publicKey, challenge, prediction: inviteePrediction }).rpc();
  await expectRejected("expire before kickoff", () => authorityProgram.methods.expireCommittedChallenge().accounts({
    challenge, challenger: challenger.publicKey, invitee: invitee.publicKey, challengerPrediction, inviteePrediction,
    challengerProfile: pda.profile(challenger.publicKey), inviteeProfile: pda.profile(invitee.publicKey),
  }).rpc(), rejections);
  signatures.mark_revealed = await authorityProgram.methods.markRevealed().accounts({ challenge, challengerPrediction, inviteePrediction }).rpc();
  signatures.mark_revealed_retry = await authorityProgram.methods.markRevealed().accounts({ challenge, challengerPrediction, inviteePrediction }).rpc();

  const [challengeAccount, challengerProfile, inviteeProfile] = await Promise.all([
    (authorityProgram.account as any).challenge.fetch(challenge),
    (authorityProgram.account as any).profile.fetch(pda.profile(challenger.publicKey)),
    (authorityProgram.account as any).profile.fetch(pda.profile(invitee.publicKey)),
  ]);
  if (enumName(challengeAccount.status) !== "revealed") throw new Error("Challenge did not reach revealed state");
  if (challengerProfile.availableConfidence !== 425 || challengerProfile.lockedConfidence !== 75) throw new Error("Challenger confidence lock is incorrect");
  if (inviteeProfile.availableConfidence !== 450 || inviteeProfile.lockedConfidence !== 50) throw new Error("Invitee confidence lock is incorrect");

  console.log(JSON.stringify({
    status: "PASS",
    cluster: RPC,
    fixture: FIXTURE_ID,
    challenge: challenge.toBase58(),
    wallets: { challenger: challenger.publicKey.toBase58(), invitee: invitee.publicKey.toBase58() },
    state: { challenge: enumName(challengeAccount.status), challengerAvailable: challengerProfile.availableConfidence, inviteeAvailable: inviteeProfile.availableConfidence },
    rejections,
    signatures,
  }, null, 2));
}

main().catch((error) => { console.error("[acceptance] FAIL", error); process.exit(1); });
