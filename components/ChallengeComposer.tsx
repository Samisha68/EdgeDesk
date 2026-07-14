"use client";

import { useEffect, useMemo, useState } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { WalletButton } from "./WalletButton";
import {
  CONFIDENCE_OPTIONS, accountExplorer, createChallenge, fixturePda, programFor, readableProgramError,
  type PredictionChoice,
} from "@/lib/solana/edgedesk";

export function ChallengeComposer({ fixtureId, home, away, participant1IsHome }: { fixtureId: number; home: string; away: string; participant1IsHome: boolean }) {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const program = useMemo(() => wallet ? programFor(connection, wallet) : null, [connection, wallet]);
  const [invitee, setInvitee] = useState("");
  const [team, setTeam] = useState<0 | 1>(0);
  const [choice, setChoice] = useState<PredictionChoice>("yes");
  const [confidence, setConfidence] = useState(50);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ address: string; backup: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    connection.getAccountInfo(fixturePda(fixtureId)).then((account) => { if (active) setRegistered(!!account); }).catch(() => { if (active) setRegistered(false); });
    return () => { active = false; };
  }, [connection, fixtureId]);

  async function submit() {
    if (!program || !wallet) return;
    setBusy(true); setError(null);
    try {
      const invitedWallet = new PublicKey(invitee.trim());
      const participant = (participant1IsHome ? team : 1 - team) as 0 | 1;
      const made = await createChallenge({ program, owner: wallet.publicKey, invitee: invitedWallet, fixtureId, team: participant, choice, confidence });
      setResult({ address: made.challenge.toBase58(), backup: made.backup });
    } catch (e) {
      setError(readableProgramError(e));
    } finally { setBusy(false); }
  }

  if (registered === null) return <div className="panel p-4 text-sm text-[var(--muted)]">checking challenge availability…</div>;
  if (!registered) return <div className="panel p-4"><div className="text-sm font-semibold">Challenges closed</div><p className="mt-1 text-[13px] text-[var(--muted)]">This fixture is not registered as an upcoming match in the EdgeDesk program.</p></div>;

  if (!wallet) {
    return <div className="panel p-4"><div className="text-sm font-semibold">Challenge a friend</div><p className="mt-1 text-[13px] text-[var(--muted)]">Connect a wallet to make a hidden, immutable prediction.</p><div className="mt-3"><WalletButton /></div></div>;
  }

  if (result) {
    const share = typeof window === "undefined" ? "" : `${window.location.origin}/challenge/${result.address}`;
    return <div className="panel p-4">
      <div className="text-sm font-semibold text-[var(--pitch)]">Challenge committed on Solana</div>
      <label className="mono mt-3 block text-[11px] text-[var(--muted)]">SHARE LINK</label>
      <input readOnly value={share} className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--panel-2)] p-2 text-xs" onFocus={(e) => e.currentTarget.select()} />
      <label className="mono mt-3 block text-[11px] text-[var(--warn)]">REVEAL BACKUP — KEEP THIS</label>
      <textarea readOnly value={result.backup} className="mt-1 h-20 w-full resize-none rounded border border-[var(--warn)] bg-[var(--panel-2)] p-2 font-mono text-[10px]" onFocus={(e) => e.currentTarget.select()} />
      <p className="mt-2 text-[12px] text-[var(--muted)]">EdgeDesk cannot recover this backup. You need it if browser storage is cleared.</p>
      <a href={accountExplorer(result.address)} target="_blank" rel="noreferrer" className="mono mt-3 inline-block text-[11px] text-[var(--pitch)] underline">view commitment on Solana</a>
    </div>;
  }

  return <div className="panel p-4">
    <div className="text-sm font-semibold">Challenge a friend</div>
    <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">Both choices stay hidden until both wallets commit.</p>
    <label className="mono mt-3 block text-[11px] text-[var(--muted)]">FRIEND&apos;S WALLET</label>
    <input value={invitee} onChange={(e) => setInvitee(e.target.value)} placeholder="Solana address" className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--panel-2)] p-2 text-sm" />
    <div className="mt-3 grid grid-cols-2 gap-2">
      {[home, away].map((name, i) => <button key={name} onClick={() => setTeam(i as 0 | 1)} className={`rounded border p-2 text-sm ${team === i ? "border-[var(--pitch)] bg-[var(--panel-2)]" : "border-[var(--border)]"}`}>{name} to score</button>)}
    </div>
    <div className="mt-3 flex gap-2">
      {(["yes", "no"] as const).map((v) => <button key={v} onClick={() => setChoice(v)} className={`flex-1 rounded border p-2 text-sm uppercase ${choice === v ? "border-[var(--pitch)] text-[var(--pitch)]" : "border-[var(--border)]"}`}>{v}</button>)}
    </div>
    <label className="mono mt-3 block text-[11px] text-[var(--muted)]">CONFIDENCE</label>
    <div className="mt-1 grid grid-cols-4 gap-1">{CONFIDENCE_OPTIONS.map((v) => <button key={v} onClick={() => setConfidence(v)} className={`rounded border py-2 font-mono text-xs ${confidence === v ? "border-[var(--warn)] text-[var(--warn)]" : "border-[var(--border)]"}`}>{v}</button>)}</div>
    <button disabled={busy || invitee.trim().length < 32} onClick={submit} className="mt-4 w-full rounded-md bg-[var(--pitch)] px-3 py-2 text-sm font-semibold text-black disabled:opacity-40">{busy ? "signing commitment…" : "Commit & create challenge"}</button>
    {error ? <p className="mt-2 text-[12px] text-[var(--down)]">{error}</p> : null}
  </div>;
}
