import assert from "node:assert/strict";
import test from "node:test";
import { isChallengeOpen } from "../lib/match-state";
import type { Match } from "../lib/types";

// Regression: ISSUE-001 — expired scheduled fixtures offered new challenges
// Found by /qa on 2026-07-18
// Report: .gstack/qa-reports/qa-report-localhost-2026-07-18.md
const fixture: Match = {
  id: "18209181",
  home: "France",
  away: "Morocco",
  homeCode: "FRA",
  awayCode: "MOR",
  competition: "World Cup",
  status: "scheduled",
  minute: 0,
  homeScore: 0,
  awayScore: 0,
  live: false,
  kickoff: "2026-07-10T01:30:00.000Z",
};

test("closes a scheduled fixture after kickoff", () => {
  assert.equal(isChallengeOpen(fixture, Date.parse("2026-07-18T00:00:00.000Z")), false);
});

test("keeps a scheduled fixture open before kickoff", () => {
  assert.equal(isChallengeOpen(fixture, Date.parse("2026-07-09T00:00:00.000Z")), true);
});

test("never opens a non-scheduled fixture", () => {
  assert.equal(isChallengeOpen({ ...fixture, status: "live", live: true }, Date.parse("2026-07-09T00:00:00.000Z")), false);
});
