import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { dashboard } from "@/server/dashboard";

// GET /api/admin/dashboard  -> last 7 days, who owes most, latest orders
export const GET = handler(async () => {
  await requireRole("admin");
  return json(await dashboard());
});
