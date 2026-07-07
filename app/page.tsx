import Link from "next/link";

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="panel p-4">
      <div className="mono text-[var(--accent)]">0{n}</div>
      <div className="mt-1 text-sm font-semibold">{title}</div>
      <div className="mt-1 text-[13px] text-[var(--muted)]">{body}</div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <div className="pill mono mb-5 text-[var(--muted)]">
        Superteam × TxODDS World Cup Hackathon · Trading Tools & Agents
      </div>
      <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
        The trading terminal for live football markets.
      </h1>
      <p className="mt-5 max-w-2xl text-lg text-[var(--muted)]">
        EdgeDesk reads live odds, detects tradable signals, and{" "}
        <span className="text-[var(--text)]">timestamps every call on Solana the moment it&apos;s made</span>{" "}
        — then settles it against the real result. Each call is independently verifiable.
      </p>

      <div className="mt-8 flex gap-3">
        <Link
          href="/terminal"
          className="rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-black hover:opacity-90"
        >
          Open the terminal →
        </Link>
        <Link
          href="/leaderboard"
          className="panel px-5 py-2.5 text-sm font-semibold hover:border-[var(--accent)]"
        >
          See the track record
        </Link>
      </div>

      <div className="mt-16 grid gap-3 sm:grid-cols-3">
        <Step n={1} title="Detect" body="A signal engine watches live odds tick-by-tick and fires labeled, falsifiable calls." />
        <Step n={2} title="Attest" body="Each call is hashed and written to Solana at fire-time — verifiable it was made before resolution." />
        <Step n={3} title="Settle" body="When the match ends, the call settles on-chain: hit, miss, or void. No cherry-picking." />
      </div>

      <p className="mono mt-10 text-[12px] text-[var(--muted)]">
        Not a sportsbook. Not a betting bot. Analytics + verifiable signals only. Solana devnet.
      </p>
    </div>
  );
}
