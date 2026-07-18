"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useConnection } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { ArrowLeft, ArrowUpRight, CircleGauge, LockKeyhole, ShieldCheck } from "lucide-react";
import { accountExplorer, enumName, profilePda, readonlyProgram, type ChallengeAccount, type ProfileAccount } from "@/lib/solana/edgedesk";

interface ChallengeRow { publicKey: PublicKey; account: ChallengeAccount }
const compact = (value: string) => `${value.slice(0, 6)}…${value.slice(-6)}`;

export default function ProfilePage() {
  const { wallet } = useParams<{ wallet: string }>();
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const owner = useMemo(() => { try { return new PublicKey(wallet); } catch { return null; } }, [wallet]);
  const [profile, setProfile] = useState<ProfileAccount | null>(null);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [done, setDone] = useState(false);
  useEffect(() => { if (!owner) { setDone(true); return; } Promise.all([(program.account as any).profile.fetchNullable(profilePda(owner)), (program.account as any).challenge.all([{ memcmp: { offset: 48, bytes: owner.toBase58() } }]), (program.account as any).challenge.all([{ memcmp: { offset: 80, bytes: owner.toBase58() } }])]).then(([nextProfile, created, invited]) => { setProfile(nextProfile); const unique = new Map<string, ChallengeRow>(); for (const row of [...created, ...invited] as ChallengeRow[]) unique.set(row.publicKey.toBase58(), row); setChallenges([...unique.values()].sort((a, b) => b.account.nonce.cmp(a.account.nonce))); }).finally(() => setDone(true)); }, [owner, program]);
  if (!done) return <div className="page-shell"><div className="rankings-loading">Reading player record…</div></div>;
  if (!owner || !profile) return <div className="page-shell"><Link href="/leaderboard" className="back-link"><ArrowLeft size={16} />Rankings</Link><div className="empty-matchday"><div><h2>Player not found</h2><p>This wallet has not made an EdgeDesk challenge on this cluster.</p></div></div></div>;
  const total = profile.hits + profile.misses;
  const accuracy = total ? Math.round(profile.hits / total * 100) : 0;
  return <div className="page-shell profile-page">
    <Link href="/leaderboard" className="back-link"><ArrowLeft size={16} />Rankings</Link>
    <header className="profile-hero reveal"><div className="profile-avatar">{owner.toBase58().slice(0, 2)}</div><div><span className="eyebrow">Verified player</span><h1>{compact(owner.toBase58())}</h1><a href={accountExplorer(profilePda(owner))} target="_blank" rel="noreferrer" className="editorial-link">View profile on Solana</a></div></header>
    <section className="profile-score reveal reveal-delay-1"><div className="reputation-score"><span>Reputation</span><strong>{profile.reputation.toString()}</strong><small>{profile.wins} wins · {profile.losses} losses · {profile.draws} draws</small></div><div className="profile-metrics"><Metric icon={<CircleGauge size={18} />} label="Accuracy" value={`${accuracy}%`} /><Metric icon={<ShieldCheck size={18} />} label="Correct calls" value={String(profile.hits)} /><Metric icon={<LockKeyhole size={18} />} label="Confidence" value={`${profile.availableConfidence} free`} note={profile.lockedConfidence ? `${profile.lockedConfidence} currently locked` : "Nothing locked"} /></div></section>
    <section className="profile-history reveal reveal-delay-2"><div className="section-heading"><div><span className="section-kicker">Challenge history</span><h2>Every prediction stays.</h2></div><span className="fixture-summary">{challenges.length} total</span></div>{challenges.length ? <div className="history-list">{challenges.map(({ publicKey, account }) => <Link key={publicKey.toBase58()} href={`/challenge/${publicKey.toBase58()}`}><div><span>Fixture {account.fixtureId.toString()}</span><small>{account.challenger.equals(owner) ? "Challenge created" : "Challenge accepted"}</small></div><span className={`state-badge ${enumName(account.status) === "finalized" ? "state-badge--verified" : ""}`}>{enumName(account.status)}</span><ArrowUpRight size={16} /></Link>)}</div> : <div className="story-empty"><div><strong>No challenges yet</strong><p>This player&apos;s record begins with their first prediction.</p></div></div>}</section>
  </div>;
}

function Metric({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note?: string }) { return <div className="profile-metric"><span>{icon}{label}</span><strong>{value}</strong>{note ? <small>{note}</small> : null}</div>; }
