import assert from "node:assert/strict";
import test from "node:test";
import { isValidSolanaAddress } from "../lib/solana/address";

// Regression: ISSUE-002 — malformed challenge addresses had no validation feedback
// Found by /qa on 2026-07-18
// Report: .gstack/qa-reports/qa-report-localhost-2026-07-18.md
test("rejects malformed challenge addresses", () => {
  assert.equal(isValidSolanaAddress("not-a-solana-address"), false);
  assert.equal(isValidSolanaAddress(""), false);
});

test("accepts a valid Solana public key with surrounding whitespace", () => {
  assert.equal(isValidSolanaAddress(" 2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR "), true);
});
