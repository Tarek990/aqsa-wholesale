import { requireRole } from "@/lib/auth";
import { body, handler, json } from "@/lib/http";
import { paymentInput, submitPayment } from "@/server/payments";

// POST /api/merchant/payments  { amount, method: instapay|wallet|cash|other, reference?, receiptImageId }
// Upload the receipt first with POST /api/uploads.
export const POST = handler(async (req) => {
  const me = await requireRole("merchant");
  return json(await submitPayment(me.id, me.name, await body(req, paymentInput)), 201);
});
