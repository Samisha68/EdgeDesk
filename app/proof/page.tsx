"use client";

import { useEffect, useMemo, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { Check, CircleCheck, Clock3, ExternalLink, FileKey2, Search, ShieldCheck } from "lucide-react";
import { TeamMark } from "@/components/TeamMark";
import { accountExplorer, bytesToHex, enumName, readonlyProgram, settlementEvidence, transactionExplorer, type ChallengeAccount, type FixtureAccount, type PredictionAccount, type SettlementEvidence } from "@/lib/solana/edgedesk";
import { isValidSolanaAddress } from "@/lib/solana/address";

interface Receipt { challenge: ChallengeAccount; fixture: FixtureAccount; challenger: PredictionAccount; invitee: PredictionAccount | null; evidence: SettlementEvidence }
const teamCode = (name: string) => name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();

export default function ProofPage() {
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const [address, setAddress] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const trimmedAddress = address.trim();
  const invalidAddress = trimmedAddress.length > 0 && !isValidSolanaAddress(trimmedAddress);

  async function inspect(raw = address) {
    setLoading(true); setError(null); setReceipt(null);
    try {
      const key = new PublicKey(raw.trim());
      const challenge = await (program.account as any).challenge.fetch(key) as ChallengeAccount;
      const fixture = await (program.account as any).fixture.fetch(challenge.fixture) as FixtureAccount;
      const challenger = await (program.account as any).prediction.fetch(challenge.challengerPrediction) as PredictionAccount;
      const invitee = challenge.inviteePrediction.equals(PublicKey.default) ? null : await (program.account as any).prediction.fetch(challenge.inviteePrediction) as PredictionAccount;
      const evidence = await settlementEvidence(connection, key);
      setReceipt({ challenge, fixture, challenger, invitee, evidence });
    } catch (nextError) { setError(nextError instanceof Error ? nextError.message : String(nextError)); }
    finally { setLoading(false); }
  }
  useEffect(() => { const initial = new URLSearchParams(window.location.search).get("challenge"); if (initial) { setAddress(initial); inspect(initial); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="page-shell proof-page">
    <header className="page-lead reveal"><span className="eyebrow">Integrity Explorer</span><h1>See why a result counts.</h1><p>Start with a challenge address. We&apos;ll show the human result first, then the commitments and TxLINE evidence behind it.</p><div className="proof-search"><Search size={19} /><input value={address} onChange={event => setAddress(event.target.value)} placeholder="Paste a challenge address" aria-invalid={invalidAddress} aria-describedby={invalidAddress ? "proof-address-error" : undefined} /><button onClick={() => inspect()} disabled={loading || !trimmedAddress || invalidAddress} className="primary-button">{loading ? "Checking…" : "Verify"}</button></div>{invalidAddress ? <div id="proof-address-error" className="form-error">Enter a valid Solana challenge address.</div> : error ? <div className="form-error">We couldn&apos;t read that challenge: {error}</div> : null}</header>
    {receipt ? <ReceiptView address={address.trim()} receipt={receipt} /> : <section className="proof-principles reveal reveal-delay-1"><Fact icon={<FileKey2 size={20} />} title="Predictions were locked" body="Each wallet signed its own commitment before the reveal." /><Fact icon={<Clock3 size={20} />} title="The deadline held" body="The program rejects late commitments and reveals." /><Fact icon={<ShieldCheck size={20} />} title="The score was proven" body="TxLINE verifies the match value before reputation changes." /></section>}
  </div>;
}

function ReceiptView({ address, receipt }: { address: string; receipt: Receipt }) {
  const status = enumName(receipt.challenge.status);
  const team = receipt.challenge.team === 0 ? receipt.fixture.participantOneTeam : receipt.fixture.participantTwoTeam;
  const finalized = status === "finalized";
  return <section className="proof-receipt reveal">
    <div className="proof-result"><div className="proof-result__mark">{finalized ? <CircleCheck size={28} /> : <Clock3 size={28} />}</div><div><span className="section-kicker">{finalized ? "Verified challenge" : "Challenge in progress"}</span><h2>Will {team} score?</h2><p>{finalized ? "The result and reputation update are final on Solana." : "The commitments are final. Match verification is still pending."}</p></div><span className={`state-badge ${finalized ? "state-badge--verified" : "state-badge--pending"}`}>{status}</span></div>
    <div className="proof-match"><div><TeamMark code={teamCode(receipt.fixture.participantOneTeam)} name={receipt.fixture.participantOneTeam} /><strong>{receipt.fixture.participantOneTeam}</strong></div><i>vs</i><div><TeamMark code={teamCode(receipt.fixture.participantTwoTeam)} name={receipt.fixture.participantTwoTeam} /><strong>{receipt.fixture.participantTwoTeam}</strong></div></div>
    <div className="proof-predictions"><PredictionReceipt label="Challenger" prediction={receipt.challenger} visible={status !== "open" && status !== "committed"} /><PredictionReceipt label="Invited friend" prediction={receipt.invitee} visible={status !== "open" && status !== "committed"} /></div>
    <Evidence evidence={receipt.evidence} />
    <details className="technical-evidence"><summary>Technical evidence</summary><div className="technical-grid"><EvidenceRow label="Challenge" value={address} href={accountExplorer(address)} /><EvidenceRow label="Fixture" value={receipt.fixture.fixtureId.toString()} /><EvidenceRow label="Predicate" value={`participant score ${receipt.challenge.team + 1} · full match · greater than 0`} /><EvidenceRow label="Kickoff" value={new Date(receipt.fixture.kickoff.toNumber() * 1000).toLocaleString()} /></div></details>
  </section>;
}

function PredictionReceipt({ label, prediction, visible }: { label: string; prediction: PredictionAccount | null; visible: boolean }) {
  if (!prediction) return <div className="proof-prediction"><span>{label}</span><strong>Not committed</strong></div>;
  const status = enumName(prediction.status);
  return <div className="proof-prediction"><span>{label}</span><strong>{visible ? (prediction.choice ? "YES" : "NO") : "Hidden"}</strong><small>{prediction.confidence} confidence · {status}</small>{status === "settled" ? <div className={prediction.correct ? "is-correct" : "is-wrong"}>{prediction.correct ? <Check size={14} /> : null}{prediction.correct ? "Correct" : "Miss"} · proven value {prediction.provenValue}</div> : null}<details><summary>Commitment details</summary><code>{bytesToHex(Uint8Array.from(prediction.commitment))}</code><p>Committed {new Date(prediction.createdAt.toNumber() * 1000).toLocaleString()}</p>{prediction.revealedAt.toNumber() > 0 ? <p>Revealed {new Date(prediction.revealedAt.toNumber() * 1000).toLocaleString()}</p> : null}</details></div>;
}

function Evidence({ evidence }: { evidence: SettlementEvidence }) {
  return <div className="settlement-evidence"><span className="section-kicker">Result evidence</span>{evidence.dailyRoot ? <><h3>TxLINE proof found</h3><a href={accountExplorer(evidence.dailyRoot)} target="_blank" rel="noreferrer">Daily score root<ExternalLink size={14} /></a></> : <><h3>{evidence.lookupError ? "Transaction history unavailable" : "Waiting for match proof"}</h3><p>{evidence.lookupError ? "The RPC could not return transaction history. The challenge account above is still authoritative." : "TxLINE has not published a settlement transaction for this challenge yet."}</p></>}<div>{evidence.settlementSignatures.map((signature, index) => <a key={signature} href={transactionExplorer(signature)} target="_blank" rel="noreferrer">Settlement {index + 1}<ExternalLink size={13} /></a>)}{evidence.finalizationSignature ? <a href={transactionExplorer(evidence.finalizationSignature)} target="_blank" rel="noreferrer">Finalization<ExternalLink size={13} /></a> : null}</div></div>;
}

function EvidenceRow({ label, value, href }: { label: string; value: string; href?: string }) { return <div><span>{label}</span>{href ? <a href={href} target="_blank" rel="noreferrer">{value}<ExternalLink size={12} /></a> : <code>{value}</code>}</div>; }
function Fact({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) { return <div>{icon}<h3>{title}</h3><p>{body}</p></div>; }
