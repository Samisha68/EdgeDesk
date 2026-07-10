// Postgres pool for the worker. Reads DATABASE_URL from the repo-root .env.local.
import { config } from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, "../../.env.local") });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL not set — check repo-root .env.local");
}

export const pool = new pg.Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }, // Supabase requires SSL
  max: 4,
});

export const q = (text: string, params?: unknown[]) => pool.query(text, params);
