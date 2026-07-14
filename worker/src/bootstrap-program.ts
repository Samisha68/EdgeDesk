import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import { q } from "./db.js";

const RPC = process.env.SOLANA_RPC || "https://api.devnet.solana.com";
const PROGRAM_ID = new PublicKey("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");

function loadAuthority(): Keypair {
  const configured = process.env.SOLANA_AUTHORITY_KEYPAIR || resolve(homedir(), ".config/solana/id.json");
  const path = configured.startsWith("~") ? resolve(homedir(), configured.slice(2)) : configured;
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
}

const fixturePda = (fixtureId: number) => PublicKey.findProgramAddressSync(
  [Buffer.from("fixture"), new anchor.BN(fixtureId).toArrayLike(Buffer, "le", 8)], PROGRAM_ID,
)[0];

async function main() {
  const authority = loadAuthority();
  const connection = new Connection(RPC, "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(authority), { commitment: "confirmed" });
  const idl = JSON.parse(readFileSync(resolve(process.cwd(), "../lib/solana/edgedesk-idl.json"), "utf8"));
  const program = new anchor.Program(idl, provider);
  const [config] = PublicKey.findProgramAddressSync([Buffer.from("config")], PROGRAM_ID);

  if (!(await connection.getAccountInfo(config))) {
    const signature = await program.methods.initializeConfig().accounts({ config, authority: authority.publicKey, systemProgram: SystemProgram.programId }).rpc();
    console.log(`[program] initialized config ${config} tx=${signature}`);
  }

  const matches = (await q(
    `select id, home_team, away_team, kickoff, participant1_is_home from matches
     where kickoff > now() and kickoff is not null order by kickoff asc`,
  )).rows;
  let registered = 0;
  for (const match of matches) {
    const fixtureId = Number(match.id);
    if (!Number.isSafeInteger(fixtureId)) continue;
    const fixture = fixturePda(fixtureId);
    if (await connection.getAccountInfo(fixture)) continue;
    const kickoff = Math.floor(new Date(match.kickoff).getTime() / 1000);
    const participantOne = match.participant1_is_home ? match.home_team : match.away_team;
    const participantTwo = match.participant1_is_home ? match.away_team : match.home_team;
    const signature = await program.methods
      .registerFixture(new anchor.BN(fixtureId), String(participantOne).slice(0, 32), String(participantTwo).slice(0, 32), new anchor.BN(kickoff))
      .accounts({ config, fixture, authority: authority.publicKey, systemProgram: SystemProgram.programId })
      .rpc();
    console.log(`[program] registered ${match.home_team} vs ${match.away_team} fixture=${fixtureId} tx=${signature}`);
    registered++;
  }
  console.log(`[program] ready authority=${authority.publicKey} registered=${registered} existing=${matches.length - registered}`);
}

main().catch((error) => { console.error(error); process.exit(1); });
