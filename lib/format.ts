// Small display helpers.

/** Shorten a base58 pubkey / signature for compact display. */
export function shortKey(k: string, head = 4, tail = 4): string {
  if (k.length <= head + tail + 1) return k;
  return `${k.slice(0, head)}…${k.slice(-tail)}`;
}

/** Solana devnet explorer link for a tx signature. */
export function explorerTx(sig: string): string {
  return `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
}

export function clockLabel(minute: number, status: string): string {
  if (status === "ht") return "HT";
  if (status === "ft") return "FT";
  if (status === "scheduled") return "—";
  return `${minute}'`;
}
