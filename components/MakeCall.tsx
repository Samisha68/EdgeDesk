"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletButton } from "./WalletButton";

export function MakeCall({
  matchId, home, away, onMade,
}: {
  matchId: string; home: string; away: string; onMade: () => void;
}) {
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function call(side: "home" | "away") {
    if (!publicKey) return;
    setBusy(side);
    setMsg(null);
    try {
      const r = await fetch("/api/calls", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58(), matchId, side }),
      });
      const j = await r.json();
      if (j.ok) {
        setMsg({ text: `Call made: ${j.claim}. It settles by proof when the match ends.`, ok: true });
        onMade();
      } else {
        setMsg({ text: j.error ?? "couldn't make the call", ok: false });
      }
    } catch {
      setMsg({ text: "network error", ok: false });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="panel p-4">
      <div className="text-sm font-semibold">Make your own call</div>
      {!publicKey ? (
        <>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
            Connect a wallet, then call a side to score. When the match ends the blockchain
            settles it — win or lose, proven. It becomes part of your own track record that
            nobody can fake.
          </p>
          <div className="mt-3"><WalletButton /></div>
        </>
      ) : (
        <>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
            Call a side to score. When the match ends, the blockchain settles it and it joins
            your record on the leaderboard.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              disabled={busy !== null}
              onClick={() => call("home")}
              className="flex-1 rounded-md bg-[var(--pitch)] px-3 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
            >
              {busy === "home" ? "…" : `${home} to score`}
            </button>
            <button
              disabled={busy !== null}
              onClick={() => call("away")}
              className="flex-1 rounded-md bg-[var(--pitch)] px-3 py-2 text-sm font-semibold text-black hover:opacity-90 disabled:opacity-50"
            >
              {busy === "away" ? "…" : `${away} to score`}
            </button>
          </div>
        </>
      )}
      {msg ? (
        <div className="mt-2 text-[12px]" style={{ color: msg.ok ? "var(--up)" : "var(--down)" }}>
          {msg.text}
        </div>
      ) : null}
    </div>
  );
}
