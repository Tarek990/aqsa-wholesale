import { defineConfig } from "drizzle-kit";

// `npm run db:generate` turns src/db/schema.ts into SQL migration files in ./drizzle.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
});
