// Applies migrations (and the 3 test accounts) to the database in DATABASE_URL (Neon).
// Locally you don't need this: the app does it by itself on first start.
//   DATABASE_URL=... npx tsx scripts/migrate.ts
import path from "node:path";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import * as schema from "../src/db/schema";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first.");
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const { seed } = await import("../src/db/seed");
  await seed(db);
  await pool.end();
  console.log("Database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
