import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { storeOrders } from "@/server/orders";

// GET /api/store/orders?status=new|preparing|prepared   (no prices)
export const GET = handler(async (req) => {
  await requireRole("storekeeper");
  const s = new URL(req.url).searchParams.get("status");
  return json(await storeOrders(s === "preparing" || s === "prepared" ? s : "new"));
});
