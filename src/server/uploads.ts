import "server-only";
import { eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { orders, payments, uploads } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { errors } from "@/lib/http";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

// Checks the file's first bytes match the image type it claims to be.
function looksLike(b: Buffer, type: string) {
  if (type === "image/png") return b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === "image/jpeg") return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/webp") return b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP";
  return false;
}

export const fileUrl = (id: string) => `/api/files/${id}`;
export const fileIdFromUrl = (url: string | null) => url?.match(/^\/api\/files\/([0-9a-f-]{36})$/)?.[1] ?? null;

// Saves an image sent as multipart form-data (field "file").
export async function saveUpload(user: SessionUser, req: Request) {
  const kind = user.role === "merchant" ? "receipt" : user.role === "storekeeper" ? "invoice" : "product";
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw errors.badRequest("ابعت الصورة في حقل file.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw errors.badRequest("ابعت الصورة في حقل file.");
  if (!ALLOWED.includes(file.type)) throw errors.badRequest("الملف لازم يكون صورة (JPG أو PNG أو WEBP).");
  if (file.size > MAX_BYTES) throw errors.badRequest("الصورة أكبر من 5 ميجا.");
  const buf = Buffer.from(await file.arrayBuffer());
  // Trust the bytes, not the name or the declared type.
  if (!looksLike(buf, file.type)) throw errors.badRequest("الملف لازم يكون صورة (JPG أو PNG أو WEBP).");
  const db = await getDb();
  const [row] = await db
    .insert(uploads)
    .values({ ownerId: user.id, kind, mime: file.type, size: buf.length, data: buf.toString("base64") })
    .returning({ id: uploads.id });
  return { id: row.id, url: fileUrl(row.id) };
}

// An upload id given in a request must belong to the caller and not be used already.
export async function claimUpload(ownerId: string, id: string, kind: "receipt" | "invoice") {
  const db = await getDb();
  const [u] = await db.select({ ownerId: uploads.ownerId, kind: uploads.kind }).from(uploads).where(eq(uploads.id, id));
  if (!u || u.ownerId !== ownerId || u.kind !== kind) throw errors.badRequest("الصورة مش موجودة. ارفعها تاني.");
  const url = fileUrl(id);
  const [used] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.invoiceImageUrl, url))
    .union(db.select({ id: payments.id }).from(payments).where(eq(payments.receiptImageUrl, url)));
  if (used) throw errors.conflict("الصورة دي اتستخدمت قبل كده.");
  return url;
}

// A product photo given by the admin must be an uploaded product photo.
export async function assertProductImage(url: string | null | undefined) {
  if (!url) return;
  const id = fileIdFromUrl(url);
  if (!id) return; // an outside https link
  const db = await getDb();
  const [u] = await db.select({ kind: uploads.kind }).from(uploads).where(eq(uploads.id, id));
  if (!u || u.kind !== "product") throw errors.badRequest("الصورة مش موجودة. ارفعها تاني.", { imageUrl: "ارفع الصورة تاني." });
}

// Who may see an image: admin always; the uploader; storekeepers see invoices;
// the merchant sees the invoice photo of his own order.
export async function readUpload(user: SessionUser, id: string) {
  const db = await getDb();
  const [u] = await db.select().from(uploads).where(eq(uploads.id, id));
  if (!u) throw errors.notFound("الصورة");
  // Product photos are part of the catalogue: everyone logged in may see them.
  let ok = u.kind === "product" || user.role === "admin" || u.ownerId === user.id || (user.role === "storekeeper" && u.kind === "invoice");
  if (!ok && user.role === "merchant" && u.kind === "invoice") {
    const [o] = await db
      .select({ merchantId: orders.merchantId })
      .from(orders)
      .where(or(eq(orders.invoiceImageUrl, fileUrl(id))));
    ok = o?.merchantId === user.id;
  }
  if (!ok) throw errors.notFound("الصورة");
  return { mime: u.mime, bytes: Buffer.from(u.data, "base64") };
}
