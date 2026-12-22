import { requireRole } from "@/lib/auth";
import { handler } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { invoicePdf, pdfResponse } from "@/server/pdf";

type P = { id: string };

// GET /api/merchant/orders/:id/pdf   the invoice of my prepared order
export const GET = handler<P>(async (_req, { params }) => {
  const me = await requireRole("merchant");
  return pdfResponse(await invoicePdf(me.id, uuid.parse((await params).id)));
});
