import assert from "node:assert/strict";
import test from "node:test";
import { PublicKey } from "@solana/web3.js";
import { commitmentHash, isBlockhashError } from "../lib/solana/edgedesk";

test("TypeScript commitment matches the Rust canonical vector", async () => {
  const challenge = new PublicKey(new Uint8Array(32).fill(2));
  const owner = new PublicKey(new Uint8Array(32).fill(3));
  const salt = new Uint8Array(32).fill(4);
  const hash = await commitmentHash(challenge, owner, "yes", 75, salt);
  assert.equal(Buffer.from(hash).toString("hex"), "950b2ca041d3ecadf12366bed7e7fb2e5d2a83962d69078753aa9246a0aae806");
});

test("choice is included in the commitment", async () => {
  const challenge = new PublicKey(new Uint8Array(32).fill(2));
  const owner = new PublicKey(new Uint8Array(32).fill(3));
  const salt = new Uint8Array(32).fill(4);
  const yes = await commitmentHash(challenge, owner, "yes", 75, salt);
  const no = await commitmentHash(challenge, owner, "no", 75, salt);
  assert.notDeepEqual(yes, no);
});

test("recognizes wallet and RPC blockhash failures", () => {
  assert.equal(isBlockhashError(new Error("Blockhash is invalid or cannot be validated")), true);
  assert.equal(isBlockhashError({ message: "BlockhashNotFound" }), true);
  assert.equal(isBlockhashError(new Error("User rejected the request")), false);
});
