import Link from "next/link";

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div className="panel p-5">
      <div className="mono text-[var(--pitch)]">0{n}</div>
      <div className="mt-2 text-base font-semibold">{title}</div>
      <div className="mt-1.5 text-[14px] leading-relaxed text-[var(--muted)]">{body}</div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <div className="pill mb-6">Superteam × TxODDS World Cup Hackathon</div>

      <h1 className="max-w-3xl">The World Cup desk where calls are proven, not claimed.</h1>

      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--muted)]">
        Watch live odds on every World Cup match. Call what happens next — a goal, a card,
        the final result.{" "}
        <span className="text-[var(--text)]">
          When the match ends, the Solana blockchain proves the real outcome and settles your call.
        </span>{" "}
        So a track record here can&apos;t be faked, deleted, or exaggerated. It&apos;s the honest
        scoreboard for football predictions.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/terminal" className="rounded-md bg-[var(--pitch)] px-5 py-2.5 text-sm font-semibold text-black hover:opacity-90">
          Open the desk →
        </Link>
        <Link href="/proof" className="panel px-5 py-2.5 text-sm font-semibold hover:border-[var(--pitch)]">
          See how proof works
        </Link>
      </div>

      <div className="mt-16 grid gap-4 sm:grid-cols-3">
        <Step n={1} title="Watch" body="Live odds on every World Cup match, updating as the game moves. See the moment the market reacts to a goal or a card." />
        <Step n={2} title="Call" body="You — or our engine — call what will happen: 'Morocco scores first half', 'the match ends level'. Every call is written down the moment it's made." />
        <Step n={3} title="Prove" body="When the match finishes, Solana checks the real result and settles the call: won or lost. Not our word — the blockchain's. Anyone can re-check it." />
      </div>

      <p className="mt-12 max-w-2xl text-[14px] leading-relaxed text-[var(--muted)]">
        Why it matters: every tipster and betting screen asks you to trust their track record.
        Here you don&apos;t have to. Because outcomes are proven on-chain from the official match
        data, the losing calls can&apos;t quietly disappear.
      </p>

      <p className="mono mt-8 text-[12px] text-[var(--muted)]">
        Not a sportsbook. Not a betting bot. Analytics and verifiable predictions only. Solana devnet.
      </p>
    </div>
  );
}
