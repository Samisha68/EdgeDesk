"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { ArrowLeft, Check, CircleCheck, Clock3, Eye, EyeOff, LockKeyhole, RotateCcw, ShieldCheck, Trophy, X } from "lucide-react";
import { WalletButton } from "@/components/WalletButton";
import { TeamMark } from "@/components/TeamMark";
import { CONFIDENCE_OPTIONS, acceptChallenge, accountExplorer, cancelOpenChallenge, decodeSecret, enumName, expireChallenge, loadRevealSecret, programFor, readableProgramError, readonlyProgram, reconcileChallenge, revealPrediction, type ChallengeAccount, type FixtureAccount, type PredictionAccount, type PredictionChoice } from "@/lib/solana/edgedesk";

interface ViewState { challenge: ChallengeAccount; fixture: FixtureAccount; challengerPrediction: PredictionAccount; inviteePrediction: PredictionAccount | null }
const short = (key: PublicKey) => `${key.toBase58().slice(0, 4)}…${key.toBase58().slice(-4)}`;
const teamCode = (name: string) => name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
const visibleStatuses = new Set(["revealed", "settling", "finalized"]);
const humanStatus = (status: string) => ({ open: "Waiting for friend", committed: "Ready to reveal", revealed: "Predictions revealed", settling: "Checking the result", finalized: "Result verified", cancelled: "Cancelled", expired: "Expired" } as Record<string, string>)[status] ?? status;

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
      const inviteePrediction = challenge.inviteePrediction.equals(PublicKey.default) ? null : await (read.account as any).prediction.fetch(challenge.inviteePrediction) as PredictionAccount;
      setState({ challenge, fixture, challengerPrediction, inviteePrediction });
    } catch (error) { setMessage(error instanceof Error ? error.message : "Challenge not found"); }
    finally { setLoading(false); }
  }, [challengeKey, read]);
  useEffect(() => { load(); const timer = window.setInterval(load, 8_000); return () => window.clearInterval(timer); }, [load]);

  async function accept() { if (!write || !wallet || !challengeKey) return; setBusy(true); setMessage(null); try { const result = await acceptChallenge({ program: write, challenge: challengeKey, owner: wallet.publicKey, choice, confidence }); setCreatedBackup(result.backup); setMessage("Your prediction is locked. Keep the reveal backup below."); await load(); } catch (error) { setMessage(readableProgramError(error)); } finally { setBusy(false); } }
  async function reveal() { if (!write || !wallet || !challengeKey) return; setBusy(true); setMessage(null); try { await revealPrediction(write, challengeKey, wallet.publicKey, backup.trim() ? decodeSecret(backup) : undefined); setMessage("Your prediction is now visible."); await load(); } catch (error) { setMessage(readableProgramError(error)); } finally { setBusy(false); } }
  async function recover(action: "cancel" | "expire" | "reconcile") { if (!write || !wallet || !challengeKey) return; setBusy(true); setMessage(null); try { if (action === "cancel") await cancelOpenChallenge(write, challengeKey, wallet.publicKey); if (action === "expire") await expireChallenge(write, challengeKey); if (action === "reconcile") await reconcileChallenge(write, challengeKey); setMessage(action === "reconcile" ? "Both reveals are confirmed. The result can be checked after kickoff." : "Locked confidence has been returned."); if (action === "cancel") setState(null); else await load(); } catch (error) { setMessage(readableProgramError(error)); } finally { setBusy(false); } }

  if (loading) return <div className="page-shell"><div className="challenge-page-loading"><span /><span /></div></div>;
  if (!challengeKey || !state) return <div className="page-shell"><Link href="/terminal" className="back-link"><ArrowLeft size={16} />Matches</Link><div className="empty-matchday"><div><h2>Challenge unavailable</h2><p>{message ?? "This challenge address is not valid."}</p></div></div></div>;

  const status = enumName(state.challenge.status);
  const result = enumName(state.challenge.result);
  const team = state.challenge.team === 0 ? state.fixture.participantOneTeam : state.fixture.participantTwoTeam;
  const opponent = state.challenge.team === 0 ? state.fixture.participantTwoTeam : state.fixture.participantOneTeam;
  const isInvitee = !!wallet?.publicKey.equals(state.challenge.invitee);
  const isParticipant = !!wallet && (wallet.publicKey.equals(state.challenge.challenger) || isInvitee);
  const ownPrediction = wallet ? (wallet.publicKey.equals(state.challenge.challenger) ? state.challengerPrediction : state.inviteePrediction) : null;
  const canAccept = isInvitee && status === "open";
  const canReveal = isParticipant && status === "committed" && ownPrediction && enumName(ownPrediction.status) === "committed";
  const localSecret = wallet && challengeKey ? loadRevealSecret(challengeKey, wallet.publicKey) : null;
  const kickoffPassed = Date.now() >= state.challenge.kickoff.toNumber() * 1000;
  const bothRevealed = !!state.inviteePrediction && enumName(state.challengerPrediction.status) === "revealed" && enumName(state.inviteePrediction.status) === "revealed";
  const canCancel = !!wallet?.publicKey.equals(state.challenge.challenger) && status === "open" && !kickoffPassed;
  const canReconcile = isParticipant && status === "committed" && bothRevealed;
  const canExpire = isParticipant && kickoffPassed && (status === "open" || (status === "committed" && !bothRevealed));

  return <div className="page-shell challenge-page">
    <Link href="/terminal" className="back-link"><ArrowLeft size={16} />All matches</Link>
    <section className="challenge-hero reveal">
      <div className="challenge-hero__match"><div><TeamMark code={teamCode(team)} name={team} large /><span>{team}</span></div><i>vs</i><div><TeamMark code={teamCode(opponent)} name={opponent} large /><span>{opponent}</span></div></div>
      <span className={`state-badge ${status === "finalized" ? "state-badge--verified" : status === "open" || status === "committed" ? "state-badge--pending" : ""}`}>{status === "finalized" ? <CircleCheck size={14} /> : <Clock3 size={14} />}{humanStatus(status)}</span>
      <h1>Will {team} score?</h1><p>The answers stay hidden until both friends have committed.</p>
      <div className="challenge-deadline"><LockKeyhole size={14} />Predictions close {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(state.challenge.kickoff.toNumber() * 1000))}</div>
    </section>

    <ChallengeProgress status={status} />
    <section className="prediction-duel reveal reveal-delay-1">
      <Player side="Challenger" wallet={state.challenge.challenger} prediction={state.challengerPrediction} visible={visibleStatuses.has(status)} result={result === "challengerWon" ? "winner" : status === "finalized" ? "finished" : undefined} />
      <div className="duel-mark">VS</div>
      <Player side="Invited friend" wallet={state.challenge.invitee} prediction={state.inviteePrediction} visible={visibleStatuses.has(status)} result={result === "inviteeWon" ? "winner" : status === "finalized" ? "finished" : undefined} />
    </section>

    <section className="challenge-action reveal reveal-delay-2">
      {!wallet ? <div className="action-connect"><EyeOff size={28} /><div><h2>You&apos;re viewing the challenge</h2><p>Connect the invited wallet to join or reveal a prediction.</p></div><WalletButton /></div> : null}
      {canAccept ? <AcceptAction choice={choice} setChoice={setChoice} confidence={confidence} setConfidence={setConfidence} busy={busy} accept={accept} /> : null}
      {canReveal ? <div className="action-card"><span className="action-icon"><Eye size={22} /></span><span className="section-kicker">Both sides are locked</span><h2>Reveal your prediction.</h2><p>Your answer cannot change now. Revealing lets the challenge move to the result.</p>{!localSecret ? <textarea value={backup} onChange={event => setBackup(event.target.value)} placeholder="Paste your reveal backup" /> : <div className="secret-found"><Check size={16} />Reveal secret found on this device</div>}<button disabled={busy || (!localSecret && !backup.trim())} onClick={reveal} className="primary-button">{busy ? "Revealing…" : "Reveal prediction"}</button></div> : null}
      {createdBackup ? <details className="backup-disclosure" open><summary>Save your reveal backup</summary><textarea readOnly value={createdBackup} onFocus={event => event.currentTarget.select()} /><p>This is the only recovery copy. EdgeDesk cannot recreate it.</p></details> : null}
      {status === "revealed" || status === "settling" ? <div className="result-wait"><span className="action-icon"><ShieldCheck size={22} /></span><div><span className="section-kicker">Both predictions are visible</span><h2>{kickoffPassed ? "Checking the final result." : "Now the match decides."}</h2><p>TxLINE supplies the score proof. EdgeDesk cannot choose or edit the outcome.</p></div></div> : null}
      {status === "finalized" ? <div className="result-final"><Trophy size={30} /><div><span className="section-kicker">Verified result</span><h2>{result === "draw" ? "This one ends level." : result === "challengerWon" ? "The challenger wins." : "The invited friend wins."}</h2><p>Reputation and confidence have been updated on-chain.</p></div><Link href={`/proof?challenge=${challengeKey.toBase58()}`} className="secondary-button">Why this result?</Link></div> : null}
      {canReconcile ? <button disabled={busy} onClick={() => recover("reconcile")} className="secondary-button recovery-action"><RotateCcw size={16} />Retry reveal confirmation</button> : null}
      {canCancel ? <button disabled={busy} onClick={() => recover("cancel")} className="quiet-action"><X size={15} />Cancel challenge and return confidence</button> : null}
      {canExpire ? <button disabled={busy} onClick={() => recover("expire")} className="secondary-button recovery-action"><RotateCcw size={16} />Close expired challenge</button> : null}
      {message ? <div className="challenge-message">{message}</div> : null}
    </section>
    <footer className="challenge-evidence-link"><span>Challenge record</span><a href={accountExplorer(challengeKey)} target="_blank" rel="noreferrer">View on Solana</a></footer>
  </div>;
}

function ChallengeProgress({ status }: { status: string }) {
  const states = ["open", "committed", "revealed", "finalized"];
  const current = status === "settling" ? 2 : Math.max(0, states.indexOf(status));
  return <div className="challenge-progress" aria-label="Challenge progress">{["Invited", "Both locked", "Revealed", "Verified"].map((label, index) => <div key={label} className={index <= current ? "is-complete" : ""}><span>{index < current || status === "finalized" ? <Check size={13} /> : index + 1}</span><small>{label}</small></div>)}</div>;
}

function Player({ side, wallet, prediction, visible, result }: { side: string; wallet: PublicKey; prediction: PredictionAccount | null; visible: boolean; result?: "winner" | "finished" }) {
  const predictionStatus = prediction ? enumName(prediction.status) : "waiting";
  return <article className={`duel-player ${result === "winner" ? "duel-player--winner" : ""}`}><div className="duel-player__top"><span>{side}</span>{result === "winner" ? <span className="winner-label"><Trophy size={13} />Winner</span> : null}</div><div className="wallet-avatar">{wallet.toBase58().slice(0, 2)}</div><strong>{short(wallet)}</strong>{visible && prediction ? <div className="revealed-pick"><b>{prediction.choice ? "YES" : "NO"}</b><span>{prediction.confidence} confidence</span></div> : <div className="hidden-pick"><EyeOff size={18} /><span>{prediction ? predictionStatus === "committed" ? "Prediction locked" : predictionStatus : "Waiting to join"}</span></div>}{prediction && predictionStatus === "settled" ? <span className={`prediction-result ${prediction.correct ? "is-correct" : ""}`}>{prediction.correct ? "Correct prediction" : "Missed prediction"}</span> : null}</article>;
}

function AcceptAction({ choice, setChoice, confidence, setConfidence, busy, accept }: { choice: PredictionChoice; setChoice: (choice: PredictionChoice) => void; confidence: number; setConfidence: (confidence: number) => void; busy: boolean; accept: () => void }) {
  return <div className="action-card"><span className="action-icon"><EyeOff size={22} /></span><span className="section-kicker">You&apos;ve been challenged</span><h2>What&apos;s your call?</h2><p>Your friend cannot see this until both predictions are locked.</p><fieldset><legend>Your answer</legend><div className="segmented-control">{(["yes", "no"] as const).map(value => <button type="button" key={value} aria-pressed={choice === value} onClick={() => setChoice(value)}>{value === "yes" ? "Yes, they score" : "No, they don't"}</button>)}</div></fieldset><fieldset><legend>Confidence</legend><div className="confidence-options">{CONFIDENCE_OPTIONS.map(value => <button type="button" key={value} aria-pressed={confidence === value} onClick={() => setConfidence(value)}><strong>{value}</strong><span>{value <= 25 ? "Cautious" : value <= 50 ? "Steady" : value <= 75 ? "Bold" : "All in"}</span></button>)}</div></fieldset><button disabled={busy} onClick={accept} className="primary-button">{busy ? "Locking…" : "Accept and lock prediction"}</button></div>;
}
