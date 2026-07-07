"use client";

import dynamic from "next/dynamic";

// Wallet button is client-only; SSR would mismatch on the connected state.
const WalletMultiButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false, loading: () => <div className="pill mono">wallet</div> },
);

export function WalletButton() {
  return <WalletMultiButton />;
}
