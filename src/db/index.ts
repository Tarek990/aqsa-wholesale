import "server-only";
import path from "node:path";
import * as schema from "./schema";
import type { NeonDatabase } from "drizzle-orm/neon-serverless";

// One typed database handle for the whole app.
// - DATABASE_URL set (Neon on Vercel): real Postgres over Neon's driver.
// - DATABASE_URL empty (your laptop): PGlite, a real Postgres that runs inside Node
//   and keeps its data in ./.data/pglite. No install needed.
export type DB = NeonDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

type Holder = { promise?: Promise<DB> };
const g = globalThis as unknown as { __aqsaDb?: Holder };
const holder: Holder = (g.__aqsaDb ??= {});

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    return drizzle({ client: new Pool({ connectionString: url }), schema });
  }

  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_LOCAL_DB) {
    throw new Error("DATABASE_URL is required in production.");
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (dataDir !== ":memory:") (await import("node:fs")).mkdirSync(path.dirname(dataDir), { recursive: true });
  const client = new PGlite(dataDir === ":memory:" ? undefined : dataDir);
  const db = drizzle({ client, schema });
  // Local database: bring the schema up to date and add the test accounts automatically.
  await migrate(db, { migrationsFolder: MIGRATIONS });
  const { seed } = await import("./seed");
  await seed(db as unknown as DB);
  return db as unknown as DB;
}

export function getDb(): Promise<DB> {
  holder.promise ??= connect().catch((err) => {
    holder.promise = undefined;
    throw err;
  });
  return holder.promise;
}

export { schema };
