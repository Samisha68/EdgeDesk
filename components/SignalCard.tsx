import type { Signal } from "@/lib/types";
import { AttestChip, SettleChip } from "./StatusChip";
import { shortKey, explorerTx } from "@/lib/format";

const sevColor: Record<string, string> = {
  info: "var(--muted)",
  warn: "var(--warn)",
  high: "var(--down)",
};

export function SignalCard({ signal }: { signal: Signal }) {
  const isCall = signal.kind === "call";
  return (
    <div className="panel p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="pill mono"
            style={{ color: sevColor[signal.severity], borderColor: sevColor[signal.severity] }}
          >
            {isCall ? "CALL" : "OBS"}
          </span>
          <span className="mono text-[11px] text-[var(--muted)]">{signal.minute}&apos;</span>
        </div>
        {isCall ? <SettleChip state={signal.settleState} /> : null}
      </div>

      <div className="mt-2 text-[13px] font-medium">{signal.message}</div>
      {signal.claimText ? (
        <div className="mono mt-1 text-[12px] text-[var(--accent)]">{signal.claimText}</div>
      ) : null}
      {signal.explanation ? (
        <div className="mt-1 text-[12px] leading-snug text-[var(--muted)]">
          {signal.explanation}
        </div>
      ) : null}

      {isCall && signal.attestStatus ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
          <AttestChip status={signal.attestStatus} slot={signal.attestSlot} />
          {signal.attestSig ? (
            <a
              href={explorerTx(signal.attestSig)}
              target="_blank"
              rel="noreferrer"
              className="mono text-[11px] text-[var(--accent)] underline decoration-dotted"
            >
              verify {shortKey(signal.attestSig)} ↗
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
