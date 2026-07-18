"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useConnection } from "@solana/wallet-adapter-react";
import { ArrowUpRight, Medal, Trophy } from "lucide-react";
import { readonlyProgram, type ProfileAccount } from "@/lib/solana/edgedesk";

type Row = ProfileAccount & { address: string };
const compact = (value: string) => `${value.slice(0, 4)}…${value.slice(-4)}`;

export default function Leaderboard() {
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { (async () => { try { const accounts = await (program.account as any).profile.all(); setRows(accounts.map((item: any) => ({ ...item.account, address: item.publicKey.toBase58() })).sort((a: Row, b: Row) => b.reputation.cmp(a.reputation))); } catch (nextError) { setError(nextError instanceof Error ? nextError.message : String(nextError)); } finally { setLoading(false); } })(); }, [program]);

  return <div className="page-shell rankings-page">
    <header className="page-lead reveal"><span className="eyebrow">On-chain reputation</span><h1>The form table.</h1><p>Confidence counts when you&apos;re right and costs when you&apos;re wrong. Every record comes from a completed friend challenge.</p><Link href="/terminal" className="primary-button rankings-cta">Challenge a friend<ArrowUpRight size={17} /></Link></header>
    {rows.length ? <>
      <section className="podium reveal reveal-delay-1">{rows.slice(0, 3).map((row, index) => <RankSpot key={row.address} row={row} rank={index + 1} />)}</section>
      <section className="rankings-list reveal reveal-delay-2"><div className="rankings-list__head"><span>Rank</span><span>Player</span><span>Record</span><span>Accuracy</span><span>Reputation</span></div>{rows.map((row, index) => { const total = row.hits + row.misses; return <Link href={`/profile/${row.owner.toBase58()}`} key={row.address} className="ranking-row"><span className="rank-number">{index + 1}</span><span className="ranking-player"><span className="wallet-avatar">{row.owner.toBase58().slice(0, 2)}</span><b>{compact(row.owner.toBase58())}</b></span><span>{row.wins}-{row.losses}-{row.draws}</span><span>{total ? Math.round(row.hits / total * 100) : 0}%</span><strong>{row.reputation.toString()}</strong><ArrowUpRight size={15} /></Link>; })}</section>
    </> : null}
    {loading ? <div className="rankings-loading">Reading the table from Solana…</div> : null}
    {!loading && !rows.length && !error ? <div className="empty-matchday"><Trophy size={30} /><div><h2>The table is wide open</h2><p>Complete the first friend challenge to take top spot.</p></div></div> : null}
    {error ? <div className="feed-error"><div><h3>Rankings unavailable</h3><p>{error}</p></div></div> : null}
  </div>;
}

function RankSpot({ row, rank }: { row: Row; rank: number }) {
  const total = row.hits + row.misses;
  return <Link href={`/profile/${row.owner.toBase58()}`} className={`rank-spot rank-spot--${rank}`}><Medal size={20} /><span>#{rank}</span><div className="wallet-avatar">{row.owner.toBase58().slice(0, 2)}</div><strong>{compact(row.owner.toBase58())}</strong><b>{row.reputation.toString()}</b><small>{total ? Math.round(row.hits / total * 100) : 0}% accurate</small></Link>;
}
