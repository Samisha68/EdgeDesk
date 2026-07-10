"use client";

import { useState } from "react";

interface Preset {
  question: string;
  hint: string;
  expect: "yes" | "no";
  params: { fixtureId: number; seq: number; statKey: number; threshold: number; comparison: string };
}

// Two checks over the same real, finished match. One is true, one is false —
// so you can see the blockchain actually decides, it doesn't just say "yes".
const PRESETS: Preset[] = [
  { question: "Did the away team score in the first half?", hint: "They did — so this should come back TRUE.", expect: "yes", params: { fixtureId: 17952170, seq: 941, statKey: 1002, threshold: 0, comparison: "greaterThan" } },
  { question: "Did the away team score 6 or more in the first half?", hint: "They didn't — so this should come back FALSE.", expect: "no", params: { fixtureId: 17952170, seq: 941, statKey: 1002, threshold: 5, comparison: "greaterThan" } },
];

interface Result {
  proven: boolean | null;
  value?: number;
  pda?: string;
  rootExists?: boolean;
  logs?: string[];
  error?: string;
}

export default function ProofPage() {
  const [loading, setLoading] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [asked, setAsked] = useState<Preset | null>(null);

  async function run(preset: Preset, i: number) {
    setLoading(i);
    setResult(null);
    setAsked(preset);
    try {
      const q = new URLSearchParams(
        Object.entries(preset.params).reduce((a, [k, v]) => ({ ...a, [k]: String(v) }), {}),
      ).toString();
      const r = await fetch(`/api/verify?${q}`, { cache: "no-store" });
      setResult(await r.json());
    } catch (e) {
      setResult({ proven: null, error: String(e) });
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1>Proof, not promises.</h1>
      <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--muted)]">
        Every result on EdgeDesk is checked against the official match data recorded on the
        Solana blockchain. You don&apos;t have to take our word for it — pick a question below and
        the blockchain answers it live, right now.
      </p>

      <div className="mt-7 space-y-2">
        {PRESETS.map((p, i) => (
          <button
            key={p.question}
            onClick={() => run(p, i)}
            disabled={loading !== null}
            className="panel block w-full p-4 text-left hover:border-[var(--pitch)] disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-medium">{p.question}</span>
              <span className="mono shrink-0 text-[11px] text-[var(--muted)]">
                {loading === i ? "asking the blockchain…" : "check it →"}
              </span>
            </div>
            <div className="mt-1 text-[13px] text-[var(--muted)]">{p.hint}</div>
          </button>
        ))}
      </div>

      {result && asked ? (
        <div className="panel mt-6 p-5">
          <div className="text-[13px] text-[var(--muted)]">{asked.question}</div>
          {result.error ? (
            <div className="mt-2 text-[14px] text-[var(--down)]">Couldn&apos;t reach the blockchain: {result.error}</div>
          ) : (
            <>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span
                  className="serif text-2xl font-semibold"
                  style={{ color: result.proven ? "var(--pitch)" : "var(--down)" }}
                >
                  {result.proven ? "Yes — proven true." : "No — proven false."}
                </span>
              </div>
              <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-[var(--muted)]">
                The Solana blockchain confirmed this straight from the official match record — the
                away team scored <span className="text-[var(--text)]">{result.value}</span> in the
                first half. Nobody at EdgeDesk decided this, and nobody can change it. Anyone can
                re-run the exact check and get the same answer.
              </p>

              <details className="mt-4">
                <summary className="mono cursor-pointer text-[11px] text-[var(--muted)] hover:text-[var(--text)]">
                  Technical detail (for the curious)
                </summary>
                <div className="mono mt-2 text-[11px] text-[var(--muted)]">
                  on-chain record: <span className="text-[var(--text)]">{result.pda}</span> · exists: {String(result.rootExists)}
                </div>
                {result.logs?.length ? (
                  <pre className="mono mt-2 max-h-48 overflow-auto rounded bg-black/30 p-3 text-[11px] leading-relaxed text-[var(--muted)]">
                    {result.logs.filter((l) => /Program log|validate|predicate|root/i.test(l)).join("\n")}
                  </pre>
                ) : null}
              </details>
            </>
          )}
        </div>
      ) : null}

      <p className="mono mt-8 text-[11px] text-[var(--muted)]">
        Runs live against Solana devnet. This is exactly how every prediction on EdgeDesk is settled.
      </p>
    </div>
  );
}
