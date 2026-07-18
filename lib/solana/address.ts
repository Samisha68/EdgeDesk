import { PublicKey } from "@solana/web3.js";

export function isValidSolanaAddress(value: string): boolean {
  try {
    new PublicKey(value.trim());
    return true;
  } catch {
    return false;
  }
}
