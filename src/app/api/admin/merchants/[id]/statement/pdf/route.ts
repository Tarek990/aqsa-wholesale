import { requireRole } from "@/lib/auth";
import { handler } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { statementPdf, pdfResponse } from "@/server/pdf";

type P = { id: string };

// GET /api/admin/merchants/:id/statement/pdf   the merchant's account statement
export const GET = handler<P>(async (_req, { params }) => {
  await requireRole("admin");
  return pdfResponse(await statementPdf(uuid.parse((await params).id)));
});
