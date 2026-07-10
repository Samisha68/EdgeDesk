// TxLINE devnet spike — end-to-end: keypair -> airdrop -> subscribe (free SL1)
// -> activate -> fetch fixtures/odds/scores. Run: `pnpm -C worker spike`.
// Persists wallet + tokens to worker/.secrets/ (gitignored) for reuse.
//
// Goal: capture the REAL response shapes so the TxOddsClient can be implemented
// against fact, not inference.

import * as anchor from "@coral-xyz/anchor";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import axios from "axios";
import nacl from "tweetnacl";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SECRETS = resolve(__dirname, "../../.secrets");
const KEYPAIR_PATH = resolve(SECRETS, "devnet-keypair.json");
const OUT_PATH = resolve(SECRETS, "spike-output.json");

const CONFIG = {
  rpcUrl: "https://api.devnet.solana.com",
  apiOrigin: "https://txline-dev.txodds.com",
  programId: new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J"),
  txlTokenMint: new PublicKey("4Zao8ocPhmMgq7PdsYWyxvqySMGx7xb9cMftPMkEokRG"),
};
const SERVICE_LEVEL_ID = 1; // World Cup & Int Friendlies (60s delay)
const DURATION_WEEKS = 4;
const SELECTED_LEAGUES: number[] = [];

const log = (...a: unknown[]) => console.log("[spike]", ...a);
const out: Record<string, unknown> = {};

function loadOrCreateKeypair(): Keypair {
  mkdirSync(SECRETS, { recursive: true });
  if (existsSync(KEYPAIR_PATH)) {
    const arr = JSON.parse(readFileSync(KEYPAIR_PATH, "utf8"));
    log("loaded existing devnet keypair");
    return Keypair.fromSecretKey(Uint8Array.from(arr));
  }
  const kp = Keypair.generate();
  writeFileSync(KEYPAIR_PATH, JSON.stringify(Array.from(kp.secretKey)));
  log("generated new devnet keypair ->", KEYPAIR_PATH);
  return kp;
}

async function ensureFunded(connection: Connection, kp: Keypair) {
  const bal = await connection.getBalance(kp.publicKey);
  log("balance:", bal / LAMPORTS_PER_SOL, "SOL");
  if (bal >= 0.05 * LAMPORTS_PER_SOL) return;
  log("requesting devnet airdrop (1 SOL)…");
  try {
    const sig = await connection.requestAirdrop(kp.publicKey, LAMPORTS_PER_SOL);
    await connection.confirmTransaction(sig, "confirmed");
    log("airdrop confirmed:", sig);
  } catch (e) {
    log("airdrop failed (devnet faucet may be rate-limited):", (e as Error).message);
    log("fund manually: solana airdrop 1", kp.publicKey.toBase58(), "--url devnet");
  }
}

async function main() {
  const kp = loadOrCreateKeypair();
  out.wallet = kp.publicKey.toBase58();
  log("wallet:", out.wallet);

  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  await ensureFunded(connection, kp);

  const wallet = new anchor.Wallet(kp);
  const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
  anchor.setProvider(provider);

  // Fetch the IDL from chain (Anchor programs usually publish it).
  log("fetching on-chain IDL for", CONFIG.programId.toBase58(), "…");
  const idl = await anchor.Program.fetchIdl(CONFIG.programId, provider);
  if (!idl) throw new Error("No on-chain IDL. Download it from /documentation/programs/devnet and load locally.");
  log("IDL fetched:", idl.metadata?.name ?? "(unnamed)", "instructions:", idl.instructions.map((i: any) => i.name).join(", "));
  const program = new anchor.Program(idl as anchor.Idl, provider);

  // ---- Step 2: subscribe on-chain (free tier, no TxL) ----
  const [pricingMatrixPda] = PublicKey.findProgramAddressSync([Buffer.from("pricing_matrix")], program.programId);
  const [tokenTreasuryPda] = PublicKey.findProgramAddressSync([Buffer.from("token_treasury_v2")], program.programId);
  const tokenTreasuryVault = getAssociatedTokenAddressSync(CONFIG.txlTokenMint, tokenTreasuryPda, true, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);
  const userTokenAccount = getAssociatedTokenAddressSync(CONFIG.txlTokenMint, kp.publicKey, false, TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID);

  // Create the user's TxL ATA if missing (free tier still passes the account).
  if (!(await connection.getAccountInfo(userTokenAccount))) {
    log("creating user TxL ATA (Token-2022)…");
    const ix = createAssociatedTokenAccountIdempotentInstruction(
      kp.publicKey, userTokenAccount, kp.publicKey, CONFIG.txlTokenMint,
      TOKEN_2022_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    const tx = new Transaction().add(ix);
    const sig = await provider.sendAndConfirm(tx, []);
    log("ATA created:", sig);
  }

  log(`subscribing: serviceLevel=${SERVICE_LEVEL_ID}, weeks=${DURATION_WEEKS}…`);
  const txSig = await program.methods
    .subscribe(SERVICE_LEVEL_ID, DURATION_WEEKS)
    .accounts({
      user: kp.publicKey,
      pricingMatrix: pricingMatrixPda,
      tokenMint: CONFIG.txlTokenMint,
      userTokenAccount,
      tokenTreasuryVault,
      tokenTreasuryPda,
      tokenProgram: TOKEN_2022_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .rpc();
  out.subscribeTx = txSig;
  log("subscribed. tx:", txSig);

  // ---- Step 3: activate API access ----
  const authRes = await axios.post(`${CONFIG.apiOrigin}/auth/guest/start`);
  const jwt = authRes.data.token ?? authRes.data;
  log("guest jwt acquired");

  const messageString = `${txSig}:${SELECTED_LEAGUES.join(",")}:${jwt}`;
  const sigBytes = nacl.sign.detached(new TextEncoder().encode(messageString), kp.secretKey);
  const walletSignature = Buffer.from(sigBytes).toString("base64");

  const actRes = await axios.post(
    `${CONFIG.apiOrigin}/api/token/activate`,
    { txSig, walletSignature, leagues: SELECTED_LEAGUES },
    { headers: { Authorization: `Bearer ${jwt}` } },
  );
  const apiToken = actRes.data.token ?? actRes.data;
  out.jwt = jwt;
  out.apiToken = apiToken;
  log("API token activated");

  const H = { Authorization: `Bearer ${jwt}`, "X-Api-Token": apiToken };
  const api = axios.create({ baseURL: `${CONFIG.apiOrigin}/api`, headers: H });

  // ---- Step 4: capture real shapes ----
  const fixtures = (await api.get("/fixtures/snapshot")).data;
  out.fixturesSample = Array.isArray(fixtures) ? fixtures.slice(0, 5) : fixtures;
  log("fixtures:", Array.isArray(fixtures) ? `${fixtures.length} rows` : typeof fixtures);

  const first = Array.isArray(fixtures) ? fixtures[0] : null;
  const fixtureId = first?.FixtureId ?? first?.fixtureId ?? first?.id;
  if (fixtureId) {
    log("sampling fixtureId:", fixtureId);
    try { out.oddsSample = (await api.get(`/odds/snapshot/${fixtureId}`)).data; } catch (e) { out.oddsError = (e as any)?.response?.status ?? String(e); }
    try { out.scoresSample = (await api.get(`/scores/snapshot/${fixtureId}`)).data; } catch (e) { out.scoresError = (e as any)?.response?.status ?? String(e); }
  }

  writeFileSync(OUT_PATH, JSON.stringify(out, null, 2));
  log("wrote", OUT_PATH);
  log("DONE. fixtures:", Array.isArray(fixtures) ? fixtures.length : 0);
}

main().catch((e) => {
  console.error("[spike] FAILED:", e?.message ?? e);
  if (e?.logs) console.error("program logs:\n", e.logs.join("\n"));
  writeFileSync(OUT_PATH, JSON.stringify({ ...out, error: e?.message ?? String(e), logs: e?.logs }, null, 2));
  process.exit(1);
});
