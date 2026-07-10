// TxOddsClient — real implementation against the TxLINE devnet API.
// Shapes confirmed by the Day-1 spike (see .secrets/spike-output.json).
//
// Everything downstream depends only on the Norm* types below, never on the raw
// TxLINE wire format. The 1X2 StablePrice feed already gives de-vigged implied
// probabilities (Pct), so no de-vig math is needed here.

import axios, { type AxiosInstance } from "axios";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const DEVNET_API = process.env.TXODDS_BASE_URL || "https://txline-dev.txodds.com/api";
const WORLD_CUP_COMPETITION_ID = 72;
const MARKET_1X2 = "1X2_PARTICIPANT_RESULT";

// ---- Normalized types (the only shapes the rest of the worker sees) ----
export interface NormMatch {
  fixtureId: number;
  home: string;
  away: string;
  competition: string;
  competitionId: number;
  startTime: number; // ms epoch
  participant1IsHome: boolean;
  gameState: number | null; // fixtures give an int code; 1 = scheduled/pre-match
}

export interface NormOdds {
  fixtureId: number;
  ts: number;
  market: string; // '1x2'
  inRunning: boolean;
  // de-vigged implied probabilities (from Pct), 0..1
  pHome: number;
  pDraw: number;
  pAway: number;
  // decimal odds (Prices / 1000)
  decHome: number;
  decDraw: number;
  decAway: number;
  messageId: string;
}

export interface NormEvent {
  fixtureId: number;
  ts: number;
  seq: number;
  action: string; // 'goal' | 'coverage_update' | 'comment' | ...
  gameState: string | null; // human string: 'scheduled' | 'finished' | ...
  stats: Record<string, unknown>;
  data: Record<string, unknown>;
}

// Raw shapes (partial — only fields we read)
interface RawFixture {
  FixtureId: number; Participant1: string; Participant2: string;
  Competition: string; CompetitionId: number; StartTime: number;
  Participant1IsHome: boolean; GameState?: number;
}
interface RawOdds {
  FixtureId: number; MessageId: string; Ts: number; SuperOddsType: string;
  InRunning: boolean; PriceNames: string[]; Prices: number[]; Pct: string[];
}
interface RawScore {
  FixtureId: number; Ts: number; Seq: number; Action: string;
  GameState?: string; Stats?: Record<string, unknown>; Data?: Record<string, unknown>;
}

export interface TxOddsClient {
  worldCupFixtures(): Promise<NormMatch[]>;
  oddsFor(fixtureId: number): Promise<NormOdds[]>;
  eventsFor(fixtureId: number): Promise<NormEvent[]>;
}

/** Load guest JWT + apiToken. Prefer env; fall back to the spike secrets in dev. */
function loadAuth(): { jwt: string; apiToken: string } {
  let jwt = process.env.TXODDS_JWT || "";
  let apiToken = process.env.TXODDS_API_TOKEN || "";
  if (!jwt || !apiToken) {
    const secrets = resolve(__dirname, "../../.secrets/spike-output.json");
    if (existsSync(secrets)) {
      const s = JSON.parse(readFileSync(secrets, "utf8"));
      jwt = jwt || s.jwt;
      apiToken = apiToken || s.apiToken;
    }
  }
  if (!jwt || !apiToken) {
    throw new Error("TxLINE auth missing. Set TXODDS_JWT + TXODDS_API_TOKEN, or run the spike to mint them.");
  }
  return { jwt, apiToken };
}

function toProb(pct: string): number {
  const n = Number(pct);
  return Number.isFinite(n) ? n / 100 : 0;
}

export function createTxOddsClient(): TxOddsClient {
  const { jwt, apiToken } = loadAuth();
  const api: AxiosInstance = axios.create({
    baseURL: DEVNET_API,
    headers: { Authorization: `Bearer ${jwt}`, "X-Api-Token": apiToken },
    timeout: 15000,
  });

  return {
    async worldCupFixtures() {
      const rows = (await api.get<RawFixture[]>("/fixtures/snapshot", {
        params: { competitionId: WORLD_CUP_COMPETITION_ID },
      })).data;
      return rows.map((f) => ({
        fixtureId: f.FixtureId,
        home: f.Participant1,
        away: f.Participant2,
        competition: f.Competition,
        competitionId: f.CompetitionId,
        startTime: f.StartTime,
        participant1IsHome: f.Participant1IsHome,
        gameState: f.GameState ?? null,
      }));
    },

    async oddsFor(fixtureId: number) {
      const rows = (await api.get<RawOdds[]>(`/odds/snapshot/${fixtureId}`)).data;
      return rows
        .filter((o) => o.SuperOddsType === MARKET_1X2 && o.PriceNames.length === 3)
        .map((o) => ({
          fixtureId: o.FixtureId,
          ts: o.Ts,
          market: "1x2",
          inRunning: o.InRunning,
          pHome: toProb(o.Pct[0]),
          pDraw: toProb(o.Pct[1]),
          pAway: toProb(o.Pct[2]),
          decHome: o.Prices[0] / 1000,
          decDraw: o.Prices[1] / 1000,
          decAway: o.Prices[2] / 1000,
          messageId: o.MessageId,
        }));
    },

    async eventsFor(fixtureId: number) {
      const rows = (await api.get<RawScore[]>(`/scores/snapshot/${fixtureId}`)).data;
      return rows.map((s) => ({
        fixtureId: s.FixtureId,
        ts: s.Ts,
        seq: s.Seq,
        action: s.Action,
        gameState: s.GameState ?? null,
        stats: s.Stats ?? {},
        data: s.Data ?? {},
      }));
    },
  };
}
