import { requireRole } from "@/lib/auth";
import { handler } from "@/lib/http";
import { statementPdf, pdfResponse } from "@/server/pdf";

// GET /api/merchant/statement/pdf   my account statement
export const GET = handler(async () => {
  const me = await requireRole("merchant");
  return pdfResponse(await statementPdf(me.id));
});
