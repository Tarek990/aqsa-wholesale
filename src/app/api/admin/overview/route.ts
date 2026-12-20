import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { overview } from "@/server/settings";

// GET /api/admin/overview  -> numbers for the dashboard home
export const GET = handler(async () => {
  await requireRole("admin");
  return json(await overview());
});
