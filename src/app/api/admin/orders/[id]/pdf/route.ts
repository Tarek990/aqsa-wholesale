import { requireRole } from "@/lib/auth";
import { handler } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { adminInvoicePdf, pdfResponse } from "@/server/pdf";

type P = { id: string };

// GET /api/admin/orders/:id/pdf   the invoice of a prepared order
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("admin");
  return pdfResponse(await adminInvoicePdf(uuid.parse((await params).id)));
});
