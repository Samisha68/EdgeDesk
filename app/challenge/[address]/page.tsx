"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { WalletButton } from "@/components/WalletButton";
import {
  CONFIDENCE_OPTIONS, acceptChallenge, accountExplorer, cancelOpenChallenge, decodeSecret,
  enumName, expireChallenge, loadRevealSecret, programFor, readableProgramError,
  readonlyProgram, reconcileChallenge, revealPrediction,
  type ChallengeAccount, type FixtureAccount, type PredictionAccount, type PredictionChoice,
} from "@/lib/solana/edgedesk";

interface ViewState {
  challenge: ChallengeAccount;
  fixture: FixtureAccount;
  challengerPrediction: PredictionAccount;
  inviteePrediction: PredictionAccount | null;
}

const short = (p: PublicKey) => `${p.toBase58().slice(0, 4)}…${p.toBase58().slice(-4)}`;

export default function ChallengePage() {
  const { address } = useParams<{ address: string }>();
  const challengeKey = useMemo(() => { try { return new PublicKey(address); } catch { return null; } }, [address]);
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  const read = useMemo(() => readonlyProgram(connection), [connection]);
  const write = useMemo(() => wallet ? programFor(connection, wallet) : null, [connection, wallet]);
  const [state, setState] = useState<ViewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [choice, setChoice] = useState<PredictionChoice>("yes");
  const [confidence, setConfidence] = useState(50);
  const [backup, setBackup] = useState("");
  const [createdBackup, setCreatedBackup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!challengeKey) { setLoading(false); return; }
    try {
      const challenge = await (read.account as any).challenge.fetch(challengeKey) as ChallengeAccount;
      const fixture = await (read.account as any).fixture.fetch(challenge.fixture) as FixtureAccount;
      const challengerPrediction = await (read.account as any).prediction.fetch(challenge.challengerPrediction) as PredictionAccount;
      const inviteePrediction = challenge.inviteePrediction.equals(PublicKey.default)
        ? null
        : await (read.account as any).prediction.fetch(challenge.inviteePrediction) as PredictionAccount;
      setState({ challenge, fixture, challengerPrediction, inviteePrediction });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Challenge not found");
    } finally { setLoading(false); }
  }, [challengeKey, read]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 8_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function accept() {
    if (!write || !wallet || !challengeKey) return;
    setBusy(true); setMessage(null);
    try {
      const result = await acceptChallenge({ program: write, challenge: challengeKey, owner: wallet.publicKey, choice, confidence });
      setCreatedBackup(result.backup);
      setMessage("Your hidden prediction is committed. Keep the reveal backup below.");
      await load();
    } catch (e) { setMessage(readableProgramError(e)); }
    finally { setBusy(false); }
  }

  async function reveal() {
    if (!write || !wallet || !challengeKey) return;
    setBusy(true); setMessage(null);
    try {
      const imported = backup.trim() ? decodeSecret(backup) : undefined;
      await revealPrediction(write, challengeKey, wallet.publicKey, imported);
      setMessage("Prediction revealed on Solana.");
      await load();
    } catch (e) { setMessage(readableProgramError(e)); }
    finally { setBusy(false); }
  }

  async function recover(action: "cancel" | "expire" | "reconcile") {
    if (!write || !wallet || !challengeKey) return;
    setBusy(true); setMessage(null);
    try {
      if (action === "cancel") await cancelOpenChallenge(write, challengeKey, wallet.publicKey);
      if (action === "expire") await expireChallenge(write, challengeKey);
      if (action === "reconcile") await reconcileChallenge(write, challengeKey);
      setMessage(action === "cancel"
        ? "Challenge cancelled. Locked confidence was returned."
        : action === "expire"
          ? "Challenge expired. Locked confidence was returned."
          : "Both reveals confirmed. Settlement can proceed after kickoff.");
      if (action === "cancel") setState(null);
      else await load();
    } catch (e) { setMessage(readableProgramError(e)); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="mx-auto max-w-3xl px-4 py-10 text-[var(--muted)]">loading challenge…</div>;
  if (!challengeKey || !state) return <div className="mx-auto max-w-3xl px-4 py-10"><h1>Challenge unavailable</h1><p className="mt-3 text-[var(--muted)]">{message ?? "This is not a valid challenge address."}</p></div>;

  const status = enumName(state.challenge.status);
  const team = state.challenge.team === 0 ? state.fixture.participantOneTeam : state.fixture.participantTwoTeam;
  const isInvitee = !!wallet?.publicKey.equals(state.challenge.invitee);
  const isParticipant = !!wallet && (wallet.publicKey.equals(state.challenge.challenger) || isInvitee);
  const ownPrediction = wallet ? (wallet.publicKey.equals(state.challenge.challenger) ? state.challengerPrediction : state.inviteePrediction) : null;
  const canAccept = isInvitee && status === "open";
  const canReveal = isParticipant && status === "committed" && ownPrediction && enumName(ownPrediction.status) === "committed";
  const localSecret = wallet && challengeKey ? loadRevealSecret(challengeKey, wallet.publicKey) : null;
  const kickoffPassed = Date.now() >= state.challenge.kickoff.toNumber() * 1000;
  const bothRevealed = !!state.inviteePrediction
    && enumName(state.challengerPrediction.status) === "revealed"
    && enumName(state.inviteePrediction.status) === "revealed";
  const canCancel = !!wallet?.publicKey.equals(state.challenge.challenger) && status === "open" && !kickoffPassed;
  const canReconcile = isParticipant && status === "committed" && bothRevealed;
  const canExpire = isParticipant && kickoffPassed && (status === "open" || (status === "committed" && !bothRevealed));

  return <div className="mx-auto max-w-3xl px-4 py-10">
    <Link href="/terminal" className="mono text-[12px] text-[var(--muted)]">← live matches</Link>
    <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
      <div><div className="pill mb-3">friend challenge · {status}</div><h1>Will {team} score?</h1><p className="mt-2 text-[var(--muted)]">{state.fixture.participantOneTeam} vs {state.fixture.participantTwoTeam}</p><p className="mono mt-2 text-[11px] text-[var(--muted)]">commit and reveal before {new Date(state.challenge.kickoff.toNumber() * 1000).toLocaleString()}</p></div>
      <a href={accountExplorer(challengeKey)} target="_blank" rel="noreferrer" className="mono text-[11px] text-[var(--pitch)] underline">view Solana account</a>
    </div>

    <div className="mt-7 grid gap-3 sm:grid-cols-2">
      <Player label="CHALLENGER" wallet={state.challenge.challenger} prediction={state.challengerPrediction} visible={status === "revealed" || status === "settling" || status === "finalized"} />
      <Player label="INVITED FRIEND" wallet={state.challenge.invitee} prediction={state.inviteePrediction} visible={status === "revealed" || status === "settling" || status === "finalized"} />
    </div>

    {!wallet ? <div className="panel mt-5 p-4"><p className="mb-3 text-sm text-[var(--muted)]">Connect the invited wallet to accept or reveal.</p><WalletButton /></div> : null}

    {canAccept ? <section className="panel mt-5 p-4">
      <h2 className="text-lg">Make your hidden prediction</h2>
      <div className="mt-3 flex gap-2">{(["yes", "no"] as const).map(v => <button key={v} onClick={() => setChoice(v)} className={`flex-1 rounded border p-3 uppercase ${choice === v ? "border-[var(--pitch)] text-[var(--pitch)]" : "border-[var(--border)]"}`}>{v}</button>)}</div>
      <div className="mt-3 grid grid-cols-4 gap-2">{CONFIDENCE_OPTIONS.map(v => <button key={v} onClick={() => setConfidence(v)} className={`rounded border py-2 font-mono text-xs ${confidence === v ? "border-[var(--warn)] text-[var(--warn)]" : "border-[var(--border)]"}`}>{v}</button>)}</div>
      <button disabled={busy} onClick={accept} className="mt-4 w-full rounded bg-[var(--pitch)] p-2.5 font-semibold text-black disabled:opacity-50">{busy ? "signing…" : "Accept & commit"}</button>
    </section> : null}

    {createdBackup ? <section className="mt-4 rounded border border-[var(--warn)] p-4"><div className="mono text-[11px] text-[var(--warn)]">SAVE YOUR REVEAL BACKUP</div><textarea readOnly value={createdBackup} onFocus={e => e.currentTarget.select()} className="mt-2 h-24 w-full bg-transparent font-mono text-[10px]" /><p className="text-xs text-[var(--muted)]">EdgeDesk cannot recover this.</p></section> : null}

    {canReveal ? <section className="panel mt-5 p-4"><h2 className="text-lg">Reveal your prediction</h2><p className="mt-1 text-sm text-[var(--muted)]">Both commitments are locked. Revealing now cannot change either choice.</p>{!localSecret ? <textarea value={backup} onChange={e => setBackup(e.target.value)} placeholder="Paste reveal backup" className="mt-3 h-24 w-full rounded border border-[var(--border)] bg-[var(--panel-2)] p-2 font-mono text-[10px]" /> : null}<button disabled={busy || (!localSecret && !backup.trim())} onClick={reveal} className="mt-3 w-full rounded bg-[var(--pitch)] p-2.5 font-semibold text-black disabled:opacity-50">{busy ? "revealing…" : "Reveal on Solana"}</button></section> : null}

    {canReconcile ? <button disabled={busy} onClick={() => recover("reconcile")} className="mt-4 w-full rounded border border-[var(--warn)] p-2.5 text-sm font-semibold text-[var(--warn)] disabled:opacity-50">Retry reveal confirmation</button> : null}
    {canCancel ? <button disabled={busy} onClick={() => recover("cancel")} className="mt-4 w-full rounded border border-[var(--border)] p-2.5 text-sm text-[var(--muted)] disabled:opacity-50">Cancel invitation and release confidence</button> : null}
    {canExpire ? <button disabled={busy} onClick={() => recover("expire")} className="mt-4 w-full rounded border border-[var(--warn)] p-2.5 text-sm font-semibold text-[var(--warn)] disabled:opacity-50">Expire challenge and release confidence</button> : null}

    {message ? <p className="mt-4 text-sm text-[var(--warn)]">{message}</p> : null}
    {status === "revealed" || status === "settling" ? <div className="panel mt-5 p-4"><div className="text-sm font-semibold">Waiting for TxLINE settlement</div><p className="mt-1 text-[13px] text-[var(--muted)]">After kickoff, the worker submits the match proof to the Anchor program. No EdgeDesk admin can choose the result.</p></div> : null}
  </div>;
}

function Player({ label, wallet, prediction, visible }: { label: string; wallet: PublicKey; prediction: PredictionAccount | null; visible: boolean }) {
  const status = prediction ? enumName(prediction.status) : "not committed";
  return <div className="panel p-4"><div className="mono text-[10px] text-[var(--muted)]">{label}</div><div className="mt-1 text-sm">{short(wallet)}</div><div className="mt-3 text-[13px] text-[var(--muted)]">{visible && prediction ? `${prediction.choice ? "YES" : "NO"} · confidence ${prediction.confidence}` : status}</div>{prediction && status === "settled" ? <div className={`mt-2 text-sm font-semibold ${prediction.correct ? "text-[var(--pitch)]" : "text-[var(--down)]"}`}>{prediction.correct ? "correct" : "miss"}</div> : null}</div>;
}
