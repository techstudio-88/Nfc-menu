import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

type Database = ReturnType<typeof drizzle>;

const globalForDb = globalThis as typeof globalThis & {
  __tapMenuPool?: Pool;
  __tapMenuDb?: Database;
};

function getDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for database-backed routes. Configure it in the deployment environment.");
  }

  if (globalForDb.__tapMenuDb) return globalForDb.__tapMenuDb;

  const pool = globalForDb.__tapMenuPool ?? new Pool({
    connectionString: databaseUrl,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: process.env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: false },
  });

  globalForDb.__tapMenuPool = pool;
  const database = drizzle(pool);
  globalForDb.__tapMenuDb = database;
  return database;
}

// Defer database initialization until a database operation is actually invoked.
// Next.js can collect route metadata without production secrets at build time;
// database-backed requests still fail closed when DATABASE_URL is not set.
export const db = new Proxy({} as Database, {
  get(_target, property) {
    const database = getDatabase();
    const value = Reflect.get(database, property, database);
    return typeof value === "function" ? value.bind(database) : value;
  },
});
