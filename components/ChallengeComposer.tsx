"use client";

import { useEffect, useMemo, useState } from "react";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { Check, Copy, LockKeyhole, Send, ShieldCheck, UserRoundPlus } from "lucide-react";
import { WalletButton } from "./WalletButton";
import { TeamMark } from "./TeamMark";
import { CONFIDENCE_OPTIONS, accountExplorer, createChallenge, fixturePda, programFor, readableProgramError, type PredictionChoice } from "@/lib/solana/edgedesk";

export function ChallengeComposer({ fixtureId, home, away, homeCode, awayCode, participant1IsHome }: { fixtureId: number; home: string; away: string; homeCode: string; awayCode: string; participant1IsHome: boolean }) {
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

  useEffect(() => { let active = true; connection.getAccountInfo(fixturePda(fixtureId)).then(account => { if (active) setRegistered(!!account); }).catch(() => { if (active) setRegistered(false); }); return () => { active = false; }; }, [connection, fixtureId]);

  async function submit() {
    if (!program || !wallet) return;
    setBusy(true); setError(null);
    try {
      const invitedWallet = new PublicKey(invitee.trim());
      const participant = (participant1IsHome ? team : 1 - team) as 0 | 1;
      const made = await createChallenge({ program, owner: wallet.publicKey, invitee: invitedWallet, fixtureId, team: participant, choice, confidence });
      setResult({ address: made.challenge.toBase58(), backup: made.backup });
    } catch (nextError) { setError(readableProgramError(nextError)); }
    finally { setBusy(false); }
  }

  if (registered === null) return <div className="challenge-composer challenge-composer--loading"><span />Checking challenge availability…</div>;
  if (!registered) return <div className="challenge-composer challenge-closed"><ShieldCheck size={24} /><h3>Predictions are closed</h3><p>This fixture is not open for new challenges, but you can still follow the match.</p></div>;
  if (!wallet) return <div className="challenge-composer challenge-connect"><span className="composer-icon"><UserRoundPlus size={23} /></span><span className="section-kicker">Friend challenge</span><h2>Think you know what happens?</h2><p>Connect your wallet, make a hidden prediction, and send it to one friend.</p><WalletButton /><div className="privacy-note"><LockKeyhole size={14} />Your choice stays hidden until both of you commit.</div></div>;

  if (result) {
    const share = typeof window === "undefined" ? "" : `${window.location.origin}/challenge/${result.address}`;
    return <div className="challenge-composer challenge-success"><span className="success-mark"><Check size={24} /></span><span className="section-kicker">Challenge ready</span><h2>Send it to your friend.</h2><p>Your prediction is locked. Their choice will stay hidden until both sides commit.</p><label>Challenge link</label><div className="copy-field"><input readOnly value={share} onFocus={event => event.currentTarget.select()} /><button type="button" title="Copy challenge link" onClick={() => navigator.clipboard.writeText(share)}><Copy size={17} /></button></div><details><summary>Keep a reveal backup</summary><textarea readOnly value={result.backup} onFocus={event => event.currentTarget.select()} /><p>EdgeDesk cannot recover this if browser storage is cleared.</p></details><a href={accountExplorer(result.address)} target="_blank" rel="noreferrer" className="editorial-link">View the commitment on Solana</a></div>;
  }

  const teams = [{ name: home, code: homeCode }, { name: away, code: awayCode }];
  return <div className="challenge-composer">
    <span className="section-kicker">Friend challenge</span><h2>Make your prediction.</h2><p>Pick a side and decide how much confidence to put behind it.</p>
    <label htmlFor="friend-wallet">Friend&apos;s wallet</label><div className="address-input"><UserRoundPlus size={17} /><input id="friend-wallet" value={invitee} onChange={event => setInvitee(event.target.value)} placeholder="Paste their Solana address" /></div>
    <fieldset><legend>Will this team score?</legend><div className="team-choice">{teams.map(({ name, code }, index) => <button type="button" key={name} aria-pressed={team === index} onClick={() => setTeam(index as 0 | 1)}><TeamMark code={code} name={name} /><span>{name}</span>{team === index ? <Check size={16} /> : null}</button>)}</div></fieldset>
    <fieldset><legend>Your answer</legend><div className="segmented-control">{(["yes", "no"] as const).map(value => <button type="button" key={value} aria-pressed={choice === value} onClick={() => setChoice(value)}>{value === "yes" ? "Yes, they score" : "No, they don't"}</button>)}</div></fieldset>
    <fieldset><legend>Confidence</legend><div className="confidence-options">{CONFIDENCE_OPTIONS.map(value => <button type="button" key={value} aria-pressed={confidence === value} onClick={() => setConfidence(value)}><strong>{value}</strong><span>{value <= 25 ? "Cautious" : value <= 50 ? "Steady" : value <= 75 ? "Bold" : "All in"}</span></button>)}</div></fieldset>
    <button disabled={busy || invitee.trim().length < 32} onClick={submit} className="primary-button composer-submit">{busy ? "Locking prediction…" : <>Create challenge<Send size={17} /></>}</button>
    <div className="privacy-note"><LockKeyhole size={14} />Signed by your wallet. Hidden until both sides commit.</div>
    {error ? <p className="form-error">{error}</p> : null}
  </div>;
}
