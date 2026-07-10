// Dump the on-chain Txoracle IDL to disk and print the instructions/types we
// care about (subscribe, validate_odds, validate_stat + data structs). No SOL
// needed — this is a read-only chain query.

import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, "../../.secrets/txoracle-idl.json");
const PROGRAM = new PublicKey("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");

async function main() {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(Keypair.generate()), {});
  const idl = await anchor.Program.fetchIdl(PROGRAM, provider);
  if (!idl) throw new Error("no IDL on chain");
  writeFileSync(OUT, JSON.stringify(idl, null, 2));
  console.log("wrote", OUT);

  const wanted = ["subscribe", "validate_odds", "validate_stat", "validate_fixture"];
  for (const name of wanted) {
    const ix = (idl.instructions as any[]).find((i) => i.name === name);
    if (ix) console.log(`\n=== ${name} ===\nargs:`, JSON.stringify(ix.args), "\naccounts:", (ix.accounts as any[]).map((a) => a.name).join(", "));
  }
  const types = (idl as any).types ?? [];
  console.log("\n=== TYPE NAMES ===");
  console.log(types.map((t: any) => t.name).join(", "));
  // print any type that looks odds/score related
  for (const t of types) {
    if (/odds|score|stat|price|fixture|summary/i.test(t.name)) {
      console.log(`\n--- ${t.name} ---`, JSON.stringify(t.type, null, 0).slice(0, 600));
    }
  }
}
main().catch((e) => { console.error("dump-idl failed:", e?.message ?? e); process.exit(1); });
