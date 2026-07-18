"use client";

import { useEffect, useState } from "react";
import { Activity, Bot, CircleCheck, Eye, Search } from "lucide-react";

interface Pred { id: string; isAlgo: boolean; match: string; claim: string; settleState: "pending" | "hit" | "miss" | "void"; onChainValue: number | null; proofPda: string | null }
interface Row { is_algo: boolean; calls: number; hits: number; misses: number; pending: number }
const rate = (hits: number, misses: number) => hits + misses === 0 ? "—" : `${Math.round(hits / (hits + misses) * 100)}%`;
const acctUrl = (address: string) => `https://explorer.solana.com/address/${address}?cluster=devnet`;

export default function AgentPage() {
  const [calls, setCalls] = useState<Pred[]>([]);
  const [row, setRow] = useState<Row | null>(null);
  useEffect(() => { (async () => { const [predictions, leaderboard] = await Promise.all([fetch("/api/predictions", { cache: "no-store" }).then(response => response.json()), fetch("/api/leaderboard", { cache: "no-store" }).then(response => response.json())]); setCalls((predictions.predictions ?? []).filter((prediction: Pred) => prediction.isAlgo)); setRow((leaderboard.rows ?? []).find((item: Row) => item.is_algo) ?? null); })(); }, []);
  const settled = row ? row.hits + row.misses : 0;

  return <div className="page-shell agent-page">
    <header className="page-lead reveal"><span className="eyebrow">EdgeDesk agent</span><h1>A second set of eyes on every match.</h1><p>The agent watches match movement and records its predictions publicly. It cannot quietly delete the ones it gets wrong.</p><span className="agent-live"><span className="live-dot" />Watching World Cup fixtures</span></header>
    <section className="agent-story reveal reveal-delay-1"><div className="agent-portrait"><Bot size={54} /><span><Activity size={16} />Live observer</span></div><div className="agent-steps"><Step icon={<Eye size={20} />} n="01" title="Watches" body="Follows match events and how the outlook moves." /><Step icon={<Search size={20} />} n="02" title="Spots" body="Finds sharp changes after goals, cards, and late pressure." /><Step icon={<CircleCheck size={20} />} n="03" title="Keeps score" body="Every prediction stays visible after the final whistle." /></div></section>
    <section className="agent-record reveal reveal-delay-2"><div className="section-heading"><div><span className="section-kicker">Public record</span><h2>No selective memory.</h2></div></div><div className="record-strip"><Record label="Predictions" value={String(row?.calls ?? 0)} /><Record label="Hit rate" value={rate(row?.hits ?? 0, row?.misses ?? 0)} /><Record label="Verified" value={String(settled)} /></div><div className="agent-calls"><span className="section-kicker">Recent predictions</span>{calls.length ? calls.map(call => <article key={call.id}><div><strong>{call.claim}</strong><span>{call.match}{call.onChainValue !== null ? ` · final value ${call.onChainValue}` : ""}</span></div><span className={`state-badge ${call.settleState === "hit" ? "state-badge--verified" : call.settleState === "miss" ? "state-badge--live" : "state-badge--pending"}`}>{call.settleState}</span>{call.proofPda ? <a href={acctUrl(call.proofPda)} target="_blank" rel="noreferrer">Verify</a> : null}</article>) : <div className="story-empty"><div><strong>No agent predictions yet</strong><p>The record will appear as the agent makes calls.</p></div></div>}</div></section>
    <p className="agent-note">Agent predictions are a supporting demo surface. Friend challenges are the primary EdgeDesk experience.</p>
  </div>;
}

function Step({ icon, n, title, body }: { icon: React.ReactNode; n: string; title: string; body: string }) { return <div><span>{icon}{n}</span><h3>{title}</h3><p>{body}</p></div>; }
function Record({ label, value }: { label: string; value: string }) { return <div><span>{label}</span><strong>{value}</strong></div>; }
