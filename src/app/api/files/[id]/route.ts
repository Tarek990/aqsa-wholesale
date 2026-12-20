import { requireRole } from "@/lib/auth";
import { handler } from "@/lib/http";
import { uuid } from "@/lib/validation";
import { readUpload } from "@/server/uploads";

type P = { id: string };

// GET /api/files/:id   the image itself, only for people allowed to see it
export const GET = handler<P>(async (_req, { params }) => {
  const me = await requireRole();
  const f = await readUpload(me, uuid.parse((await params).id));
  return new Response(new Uint8Array(f.bytes), {
    headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
});
