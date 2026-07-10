// Server-side Postgres pool for Next API routes. Reused across hot reloads.
import pg from "pg";

const g = globalThis as unknown as { __edgedeskPool?: pg.Pool };

export const pool: pg.Pool =
  g.__edgedeskPool ??
  new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 4,
  });

if (process.env.NODE_ENV !== "production") g.__edgedeskPool = pool;
