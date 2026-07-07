// TxOddsClient — the Day-1 API spike lands here.
//
// Everything downstream (ingest, signal engine, attest/settle) depends ONLY on
// this interface, never on the raw TxODDS wire format. When the spike reveals
// the real shape (poll vs websocket, auth, rate limits, coverage), implement it
// here and the rest of the worker is untouched.

export interface RawMatch {
  id: string;
  home: string;
  away: string;
  status: string;
  minute: number;
  homeScore: number;
  awayScore: number;
}

export interface RawOdds {
  matchId: string;
  book: string;
  market: string;
  minute: number;
  home?: number;
  draw?: number;
  away?: number;
  over?: number;
  under?: number;
  ts: number;
}

export interface RawEvent {
  matchId: string;
  minute: number;
  type: string;
  team?: string;
  detail?: string;
}

export interface TxOddsClient {
  liveMatches(): Promise<RawMatch[]>;
  oddsFor(matchId: string): Promise<RawOdds[]>;
  eventsFor(matchId: string): Promise<RawEvent[]>;
}

const BASE = process.env.TXODDS_BASE_URL;
const KEY = process.env.TXODDS_API_KEY;

// Placeholder implementation. Replace method bodies after the spike.
export function createTxOddsClient(): TxOddsClient {
  if (!BASE || !KEY) {
    console.warn("[txodds] TXODDS_BASE_URL / TXODDS_API_KEY not set — client is a stub.");
  }
  return {
    async liveMatches() {
      // TODO(day1): GET ${BASE}/live?apikey=${KEY} → normalize → RawMatch[]
      return [];
    },
    async oddsFor(_matchId: string) {
      // TODO(day1): fetch odds time series for a match
      return [];
    },
    async eventsFor(_matchId: string) {
      // TODO(day1): fetch match events
      return [];
    },
  };
}
