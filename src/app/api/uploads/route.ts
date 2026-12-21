import { requireRole } from "@/lib/auth";
import { handler, json } from "@/lib/http";
import { saveUpload } from "@/server/uploads";

// POST /api/uploads   multipart form-data, field "file" (JPG/PNG/WEBP, max 5 MB)
// Merchant -> receipt photo. Storekeeper -> prepared-invoice photo. Admin -> product photo. Returns { id, url }.
export const POST = handler(async (req) => {
  const me = await requireRole("merchant", "storekeeper", "admin");
  return json(await saveUpload(me, req), 201);
});
