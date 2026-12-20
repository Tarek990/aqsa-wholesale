import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { adminPayments, recordInput, recordPayment } from "@/server/payments";

// GET  /api/admin/payments?status=pending|approved|rejected
export const GET = handler(async (req) => {
  await requireRole("admin");
  const s = new URL(req.url).searchParams.get("status");
  return json(await adminPayments(s === "pending" || s === "approved" || s === "rejected" ? s : undefined));
});

// POST /api/admin/payments  { merchantId, amount, method, reference? }   record money received directly (approved at once)
export const POST = handler(async (req) => {
  const me = await requireRole("admin");
  return json(await recordPayment(me.id, await body(req, recordInput)), 201);
});
