"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { useConnection } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { accountExplorer, enumName, profilePda, readonlyProgram, type ChallengeAccount, type ProfileAccount } from "@/lib/solana/edgedesk";

interface ChallengeRow { publicKey: PublicKey; account: ChallengeAccount }

export default function ProfilePage() {
  const { wallet } = useParams<{ wallet: string }>();
  const { connection } = useConnection();
  const program = useMemo(() => readonlyProgram(connection), [connection]);
  const owner = useMemo(() => { try { return new PublicKey(wallet); } catch { return null; } }, [wallet]);
  const [profile, setProfile] = useState<ProfileAccount | null>(null);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!owner) { setDone(true); return; }
    Promise.all([
      (program.account as any).profile.fetchNullable(profilePda(owner)),
      (program.account as any).challenge.all([{ memcmp: { offset: 48, bytes: owner.toBase58() } }]),
      (program.account as any).challenge.all([{ memcmp: { offset: 80, bytes: owner.toBase58() } }]),
    ]).then(([nextProfile, created, invited]) => {
      setProfile(nextProfile);
      const unique = new Map<string, ChallengeRow>();
      for (const row of [...created, ...invited] as ChallengeRow[]) unique.set(row.publicKey.toBase58(), row);
      setChallenges([...unique.values()].sort((a, b) => b.account.nonce.cmp(a.account.nonce)));
    }).finally(() => setDone(true));
  }, [owner, program]);
  if (!done) return <div className="mx-auto max-w-3xl px-4 py-10 text-[var(--muted)]">reading profile…</div>;
  if (!owner || !profile) return <div className="mx-auto max-w-3xl px-4 py-10"><h1>Profile not found</h1><p className="mt-3 text-[var(--muted)]">This wallet has not created an EdgeDesk profile on this cluster.</p></div>;
  const total = profile.hits + profile.misses;
  return <div className="mx-auto max-w-3xl px-4 py-10"><div className="pill mb-4">verifiable profile</div><h1 className="break-all text-2xl">{owner.toBase58()}</h1><a href={accountExplorer(profilePda(owner))} target="_blank" rel="noreferrer" className="mono mt-2 inline-block text-[11px] text-[var(--pitch)] underline">view profile account</a><div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-5"><Metric label="REPUTATION" value={profile.reputation.toString()} /><Metric label="RECORD" value={`${profile.wins}-${profile.losses}-${profile.draws}`} /><Metric label="ACCURACY" value={`${total ? Math.round(profile.hits / total * 100) : 0}%`} /><Metric label="CONFIDENCE FREE" value={String(profile.availableConfidence)} /><Metric label="CONFIDENCE LOCKED" value={String(profile.lockedConfidence)} /></div><p className="mt-6 text-sm leading-relaxed text-[var(--muted)]">This score can change only when the EdgeDesk program finalizes two TxLINE-verified predictions. Misses remain part of the public record.</p><section className="mt-9 border-t border-[var(--line)] pt-6"><h2 className="text-xl">Challenge history</h2>{challenges.length ? <div className="mt-4 divide-y divide-[var(--line)] border-y border-[var(--line)]">{challenges.map(({ publicKey, account }) => <Link key={publicKey.toBase58()} href={`/challenge/${publicKey.toBase58()}`} className="flex items-center justify-between gap-4 py-3 text-sm"><span><span className="font-semibold">Fixture {account.fixtureId.toString()}</span><span className="mono ml-2 text-[10px] text-[var(--muted)]">{account.challenger.equals(owner) ? "created" : "invited"}</span></span><span className="pill">{enumName(account.status)}</span></Link>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">No on-chain challenges yet.</p>}</section></div>;
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="bg-[var(--bg)] p-4"><div className="mono text-[10px] text-[var(--muted)]">{label}</div><div className="mono mt-2 text-2xl">{value}</div></div>; }
