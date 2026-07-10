import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = (
      await pool.query(
        `select maker,
                coalesce(maker_label, maker) as label,
                (maker = 'algo') as is_algo,
                count(*)::int as calls,
                count(*) filter (where settle_state = 'hit')::int as hits,
                count(*) filter (where settle_state = 'miss')::int as misses,
                count(*) filter (where settle_state = 'void')::int as voids,
                count(*) filter (where settle_state = 'pending')::int as pending
         from predictions
         group by maker, maker_label
         order by hits desc, calls desc`,
      )
    ).rows;
    return NextResponse.json({ rows });
  } catch (e) {
    return NextResponse.json({ rows: [], error: (e as Error).message }, { status: 200 });
  }
}
