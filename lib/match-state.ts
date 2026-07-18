import type { Match } from "./types";

export function isChallengeOpen(match: Match, now = Date.now()): boolean {
  if (match.status !== "scheduled") return false;
  if (!match.kickoff) return true;
  return new Date(match.kickoff).getTime() > now;
}
