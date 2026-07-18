// EdgeDesk domain types — shared shape between mock, worker, and UI.

export type Outcome = "home" | "draw" | "away";
export type MatchStatus = "scheduled" | "live" | "ht" | "ft" | "suspended";

export interface Match {
  id: string;
  home: string;
  away: string;
  homeCode: string; // 3-letter for compact display
  awayCode: string;
  competition: string;
  status: MatchStatus;
  minute: number;
  homeScore: number;
  awayScore: number;
  live: boolean;
  kickoff?: string;
}

export interface OddsPoint {
  t: number; // ms epoch
  minute: number;
  pHome: number; // de-vigged implied probability 0..1
  pDraw: number;
  pAway: number;
}

export type MatchEventType =
  | "kickoff"
  | "goal"
  | "red_card"
  | "yellow"
  | "penalty"
  | "sub"
  | "var"
  | "ht"
  | "ft";

export interface MatchEvent {
  id: string;
  matchId: string;
  minute: number;
  type: MatchEventType;
  team?: "home" | "away";
  detail?: string;
}

// A signal is either a settleable "call" or a feed-only "observation".
export type SignalKind = "call" | "observation";
export type Severity = "info" | "warn" | "high";
export type AttestStatus = "pending" | "confirmed" | "failed";
export type SettleState = "pending" | "hit" | "miss" | "void" | "unresolved";

export interface Signal {
  id: string;
  matchId: string;
  minute: number;
  rule: string;
  kind: SignalKind;
  severity: Severity;
  market: string;
  message: string; // short label
  claimText?: string; // falsifiable claim, calls only
  callOutcome?: Outcome; // calls only
  pAtFire?: number;
  explanation?: string; // AI/templated note
  // on-chain
  payloadHash?: string;
  attestSig?: string;
  attestSlot?: number;
  attestStatus?: AttestStatus;
  settleState?: SettleState;
  settleSig?: string;
}

export interface LeaderboardRow {
  wallet: string;
  label: string;
  isAlgo: boolean;
  calls: number;
  hits: number;
  misses: number;
  voids: number;
  pending: number;
}
