// Deterministic mock dataset for the Day-1 shell.
// Replaced by TxODDS ingest + Supabase in later days. No Math.random / Date.now
// at module scope so server and client render identically (no hydration drift).

import type {
  Match,
  OddsPoint,
  MatchEvent,
  Signal,
  LeaderboardRow,
} from "./types";
import { deVig } from "./implied";

const BASE = 1_720_000_000_000; // fixed epoch anchor for deterministic timestamps

function series(
  matchId: string,
  minutes: number,
  start: [number, number, number],
  jumpAt: number | null,
  jump: [number, number, number],
): OddsPoint[] {
  const pts: OddsPoint[] = [];
  let [h, d, a] = start;
  for (let m = 0; m <= minutes; m += 2) {
    // gentle drift + a discrete jump after a key event
    const wobble = Math.sin(m / 7) * 0.004;
    h += wobble;
    a -= wobble * 0.6;
    if (jumpAt !== null && m === jumpAt) {
      h += jump[0];
      d += jump[1];
      a += jump[2];
    }
    const [ph, pd, pa] = deVig([Math.max(h, 0.02), Math.max(d, 0.02), Math.max(a, 0.02)]);
    pts.push({ t: BASE + m * 60_000, minute: m, pHome: ph, pDraw: pd, pAway: pa });
  }
  return pts;
}

export const MATCHES: Match[] = [
  { id: "m1", home: "Brazil", away: "France", homeCode: "BRA", awayCode: "FRA", competition: "World Cup 2026 · QF", status: "live", minute: 71, homeScore: 2, awayScore: 1, live: true },
  { id: "m2", home: "Argentina", away: "Spain", homeCode: "ARG", awayCode: "ESP", competition: "World Cup 2026 · QF", status: "live", minute: 63, homeScore: 1, awayScore: 1, live: true },
  { id: "m3", home: "England", away: "Germany", homeCode: "ENG", awayCode: "GER", competition: "World Cup 2026 · QF", status: "live", minute: 38, homeScore: 0, awayScore: 0, live: true },
  { id: "m4", home: "Netherlands", away: "Portugal", homeCode: "NED", awayCode: "POR", competition: "World Cup 2026 · QF", status: "ht", minute: 45, homeScore: 1, awayScore: 0, live: true },
  { id: "m5", home: "Croatia", away: "Morocco", homeCode: "CRO", awayCode: "MAR", competition: "World Cup 2026 · QF", status: "ft", minute: 90, homeScore: 2, awayScore: 2, live: false },
  { id: "m6", home: "USA", away: "Mexico", homeCode: "USA", awayCode: "MEX", competition: "World Cup 2026 · R16", status: "scheduled", minute: 0, homeScore: 0, awayScore: 0, live: false },
];

export const ODDS: Record<string, OddsPoint[]> = {
  m1: series("m1", 71, [0.45, 0.27, 0.55], 61, [0.55, -0.05, -0.28]), // Brazil goal at 61'
  m2: series("m2", 63, [0.5, 0.3, 0.42], 40, [0.1, 0.08, -0.18]),
  m3: series("m3", 38, [0.42, 0.3, 0.42], null, [0, 0, 0]),
  m4: series("m4", 45, [0.6, 0.26, 0.4], 22, [0.3, -0.04, -0.18]),
  m5: series("m5", 90, [0.5, 0.3, 0.42], 78, [-0.3, 0.2, 0.25]),
  m6: series("m6", 0, [0.55, 0.28, 0.42], null, [0, 0, 0]),
};

export const EVENTS: Record<string, MatchEvent[]> = {
  m1: [
    { id: "e1", matchId: "m1", minute: 0, type: "kickoff" },
    { id: "e2", matchId: "m1", minute: 18, type: "goal", team: "away", detail: "Mbappé" },
    { id: "e3", matchId: "m1", minute: 44, type: "goal", team: "home", detail: "Vinícius Jr" },
    { id: "e4", matchId: "m1", minute: 61, type: "goal", team: "home", detail: "Rodrygo" },
    { id: "e5", matchId: "m1", minute: 67, type: "yellow", team: "away", detail: "Tchouaméni" },
  ],
  m2: [
    { id: "e6", matchId: "m2", minute: 0, type: "kickoff" },
    { id: "e7", matchId: "m2", minute: 21, type: "goal", team: "home", detail: "Álvarez" },
    { id: "e8", matchId: "m2", minute: 40, type: "goal", team: "away", detail: "Yamal" },
  ],
  m3: [{ id: "e9", matchId: "m3", minute: 0, type: "kickoff" }],
  m4: [
    { id: "e10", matchId: "m4", minute: 0, type: "kickoff" },
    { id: "e11", matchId: "m4", minute: 22, type: "goal", team: "home", detail: "Gakpo" },
    { id: "e12", matchId: "m4", minute: 45, type: "ht" },
  ],
  m5: [
    { id: "e13", matchId: "m5", minute: 78, type: "goal", team: "away", detail: "En-Nesyri" },
    { id: "e14", matchId: "m5", minute: 90, type: "ft" },
  ],
  m6: [],
};

// Mix of settleable calls and feed-only observations.
export const SIGNALS: Signal[] = [
  {
    id: "s1", matchId: "m1", minute: 61, rule: "post_event_momentum", kind: "call",
    severity: "high", market: "1x2",
    message: "Momentum shift after 61' goal",
    claimText: "CALL: Brazil to win — settles on full-time result",
    callOutcome: "home", pAtFire: 0.58,
    explanation: "Brazil win probability jumped ~13pp within 90s of the 61' goal. Move overshot the aggregate; expect partial mean-reversion.",
    payloadHash: "9f2ac41b7e0d55c8a1b3e77d0c4f6a92e5d8b0f1a2c3d4e5f60718293a4b5c6d7",
    attestSig: "5KJp5vN2Qw8mTq3rYb1cA7dEf9gH0iJk2Lm3No4Pq5Rs6Tu7Vw8Xy9Za0Bc1De2Fg",
    attestSlot: 293847121, attestStatus: "confirmed", settleState: "pending",
  },
  {
    id: "s2", matchId: "m1", minute: 63, rule: "volatility_spike", kind: "observation",
    severity: "warn", market: "1x2",
    message: "High volatility period (2.4σ)",
    explanation: "Odds variance 2.4σ above baseline. Avoid entry until price stabilizes.",
  },
  {
    id: "s3", matchId: "m2", minute: 40, rule: "rapid_move", kind: "call",
    severity: "high", market: "1x2",
    message: "Rapid move: 11pp in 80s",
    claimText: "CALL: Draw — settles on full-time result",
    callOutcome: "draw", pAtFire: 0.31,
    explanation: "Draw probability spiked 11pp in 80s after the equaliser. Momentum favors the draw.",
    payloadHash: "1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8091",
    attestSig: "3Ab4Cd5Ef6Gh7Ij8Kl9Mn0Op1Qr2St3Uv4Wx5Yz6Ab7Cd8Ef9Gh0Ij1Kl2Mn3Op",
    attestSlot: 293851904, attestStatus: "confirmed", settleState: "pending",
  },
  {
    id: "s4", matchId: "m4", minute: 22, rule: "post_event_momentum", kind: "call",
    severity: "high", market: "1x2",
    message: "Momentum after 22' goal",
    claimText: "CALL: Netherlands to win — settles on full-time result",
    callOutcome: "home", pAtFire: 0.72,
    explanation: "Netherlands win probability rose sharply after opening the scoring.",
    payloadHash: "abc1230000def4560000abc1230000def4560000abc1230000def4560000abcd",
    attestSig: "7Zx8Yw9Vu0Ts1Rq2Po3Nm4Lk5Ji6Hg7Fe8Dc9Ba0Zx1Yw2Vu3Ts4Rq5Po6Nm7Lk",
    attestSlot: 293840012, attestStatus: "confirmed", settleState: "pending",
  },
  {
    id: "s5", matchId: "m5", minute: 78, rule: "late_compression", kind: "call",
    severity: "warn", market: "1x2",
    message: "Late compression — draw firming",
    claimText: "CALL: Draw — settles on full-time result",
    callOutcome: "draw", pAtFire: 0.4,
    explanation: "After the 78' equaliser, draw odds compressed steadily. Market pricing a lock-in.",
    payloadHash: "def7890000abc1230000def7890000abc1230000def7890000abc1230000def0",
    attestSig: "2Mn3Op4Qr5St6Uv7Wx8Yz9Ab0Cd1Ef2Gh3Ij4Kl5Mn6Op7Qr8St9Uv0Wx1Yz2Ab",
    attestSlot: 293799455, attestStatus: "confirmed", settleState: "hit",
    settleSig: "9Pq0Rs1Tu2Vw3Xy4Za5Bc6De7Fg8Hi9Jk0Lm1No2Pq3Rs4Tu5Vw6Xy7Za8Bc9De",
  },
  {
    id: "s6", matchId: "m1", minute: 34, rule: "unexplained_move", kind: "observation",
    severity: "high", market: "1x2",
    message: "Move with no matching event",
    explanation: "Home prob moved 6pp with no event in the ±60s window. Flagged for integrity review.",
  },
];

export const LEADERBOARD: LeaderboardRow[] = [
  { wallet: "EdgeDeskA1go...worker", label: "EdgeDesk Algo", isAlgo: true, calls: 41, hits: 26, misses: 12, voids: 3, pending: 5 },
  { wallet: "7xKQ...9fB2", label: "demo.sol", isAlgo: false, calls: 18, hits: 11, misses: 6, voids: 1, pending: 2 },
  { wallet: "Ha3d...m0Zt", label: "marco.sol", isAlgo: false, calls: 12, hits: 6, misses: 5, voids: 1, pending: 0 },
];

export function matchById(id: string): Match | undefined {
  return MATCHES.find((m) => m.id === id);
}
export function signalsForMatch(id: string): Signal[] {
  return SIGNALS.filter((s) => s.matchId === id);
}
