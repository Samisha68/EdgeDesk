import { NextRequest, NextResponse } from "next/server";
import { verifyStat, type Comparison } from "@/lib/verify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const fixtureId = Number(p.get("fixtureId"));
  const seq = Number(p.get("seq"));
  const statKey = Number(p.get("statKey"));
  const threshold = p.get("threshold") ? Number(p.get("threshold")) : 0;
  const comparison = (p.get("comparison") as Comparison) || "greaterThan";

  if (!fixtureId || Number.isNaN(seq) || !statKey) {
    return NextResponse.json({ error: "fixtureId, seq, statKey required" }, { status: 400 });
  }
  try {
    const result = await verifyStat({ fixtureId, seq, statKey, threshold, comparison });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ proven: null, error: (e as Error).message }, { status: 200 });
  }
}
