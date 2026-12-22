import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { reportInput, reports } from "@/server/reports";

// GET /api/admin/reports?days=7|30|90|365|0&quiet=7|14|30|60
export const GET = handler(async (req) => {
  await requireRole("admin");
  return json(await reports(reportInput.parse(Object.fromEntries(new URL(req.url).searchParams))));
});
