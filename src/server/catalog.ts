import "server-only";
import { and, asc, desc, eq, ilike, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { categories, orderLines, products } from "@/db/schema";
import { errors } from "@/lib/http";
import { toPiasters, toPounds } from "@/lib/money";
import * as v from "@/lib/validation";
import { audit } from "./common";
import { assertProductImage } from "./uploads";

/* ───────────── Categories ───────────── */

export const categoryInput = z.object({
  name: z.string().trim().min(1, "اكتب اسم القسم.").max(60),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export async function listCategories() {
  const db = await getDb();
  return db
    .select({
      id: categories.id,
      name: categories.name,
      sortOrder: categories.sortOrder,
      productCount: sql<number>`(select count(*) from ${products} where ${products.categoryId} = ${categories.id})::int`,
    })
    .from(categories)
    .orderBy(desc(categories.updatedAt), desc(categories.createdAt));
}

export async function createCategory(actorId: string, input: z.infer<typeof categoryInput>) {
  const db = await getDb();
  const [c] = await db.insert(categories).values(input).returning();
  await audit(db, actorId, "create", "category", c.id, input);
  return c;
}

export async function updateCategory(actorId: string, id: string, input: Partial<z.infer<typeof categoryInput>>) {
  const db = await getDb();
  const [c] = await db.update(categories).set(input).where(eq(categories.id, id)).returning();
  if (!c) throw errors.notFound("القسم");
  await audit(db, actorId, "update", "category", id, input);
  return c;
}

export async function deleteCategory(actorId: string, id: string) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(products).where(eq(products.categoryId, id));
  if (Number(n) > 0) throw errors.conflict("القسم ده فيه منتجات. انقلها لقسم تاني أو احذفها الأول.");
  const rows = await db.delete(categories).where(eq(categories.id, id)).returning({ id: categories.id });
  if (!rows.length) throw errors.notFound("القسم");
  await audit(db, actorId, "delete", "category", id);
}

/* ───────────── Products ───────────── */

const productFields = {
  name: z.string().trim().min(1, "اكتب اسم المنتج.").max(120),
  categoryId: v.uuid,
  size: v.optionalText,
  // An uploaded photo (/api/files/<id>) or an https link. Optional.
  imageUrl: z
    .string()
    .max(1000)
    .refine((s) => /^\/api\/files\/[0-9a-f-]{36}$/.test(s) || /^https:\/\/\S+$/.test(s), "رابط الصورة غلط.")
    .optional()
    .nullable(),
  piecePrice: v.money,
  packPrice: v.money,
  cartonPrice: v.money,
  piecesPerPack: z.number().int().min(1, "لازم 1 على الأقل.").max(100000, "أقصى رقم 100000."),
  packsPerCarton: z.number().int().min(1, "لازم 1 على الأقل.").max(100000, "أقصى رقم 100000."),
  minPacks: z.number().int().min(1, "لازم 1 على الأقل.").max(100000, "أقصى رقم 100000."),
  // Optional most per order, in packs. Null = no limit.
  maxPacks: z.number().int().min(1, "لازم 1 على الأقل.").max(100000, "أقصى رقم 100000.").optional().nullable(),
  visible: z.boolean(),
  outOfStock: z.boolean(),
};
// Defaults only when creating. An update must never fill in a field it wasn't sent
// (zod applies .default() even inside .partial(), which used to reset min order and visibility).
export const productCreate = z.object({ ...productFields, minPacks: productFields.minPacks.default(1), visible: productFields.visible.default(true), outOfStock: productFields.outOfStock.default(false) });
export const productUpdate = z.object(productFields).partial();

type ProductRow = typeof products.$inferSelect & { categoryName: string | null; orderCount?: number };

function shapeProduct(p: ProductRow) {
  return {
    id: p.id,
    name: p.name,
    categoryId: p.categoryId,
    categoryName: p.categoryName,
    size: p.size,
    imageUrl: p.imageUrl,
    piecePrice: toPounds(p.piecePrice),
    packPrice: toPounds(p.packPrice),
    cartonPrice: toPounds(p.cartonPrice),
    piecesPerPack: p.piecesPerPack,
    packsPerCarton: p.packsPerCarton,
    minPacks: p.minPacks,
    maxPacks: p.maxPacks,
    visible: p.visible,
    outOfStock: p.outOfStock,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export function toRow(input: Partial<z.infer<typeof productCreate>>) {
  const row: Partial<typeof products.$inferInsert> = {};
  for (const [k, val] of Object.entries(input)) {
    if (val === undefined) continue;
    if (k === "piecePrice" || k === "packPrice" || k === "cartonPrice") (row as Record<string, unknown>)[k] = toPiasters(val as number);
    else (row as Record<string, unknown>)[k] = val;
  }
  return row;
}

async function assertCategory(id: string) {
  const db = await getDb();
  const [c] = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, id));
  if (!c) throw errors.badRequest("القسم ده مش موجود.", { categoryId: "اختار قسم موجود." });
}

export async function listProducts(opts: { q?: string; categoryId?: string; visible?: boolean }) {
  const db = await getDb();
  const conds = [];
  if (opts.q) conds.push(ilike(products.name, `%${opts.q}%`));
  if (opts.categoryId) conds.push(eq(products.categoryId, opts.categoryId));
  if (opts.visible !== undefined) conds.push(eq(products.visible, opts.visible));
  const rows = await db
    .select({ p: products, categoryName: categories.name })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(products.updatedAt), desc(products.createdAt));
  return rows.map((r) => shapeProduct({ ...r.p, categoryName: r.categoryName }));
}

export async function getProduct(id: string) {
  const db = await getDb();
  const [r] = await db
    .select({ p: products, categoryName: categories.name })
    .from(products)
    .leftJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(products.id, id));
  if (!r) throw errors.notFound("المنتج");
  return shapeProduct({ ...r.p, categoryName: r.categoryName });
}

export function assertMinMax(minPacks: number, maxPacks: number | null | undefined) {
  if (maxPacks != null && maxPacks < minPacks)
    throw errors.badRequest("أقصى كمية لازم تكون أكبر من أو تساوي أقل طلب.", { maxPacks: `لازم ${minPacks} أو أكتر.` });
}

export async function createProduct(actorId: string, input: z.infer<typeof productCreate>) {
  await assertCategory(input.categoryId);
  assertMinMax(input.minPacks, input.maxPacks);
  await assertProductImage(input.imageUrl);
  const db = await getDb();
  const [p] = await db
    .insert(products)
    .values(toRow(input) as typeof products.$inferInsert)
    .returning({ id: products.id });
  await audit(db, actorId, "create", "product", p.id, input);
  return getProduct(p.id);
}

// Price changes apply to new orders only: old orders keep the price saved on their lines.
export async function updateProduct(actorId: string, id: string, input: z.infer<typeof productUpdate>) {
  const before = await getProduct(id);
  if (input.categoryId) await assertCategory(input.categoryId);
  assertMinMax(input.minPacks ?? before.minPacks, input.maxPacks === undefined ? before.maxPacks : input.maxPacks);
  if (input.imageUrl !== undefined && input.imageUrl !== before.imageUrl) await assertProductImage(input.imageUrl);
  const db = await getDb();
  const row = toRow(input);
  if (Object.keys(row).length) await db.update(products).set(row).where(eq(products.id, id));
  await audit(db, actorId, "update", "product", id, { before, changes: input });
  return getProduct(id);
}

// Hard delete only if the product was never ordered. Otherwise hide it.
export async function deleteProduct(actorId: string, id: string) {
  const p = await getProduct(id);
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(orderLines).where(eq(orderLines.productId, id));
  if (Number(n) > 0) throw errors.conflict("المنتج ده اتطلب في أوردرات قبل كده، فمينفعش يتحذف. اخفيه بدل الحذف.");
  await db.delete(products).where(eq(products.id, id));
  await audit(db, actorId, "delete", "product", id, { name: p.name });
}
