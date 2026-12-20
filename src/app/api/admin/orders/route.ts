import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { adminOrders } from "@/server/orders";

// GET /api/admin/orders?status=new|preparing|prepared|cancelled&q=
export const GET = handler(async (req) => {
  await requireRole("admin");
  const sp = new URL(req.url).searchParams;
  const s = sp.get("status");
  const status = s === "new" || s === "preparing" || s === "prepared" || s === "cancelled" ? s : undefined;
  return json(await adminOrders({ status, q: sp.get("q")?.trim() || undefined }));
});
