"use client";

import { useEffect, useMemo, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import {
  accountExplorer, bytesToHex, enumName, readonlyProgram, settlementEvidence, transactionExplorer,
  type ChallengeAccount, type FixtureAccount, type PredictionAccount,
  type SettlementEvidence,
} from "@/lib/solana/edgedesk";

interface Receipt {
  challenge: ChallengeAccount;
  fixture: FixtureAccount;
  challenger: PredictionAccount;
  invitee: PredictionAccount | null;
  evidence: SettlementEvidence;
}

export default function ProofPage() {
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const [address, setAddress] = useState("");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("challenge");
    if (initial) { setAddress(initial); inspect(initial); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div className="mx-auto max-w-4xl px-4 py-10">
    <div className="pill mb-4">Integrity Explorer</div>
    <h1>Verify the complete prediction record.</h1>
    <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">Inspect who committed, when they committed, what they revealed, and whether TxLINE settlement finalized their reputation. The commitment exists before kickoff and cannot be edited by EdgeDesk.</p>
    <div className="mt-7 flex gap-2"><input value={address} onChange={e => setAddress(e.target.value)} placeholder="Challenge account address" className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--panel-2)] px-3 py-2 text-sm" /><button onClick={() => inspect()} disabled={loading || address.length < 32} className="rounded bg-[var(--pitch)] px-4 py-2 text-sm font-semibold text-black disabled:opacity-40">{loading ? "checking…" : "Inspect"}</button></div>
    {error ? <p className="mt-4 text-sm text-[var(--down)]">Could not read that challenge: {error}</p> : null}
    {receipt ? <ReceiptView address={address.trim()} receipt={receipt} /> : null}
    <section className="mt-10 border-t border-[var(--line)] pt-6"><h2 className="text-xl">What Solana proves</h2><div className="mt-4 grid gap-4 sm:grid-cols-3"><Fact n="1" title="Authorship" body="Each commitment requires its owner wallet signature." /><Fact n="2" title="Timing" body="The program rejects commitments and reveals after kickoff." /><Fact n="3" title="Outcome" body="Final status is written only after TxLINE verification returns through CPI." /></div><p className="mono mt-6 text-[11px] text-[var(--muted)]">If the TxLINE CPI gate is not available on the deployed cluster, predictions remain PENDING. EdgeDesk has no admin settlement override.</p></section>
  </div>;
}

function ReceiptView({ address, receipt }: { address: string; receipt: Receipt }) {
  const status = enumName(receipt.challenge.status);
  const team = receipt.challenge.team === 0 ? receipt.fixture.participantOneTeam : receipt.fixture.participantTwoTeam;
  return <section className="mt-7 border-y border-[var(--line)] py-6"><div className="flex flex-wrap items-center justify-between gap-2"><div><div className="mono text-[10px] text-[var(--muted)]">PROPOSITION</div><h2 className="mt-1 text-xl">Will {team} score?</h2><p className="mono mt-1 text-[10px] text-[var(--muted)]">TxLINE participant score {receipt.challenge.team + 1} · full match · greater than 0</p></div><span className="pill" style={{ color: status === "finalized" ? "var(--pitch)" : "var(--warn)" }}>{status}</span></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><PredictionReceipt label="CHALLENGER" prediction={receipt.challenger} visible={status !== "open" && status !== "committed"} /><PredictionReceipt label="INVITED FRIEND" prediction={receipt.invitee} visible={status !== "open" && status !== "committed"} /></div><Evidence evidence={receipt.evidence} /><div className="mono mt-4 break-all text-[10px] text-[var(--muted)]">fixture {receipt.fixture.fixtureId.toString()} · kickoff {new Date(receipt.fixture.kickoff.toNumber() * 1000).toLocaleString()} · <a href={accountExplorer(address)} target="_blank" rel="noreferrer" className="text-[var(--pitch)] underline">Solana account</a></div></section>;
}

function PredictionReceipt({ label, prediction, visible }: { label: string; prediction: PredictionAccount | null; visible: boolean }) {
  if (!prediction) return <div className="panel p-4"><div className="mono text-[10px] text-[var(--muted)]">{label}</div><p className="mt-3 text-sm text-[var(--muted)]">Not committed</p></div>;
  const status = enumName(prediction.status);
  return <div className="panel p-4"><div className="mono text-[10px] text-[var(--muted)]">{label}</div><div className="mono mt-2 break-all text-[11px]">{prediction.owner.toBase58()}</div><div className="mt-3 text-sm">{visible ? `${prediction.choice ? "YES" : "NO"} · confidence ${prediction.confidence}` : "Choice hidden"}</div><div className="mono mt-2 text-[10px] text-[var(--muted)]">{status} · committed {new Date(prediction.createdAt.toNumber() * 1000).toLocaleString()}</div><div className="mono mt-2 break-all text-[10px] text-[var(--muted)]">commitment {bytesToHex(Uint8Array.from(prediction.commitment))}</div>{prediction.revealedAt.toNumber() > 0 ? <div className="mono mt-1 text-[10px] text-[var(--muted)]">revealed {new Date(prediction.revealedAt.toNumber() * 1000).toLocaleString()}</div> : null}{status === "settled" ? <div className={`mt-2 font-semibold ${prediction.correct ? "text-[var(--pitch)]" : "text-[var(--down)]"}`}>{prediction.correct ? "PASS" : "FAIL"} · proven value {prediction.provenValue}</div> : null}</div>;
}

function Evidence({ evidence }: { evidence: SettlementEvidence }) {
  return <div className="mt-4 border-t border-[var(--line)] pt-4"><div className="mono text-[10px] text-[var(--muted)]">SETTLEMENT EVIDENCE</div>{evidence.dailyRoot ? <div className="mono mt-2 break-all text-[11px]">TxLINE daily root <a className="text-[var(--pitch)] underline" href={accountExplorer(evidence.dailyRoot)} target="_blank" rel="noreferrer">{evidence.dailyRoot.toBase58()}</a></div> : <div className="mt-2 text-sm text-[var(--muted)]">{evidence.lookupError ? "Transaction history is temporarily unavailable from the RPC. The account state above remains authoritative." : "PENDING · TxLINE has not published a settlement transaction for this challenge."}</div>}<div className="mt-2 flex flex-wrap gap-3">{evidence.settlementSignatures.map((signature, index) => <a key={signature} href={transactionExplorer(signature)} target="_blank" rel="noreferrer" className="mono text-[11px] text-[var(--pitch)] underline">settlement {index + 1}</a>)}{evidence.finalizationSignature ? <a href={transactionExplorer(evidence.finalizationSignature)} target="_blank" rel="noreferrer" className="mono text-[11px] text-[var(--pitch)] underline">finalization</a> : null}</div></div>;
}

function Fact({ n, title, body }: { n: string; title: string; body: string }) { return <div><div className="mono text-[11px] text-[var(--pitch)]">0{n}</div><div className="mt-1 font-semibold">{title}</div><p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{body}</p></div>; }
