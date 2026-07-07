import type { AttestStatus, SettleState } from "@/lib/types";

// Makes the on-chain lifecycle visible — the review flagged this as the moment
// that sells the whole thesis, so it is deliberately prominent.
export function AttestChip({ status, slot }: { status?: AttestStatus; slot?: number }) {
  if (!status) return null;
  const map: Record<AttestStatus, { label: string; color: string }> = {
    pending: { label: "writing to Solana…", color: "var(--warn)" },
    confirmed: { label: slot ? `attested · slot ${slot}` : "attested", color: "var(--up)" },
    failed: { label: "attest failed", color: "var(--down)" },
  };
  const s = map[status];
  return (
    <span className="pill mono" style={{ color: s.color, borderColor: s.color }}>
      ⛓ {s.label}
    </span>
  );
}

export function SettleChip({ state }: { state?: SettleState }) {
  if (!state) return null;
  const map: Record<SettleState, { label: string; color: string }> = {
    pending: { label: "pending", color: "var(--muted)" },
    hit: { label: "HIT", color: "var(--up)" },
    miss: { label: "MISS", color: "var(--down)" },
    void: { label: "VOID", color: "var(--muted)" },
    unresolved: { label: "unresolved", color: "var(--muted)" },
  };
  const s = map[state];
  return (
    <span className="pill mono" style={{ color: s.color, borderColor: s.color }}>
      {s.label}
    </span>
  );
}
