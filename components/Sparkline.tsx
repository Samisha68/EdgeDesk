import type { OddsPoint } from "@/lib/types";

// Dependency-free SVG sparkline of home-win implied probability.
// Upgraded to lightweight-charts on the match-detail screen in a later day.
export function Sparkline({
  points,
  width = 120,
  height = 32,
  outcome = "pHome",
}: {
  points: OddsPoint[];
  width?: number;
  height?: number;
  outcome?: "pHome" | "pDraw" | "pAway";
}) {
  if (points.length < 2) return <div style={{ width, height }} />;
  const vals = points.map((p) => p[outcome]);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const dx = width / (points.length - 1);
  const d = vals
    .map((v, i) => {
      const x = i * dx;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const rising = vals[vals.length - 1] >= vals[0];
  const stroke = rising ? "var(--up)" : "var(--down)";
  return (
    <svg width={width} height={height} className="overflow-visible">
      <path d={d} fill="none" stroke={stroke} strokeWidth={1.5} />
    </svg>
  );
}
