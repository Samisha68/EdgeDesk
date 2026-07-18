import type { OddsPoint, MatchEvent } from "@/lib/types";

// SVG multi-line odds chart with event markers. Placeholder for lightweight-charts
// (Day 4); good enough to show movement + the "something changed" moment.
export function OddsChart({
  points,
  events,
  width = 640,
  height = 240,
}: {
  points: OddsPoint[];
  events: MatchEvent[];
  width?: number;
  height?: number;
}) {
  if (points.length < 2) {
    return (
      <div className="outlook-empty" style={{ height }}>
        The match outlook will appear when prices begin moving.
      </div>
    );
  }
  const latest = points[points.length - 1];
  if (latest.minute === 0) {
    return <div className="prematch-outlook">
      {([ ["Home win", latest.pHome, "home"], ["Draw", latest.pDraw, "draw"], ["Away win", latest.pAway, "away"] ] as const).map(([label, value, kind]) => <div key={label}><span>{label}</span><div><i className={`prematch-outlook__${kind}`} style={{ width: `${Math.round(value * 100)}%` }} /></div><strong>{Math.round(value * 100)}%</strong></div>)}
    </div>;
  }
  const pad = { l: 34, r: 12, t: 12, b: 20 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const maxMin = points[points.length - 1].minute || 1;
  const x = (m: number) => pad.l + (m / maxMin) * iw;
  const y = (p: number) => pad.t + (1 - p) * ih;

  const line = (key: "pHome" | "pDraw" | "pAway") =>
    points.map((pt, i) => `${i === 0 ? "M" : "L"}${x(pt.minute).toFixed(1)},${y(pt[key]).toFixed(1)}`).join(" ");

  const lines: [string, string][] = [
    ["pHome", "var(--up)"],
    ["pDraw", "var(--muted)"],
    ["pAway", "var(--accent)"],
  ];
  const markable = events.filter((e) => ["goal", "red_card", "penalty"].includes(e.type));

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} className="outlook-chart" role="img" aria-label="Match outlook over time">
      {[0.25, 0.5, 0.75].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={width - pad.r} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeWidth={1} />
          <text x={4} y={y(g) + 3} fill="var(--muted)" fontSize={9} className="mono">
            {Math.round(g * 100)}%
          </text>
        </g>
      ))}
      {markable.map((e) => (
        <g key={e.id}>
          <line x1={x(e.minute)} x2={x(e.minute)} y1={pad.t} y2={height - pad.b} stroke="var(--warn)" strokeWidth={1} strokeDasharray="3 3" />
          <text x={x(e.minute) + 3} y={pad.t + 9} fill="var(--warn)" fontSize={9} className="mono">
            {e.type === "goal" ? "⚽" : e.type === "red_card" ? "🟥" : "!"} {e.minute}&apos;
          </text>
        </g>
      ))}
      {lines.map(([k, c]) => (
        <path key={k} d={line(k as "pHome")} fill="none" stroke={c} strokeWidth={1.75} />
      ))}
    </svg>
  );
}
