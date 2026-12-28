import "server-only";
import { and, asc, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  categories,
  merchantProductDiscounts,
  merchantProfiles,
  orderLines,
  orders,
  payments,
  products,
  users,
} from "@/db/schema";
import { errors } from "@/lib/http";
import { applyDiscount, toPct, toPiasters, toPounds } from "@/lib/money";
import { money, optionalText, uuid } from "@/lib/validation";
import { activeStorekeeperIds, adminIds, audit, notify, type Exec } from "./common";
import { claimUpload } from "./uploads";

export type Unit = "piece" | "pack" | "carton";
export type OrderStatus = "new" | "preparing" | "prepared" | "cancelled";
const UNIT_AR: Record<Unit, string> = { piece: "قطعة", pack: "باكو", carton: "كرتونة" };

type ProductRow = typeof products.$inferSelect;

export const unitPrice = (p: ProductRow, u: Unit) => (u === "carton" ? p.cartonPrice : u === "pack" ? p.packPrice : p.piecePrice);
// Minimum quantity per unit. The admin sets it in packs.
export const minQty = (p: ProductRow, u: Unit) => (u === "pack" ? p.minPacks : u === "piece" ? p.minPacks * p.piecesPerPack : 1);
// Most per order in this unit (null = no limit). The admin sets it in packs.
export const maxQty = (p: ProductRow, u: Unit) =>
  p.maxPacks == null ? null : u === "pack" ? p.maxPacks : u === "piece" ? p.maxPacks * p.piecesPerPack : Math.floor(p.maxPacks / p.packsPerCarton);
// How many packs a line is, so lines of the same product in different units add up.
const packsOf = (p: ProductRow, u: Unit, qty: number) => (u === "pack" ? qty : u === "carton" ? qty * p.packsPerCarton : qty / p.piecesPerPack);
const qtyLabel = (q: number, u: Unit) => `${q} ${UNIT_AR[u]}`;
const maxMsg = (p: ProductRow) => `أقصى كمية من «${p.name}» في الأوردر الواحد ${p.maxPacks} باكو.`;

/* ───────────── Merchant helpers ───────────── */

async function merchantInfo(db: Exec, merchantId: string) {
  const [m] = await db
    .select({ discountBp: merchantProfiles.discountBp, creditLimit: merchantProfiles.creditLimit })
    .from(merchantProfiles)
    .where(eq(merchantProfiles.userId, merchantId));
  const special = await db
    .select({ productId: merchantProductDiscounts.productId, discountBp: merchantProductDiscounts.discountBp })
    .from(merchantProductDiscounts)
    .where(eq(merchantProductDiscounts.merchantId, merchantId));
  return {
    discountBp: m?.discountBp ?? 0,
    creditLimit: m?.creditLimit ?? null,
    special: new Map(special.map((s) => [s.productId, s.discountBp])),
  };
}

// What the merchant owes right now: prepared orders minus approved payments (piasters).
export async function merchantBalance(db: Exec, merchantId: string) {
  const res = await db.execute(
    sql`select
      coalesce((select sum(${orders.finalTotal}) from ${orders} where ${orders.merchantId} = ${merchantId} and ${orders.status} = 'prepared'), 0)::bigint as due,
      coalesce((select sum(${payments.amount}) from ${payments} where ${payments.merchantId} = ${merchantId} and ${payments.status} = 'approved'), 0)::bigint as paid,
      coalesce((select sum(${payments.amount}) from ${payments} where ${payments.merchantId} = ${merchantId} and ${payments.status} = 'pending'), 0)::bigint as pending`,
  );
  const row = (res as unknown as { rows: Record<string, unknown>[] }).rows[0];
  const due = Number(row.due),
    paid = Number(row.paid),
    pending = Number(row.pending);
  return { due, paid, pending, balance: due - paid };
}

/* ───────────── Catalogue for the merchant (with his prices) ───────────── */

export async function merchantCatalog(merchantId: string) {
  const db = await getDb();
  const info = await merchantInfo(db, merchantId);
  const cats = await db.select({ id: categories.id, name: categories.name }).from(categories).orderBy(desc(categories.updatedAt), desc(categories.createdAt));
  const rows = await db
    .select({ p: products, categoryName: categories.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(products.visible, true))
    .orderBy(products.outOfStock, desc(products.updatedAt), desc(products.createdAt)); // out of stock goes last
  const usedCats = new Set(rows.map((r) => r.p.categoryId));
  return {
    discountPct: toPct(info.discountBp),
    categories: cats.filter((c) => usedCats.has(c.id)),
    products: rows.map(({ p, categoryName }) => {
      const sp = info.special.get(p.id);
      const bp = sp ?? info.discountBp;
      const unit = (u: Unit) => ({
        price: toPounds(unitPrice(p, u)),
        net: toPounds(applyDiscount(unitPrice(p, u), bp)),
        min: minQty(p, u),
        max: maxQty(p, u),
      });
      return {
        id: p.id,
        name: p.name,
        size: p.size,
        imageUrl: p.imageUrl,
        categoryId: p.categoryId,
        categoryName,
        piecesPerPack: p.piecesPerPack,
        packsPerCarton: p.packsPerCarton,
        minPacks: p.minPacks,
        maxPacks: p.maxPacks,
        discountPct: toPct(bp),
        specialDiscount: sp != null,
        outOfStock: p.outOfStock,
        units: { carton: unit("carton"), pack: unit("pack"), piece: unit("piece") },
      };
    }),
  };
}

/* ───────────── Placing / editing / cancelling orders (merchant) ───────────── */

export const orderInput = z.object({
  items: z
    .array(
      z.object({
        productId: uuid,
        unit: z.enum(["piece", "pack", "carton"]),
        qty: z.number().int("الكمية لازم تكون رقم صحيح.").positive("الكمية لازم تكون أكبر من صفر.").max(100000),
      }),
    )
    .min(1, "السلة فاضية.")
    .max(200),
  notes: optionalText,
});
export type OrderInput = z.infer<typeof orderInput>;

// Prices a cart before it is ordered, so the totals the merchant sees come from the server.
// Never fails on a line: a hidden product or a quantity under the minimum is reported on that line.
export const quoteInput = z.object({
  items: z
    .array(
      z.object({
        productId: uuid,
        unit: z.enum(["piece", "pack", "carton"]),
        qty: z.number().int().min(0).max(100000),
      }),
    )
    .max(200),
  // Set when the cart is an edit of an open order, so that order isn't counted twice.
  editingOrderId: uuid.nullish(),
});

export async function quoteCart(merchantId: string, input: z.infer<typeof quoteInput>) {
  const db = await getDb();
  const ids = [...new Set(input.items.map((i) => i.productId))];
  const prods = ids.length ? await db.select().from(products).where(inArray(products.id, ids)) : [];
  const byId = new Map(prods.map((p) => [p.id, p]));
  const info = await merchantInfo(db, merchantId);
  // Packs of each product across all its lines, to check the per-order maximum.
  const packs = new Map<string, number>();
  for (const it of input.items) {
    const p = byId.get(it.productId);
    if (p) packs.set(p.id, (packs.get(p.id) ?? 0) + packsOf(p, it.unit, it.qty));
  }
  let orig = 0;
  let net = 0;
  const lines = input.items.map((it) => {
    const p = byId.get(it.productId);
    if (!p || !p.visible || p.outOfStock) return { productId: it.productId, unit: it.unit, qty: it.qty, available: false as const };
    const price = unitPrice(p, it.unit);
    const unitNet = applyDiscount(price, info.special.get(p.id) ?? info.discountBp);
    const min = minQty(p, it.unit);
    orig += price * it.qty;
    net += unitNet * it.qty;
    return {
      productId: p.id,
      unit: it.unit,
      qty: it.qty,
      available: true as const,
      min,
      belowMin: it.qty < min,
      max: maxQty(p, it.unit),
      maxPacks: p.maxPacks,
      aboveMax: p.maxPacks != null && (packs.get(p.id) ?? 0) > p.maxPacks,
      maxMessage: p.maxPacks != null ? maxMsg(p) : null,
      unitPrice: toPounds(price),
      unitNet: toPounds(unitNet),
      origTotal: toPounds(price * it.qty),
      total: toPounds(unitNet * it.qty),
    };
  });
  const limitMessage = await limitProblem(db, merchantId, info.creditLimit, net, input.editingOrderId);
  return { lines, origTotal: toPounds(orig), discount: toPounds(orig - net), total: toPounds(net), limitMessage };
}

// Merges duplicates, checks every product and minimum, and prices each line.
async function priceLines(db: Exec, merchantId: string, input: OrderInput) {
  const merged = new Map<string, { productId: string; unit: Unit; qty: number }>();
  for (const it of input.items) {
    const k = `${it.productId}:${it.unit}`;
    const cur = merged.get(k);
    merged.set(k, { ...it, qty: (cur?.qty ?? 0) + it.qty });
  }
  const ids = [...new Set([...merged.values()].map((i) => i.productId))];
  const prods = await db.select().from(products).where(inArray(products.id, ids));
  const byId = new Map(prods.map((p) => [p.id, p]));
  const info = await merchantInfo(db, merchantId);
  const lines = [...merged.values()].map((it) => {
    const p = byId.get(it.productId);
    if (!p || !p.visible) throw errors.badRequest("في منتج في السلة مبقاش متاح. شيله وجرّب تاني.");
    if (p.outOfStock) throw errors.badRequest(`«${p.name}» خلص من المخزن. شيله من السلة وكمّل.`);
    const min = minQty(p, it.unit);
    if (it.qty < min) throw errors.badRequest(`أقل كمية من «${p.name}» هي ${qtyLabel(min, it.unit)}.`);
    const bp = info.special.get(p.id) ?? info.discountBp;
    return { productId: p.id, productName: p.name, unit: it.unit, qtyOrdered: it.qty, unitPrice: unitPrice(p, it.unit), discountBp: bp };
  });
  const packs = new Map<string, number>();
  for (const l of lines) {
    const p = byId.get(l.productId)!;
    const n = (packs.get(p.id) ?? 0) + packsOf(p, l.unit, l.qtyOrdered);
    packs.set(p.id, n);
    if (p.maxPacks != null && n > p.maxPacks) throw errors.badRequest(maxMsg(p));
  }
  const total = lines.reduce((a, l) => a + applyDiscount(l.unitPrice, l.discountBp) * l.qtyOrdered, 0);
  return { lines, total };
}

// How much of his credit limit a merchant has used: what he owes for prepared orders
// plus the estimated value of his orders that are not prepared yet (piasters).
export async function creditUse(db: Exec, merchantId: string, creditLimit: number | null, exceptOrderId?: string | null) {
  const { balance } = await merchantBalance(db, merchantId);
  const [r] = await db
    .select({ open: sql<string>`coalesce(sum(${orders.estimatedTotal}), 0)::bigint` })
    .from(orders)
    .where(and(eq(orders.merchantId, merchantId), inArray(orders.status, ["new", "preparing"]), exceptOrderId ? ne(orders.id, exceptOrderId) : undefined));
  const open = Number(r.open);
  return { balance, open, available: creditLimit == null ? null : Math.max(0, creditLimit - balance - open) };
}

const egp = (p: number) => `${toPounds(p).toLocaleString("en-US")} ج.م`;

// The message when an order of `total` would pass the limit, or null when it is fine.
// The merchant must not learn the limit itself, so the message never says it or what is left of it.
async function limitProblem(db: Exec, merchantId: string, creditLimit: number | null, total: number, editingOrderId?: string | null) {
  if (creditLimit == null) return null;
  const { balance, open, available } = await creditUse(db, merchantId, creditLimit, editingOrderId);
  if (total <= available!) return null;
  if (editingOrderId) {
    // Making an open order smaller is always allowed, even when already over the limit.
    const [cur] = await db.select({ t: orders.estimatedTotal }).from(orders).where(and(eq(orders.id, editingOrderId), eq(orders.merchantId, merchantId)));
    if (cur && total <= cur.t) return null;
  }
  const parts = ["الأوردر ده أكبر من المسموح ليك دلوقتي."];
  if (balance > 0) parts.push(`عليك ${egp(balance)}.`);
  if (open > 0) parts.push(`عندك أوردرات لسه ما اتجهزتش بـ ${egp(open)}.`);
  parts.push(balance > 0 ? "قلّل الكميات أو سدّد جزء من اللي عليك." : "قلّل الكميات، أو كلّم الشركة.");
  return parts.join(" ");
}

// Call inside a transaction. Locks the merchant's row first, so two orders sent
// at the same moment can't both use the same remaining credit.
async function assertWithinLimit(tx: Exec, merchantId: string, total: number, editingOrderId?: string) {
  await tx.execute(sql`select 1 from ${merchantProfiles} where ${merchantProfiles.userId} = ${merchantId} for update`);
  const [m] = await tx.select({ creditLimit: merchantProfiles.creditLimit }).from(merchantProfiles).where(eq(merchantProfiles.userId, merchantId));
  const problem = await limitProblem(tx, merchantId, m?.creditLimit ?? null, total, editingOrderId);
  if (problem) throw errors.conflict(problem);
}

const noteText = (notes?: string | null) => (notes ? ` ملاحظته: ${notes}` : "");

export async function placeOrder(merchantId: string, merchantName: string, input: OrderInput) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const { lines, total } = await priceLines(tx, merchantId, input);
    await assertWithinLimit(tx, merchantId, total);
    const [o] = await tx
      .insert(orders)
      .values({ merchantId, estimatedTotal: total, notes: input.notes ?? null })
      .returning({ id: orders.id, number: orders.number });
    await tx.insert(orderLines).values(lines.map((l) => ({ ...l, orderId: o.id })));
    await notify(tx, await activeStorekeeperIds(tx), `أوردر جديد #${o.number}`, `${merchantName} بعت أوردر فيه ${lines.length} صنف. محتاج يتجهز.${noteText(input.notes)}`, `/store/orders/${o.id}`);
    await notify(tx, await adminIds(tx), `أوردر جديد #${o.number}`, `${merchantName} بعت أوردر بقيمة تقريبية ${toPounds(total).toLocaleString("en-US")} ج.م.${noteText(input.notes)}`, `/admin/orders?open=${o.id}`);
    return { id: o.id, number: o.number };
  });
}

async function ownOrder(db: Exec, merchantId: string, id: string) {
  const [o] = await db.select().from(orders).where(and(eq(orders.id, id), eq(orders.merchantId, merchantId)));
  if (!o) throw errors.notFound("الأوردر");
  return o;
}

const tooLate = () => errors.conflict("المخزن بدأ يجهز الأوردر ده، فمينفعش يتعدل أو يتلغي دلوقتي.");

export async function editOrder(merchantId: string, merchantName: string, id: string, input: OrderInput) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Lock the row so a storekeeper can't start it while we edit.
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const o = await ownOrder(tx, merchantId, id);
    if (o.status !== "new") throw tooLate();
    const { lines, total } = await priceLines(tx, merchantId, input);
    await assertWithinLimit(tx, merchantId, total, id);
    await tx.delete(orderLines).where(eq(orderLines.orderId, id));
    await tx.insert(orderLines).values(lines.map((l) => ({ ...l, orderId: id })));
    await tx.update(orders).set({ estimatedTotal: total, notes: input.notes ?? null }).where(eq(orders.id, id));
    await notify(tx, await activeStorekeeperIds(tx), `أوردر #${o.number} اتعدّل`, `${merchantName} عدّل الأوردر. بص على الأصناف الجديدة.${noteText(input.notes)}`, `/store/orders/${id}`);
    await notify(tx, await adminIds(tx), `أوردر #${o.number} اتعدّل`, `${merchantName} عدّل الأوردر. القيمة التقريبية بقت ${egp(total)}.${noteText(input.notes)}`, `/admin/orders?open=${o.id}`);
    return { id, number: o.number };
  });
}

export async function cancelOwnOrder(merchantId: string, merchantName: string, id: string) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const o = await ownOrder(tx, merchantId, id);
    if (o.status === "cancelled") return { ok: true };
    if (o.status !== "new") throw tooLate();
    await tx.update(orders).set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: merchantId, cancelReason: "التاجر لغاه" }).where(eq(orders.id, id));
    await notify(tx, await activeStorekeeperIds(tx), `أوردر #${o.number} اتلغى`, `${merchantName} لغى الأوردر. متجهزوش.`, `/store/orders/${id}`);
    await notify(tx, await adminIds(tx), `أوردر #${o.number} اتلغى`, `${merchantName} لغى الأوردر قبل ما يتجهز.`, `/admin/orders?open=${o.id}`);
    return { ok: true };
  });
}

// "Order again": the lines of an old order that can be ordered today, fitted to today's
// minimum and maximum, plus what was left out or changed so the merchant is told.
export async function reorderLines(merchantId: string, id: string) {
  const db = await getDb();
  await ownOrder(db, merchantId, id);
  const ls = await db.select().from(orderLines).where(eq(orderLines.orderId, id));
  const prods = ls.length ? await db.select().from(products).where(inArray(products.id, ls.map((l) => l.productId))) : [];
  const byId = new Map(prods.map((p) => [p.id, p]));
  const lines: { productId: string; unit: Unit; qty: number }[] = [];
  const skipped: { name: string; reason: "unavailable" | "out_of_stock" }[] = [];
  const changed: { name: string; from: number; to: number; unit: Unit }[] = [];
  for (const l of ls) {
    const p = byId.get(l.productId);
    const max = p ? maxQty(p, l.unit) : null;
    const min = p ? minQty(p, l.unit) : 1;
    if (!p || !p.visible || (max != null && max < min)) skipped.push({ name: l.productName, reason: "unavailable" });
    else if (p.outOfStock) skipped.push({ name: p.name, reason: "out_of_stock" });
    else {
      const qty = Math.min(Math.max(l.qtyOrdered, min), max ?? Infinity);
      if (qty !== l.qtyOrdered) changed.push({ name: p.name, from: l.qtyOrdered, to: qty, unit: l.unit });
      lines.push({ productId: p.id, unit: l.unit, qty });
    }
  }
  return { lines, skipped, changed };
}

/* ───────────── Reading orders ───────────── */

const lineNet = (l: { unitPrice: number; discountBp: number }) => applyDiscount(l.unitPrice, l.discountBp);

// Payments are for the whole account, not one order. To show "paid / partly paid" per order,
// approved payments are applied to prepared orders from the oldest to the newest.
async function paidPerOrder(db: Exec, merchantId: string) {
  const prepared = await db
    .select({ id: orders.id, total: orders.finalTotal })
    .from(orders)
    .where(and(eq(orders.merchantId, merchantId), eq(orders.status, "prepared")))
    .orderBy(asc(orders.preparedAt), asc(orders.number));
  let { paid } = await merchantBalance(db, merchantId);
  const out = new Map<string, number>();
  for (const o of prepared) {
    const take = Math.min(paid, o.total ?? 0);
    out.set(o.id, take);
    paid -= take;
  }
  return out;
}

function displayStatus(status: OrderStatus, lines: { qtyOrdered: number; qtyPrepared: number | null }[], due: number, paid: number) {
  if (status !== "prepared") return status;
  if (due > 0 && paid >= due) return "paid";
  if (due === 0) return lines.some((l) => (l.qtyPrepared ?? 0) > 0) ? "paid" : "empty"; // empty = nothing was available
  if (paid > 0) return "part_paid";
  return lines.some((l) => (l.qtyPrepared ?? 0) < l.qtyOrdered) ? "prepared_partial" : "prepared";
}

export async function merchantOrders(merchantId: string) {
  const db = await getDb();
  const list = await db.select().from(orders).where(eq(orders.merchantId, merchantId)).orderBy(desc(orders.updatedAt), desc(orders.number));
  const ids = list.map((o) => o.id);
  const lines = ids.length ? await db.select().from(orderLines).where(inArray(orderLines.orderId, ids)) : [];
  const paidMap = await paidPerOrder(db, merchantId);
  return list.map((o) => {
    const ls = lines.filter((l) => l.orderId === o.id);
    const due = o.finalTotal ?? 0;
    const paid = paidMap.get(o.id) ?? 0;
    return {
      id: o.id,
      number: o.number,
      status: o.status,
      displayStatus: displayStatus(o.status, ls, due, paid),
      lineCount: ls.length,
      amount: toPounds(o.status === "prepared" ? due : o.estimatedTotal),
      remaining: o.status === "prepared" ? toPounds(Math.max(0, due - paid)) : null,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    };
  });
}

// The newest order that wasn't cancelled, for "order again" on the home page.
export async function lastOrder(merchantId: string) {
  const db = await getDb();
  const [o] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.merchantId, merchantId), ne(orders.status, "cancelled")))
    .orderBy(desc(orders.number))
    .limit(1);
  if (!o) return null;
  const { id, number, status, displayStatus, createdAt, estimatedTotal, finalTotal, lines } = await merchantOrder(merchantId, o.id);
  return { id, number, status, displayStatus, createdAt, amount: status === "prepared" ? finalTotal : estimatedTotal, lines: lines.map((l) => ({ id: l.id, name: l.productName, imageUrl: l.imageUrl, unit: l.unit, qty: l.qtyOrdered })) };
}

export async function merchantOrder(merchantId: string, id: string) {
  const db = await getDb();
  const o = await ownOrder(db, merchantId, id);
  const ls = await db.select().from(orderLines).where(eq(orderLines.orderId, id));
  const prods = ls.length ? await db.select({ id: products.id, size: products.size, imageUrl: products.imageUrl }).from(products).where(inArray(products.id, ls.map((l) => l.productId))) : [];
  const paid = (await paidPerOrder(db, merchantId)).get(id) ?? 0;
  const due = o.finalTotal ?? 0;
  // The bill: what was prepared, or what was ordered while it isn't prepared yet.
  const billQty = (l: { qtyOrdered: number; qtyPrepared: number | null }) => (o.status === "prepared" ? (l.qtyPrepared ?? 0) : l.qtyOrdered);
  const itemsTotal = ls.reduce((s, l) => s + l.unitPrice * billQty(l), 0);
  const itemsNet = ls.reduce((s, l) => s + lineNet(l) * billQty(l), 0);
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    displayStatus: displayStatus(o.status, ls, due, paid),
    itemsTotal: toPounds(itemsTotal),
    itemsDiscount: toPounds(itemsTotal - itemsNet),
    notes: o.notes,
    createdAt: o.createdAt,
    preparedAt: o.preparedAt,
    cancelledAt: o.cancelledAt,
    cancelReason: o.cancelReason,
    invoiceImageUrl: o.invoiceImageUrl,
    canEdit: o.status === "new",
    estimatedTotal: toPounds(o.estimatedTotal),
    finalTotal: o.finalTotal == null ? null : toPounds(due),
    extraDiscount: toPounds(o.extraDiscount),
    correctionReason: o.correctionReason,
    correctedAt: o.correctedAt,
    paid: toPounds(paid),
    remaining: o.status === "prepared" ? toPounds(Math.max(0, due - paid)) : null,
    lines: ls.map((l) => ({
      id: l.id,
      productId: l.productId,
      productName: l.productName,
      size: prods.find((p) => p.id === l.productId)?.size ?? null,
      imageUrl: prods.find((p) => p.id === l.productId)?.imageUrl ?? null,
      unit: l.unit,
      qtyOrdered: l.qtyOrdered,
      qtyPrepared: l.qtyPrepared,
      price: toPounds(l.unitPrice),
      net: toPounds(lineNet(l)),
      discountPct: toPct(l.discountBp),
      total: toPounds(lineNet(l) * (o.status === "prepared" ? (l.qtyPrepared ?? 0) : l.qtyOrdered)),
    })),
  };
}

/* ───────────── Storekeeper (no prices at all) ───────────── */

export async function storeOrders(status: "new" | "preparing" | "prepared") {
  const db = await getDb();
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      preparingStartedAt: orders.preparingStartedAt,
      preparedAt: orders.preparedAt,
      merchantName: users.name,
      shopName: merchantProfiles.shopName,
      preparedByName: sql<string | null>`(select ${users.name} from ${users} where ${users.id} = ${orders.preparedBy})`,
      lineCount: sql<number>`(select count(*) from ${orderLines} where ${orderLines.orderId} = ${orders.id})::int`,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.merchantId))
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, orders.merchantId))
    .where(eq(orders.status, status))
    .orderBy(desc(orders.updatedAt), desc(orders.number))
    .limit(status === "prepared" ? 100 : 500);
  const counts = await db
    .select({ status: orders.status, n: sql<number>`count(*)::int` })
    .from(orders)
    .where(inArray(orders.status, ["new", "preparing"]))
    .groupBy(orders.status);
  return {
    counts: {
      new: Number(counts.find((c) => c.status === "new")?.n ?? 0),
      preparing: Number(counts.find((c) => c.status === "preparing")?.n ?? 0),
    },
    orders: rows.map((r) => ({ ...r, lineCount: Number(r.lineCount) })),
  };
}

export async function storeOrder(id: string) {
  const db = await getDb();
  const [o] = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      notes: orders.notes,
      createdAt: orders.createdAt,
      preparingStartedAt: orders.preparingStartedAt,
      preparedAt: orders.preparedAt,
      invoiceImageUrl: orders.invoiceImageUrl,
      cancelReason: orders.cancelReason,
      merchantName: users.name,
      shopName: merchantProfiles.shopName,
      preparedBy: orders.preparedBy,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.merchantId))
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, orders.merchantId))
    .where(eq(orders.id, id));
  if (!o) throw errors.notFound("الأوردر");
  const ls = await db
    .select({
      id: orderLines.id,
      productName: orderLines.productName,
      size: products.size,
      unit: orderLines.unit,
      qtyOrdered: orderLines.qtyOrdered,
      qtyPrepared: orderLines.qtyPrepared,
      piecesPerPack: products.piecesPerPack,
      packsPerCarton: products.packsPerCarton,
    })
    .from(orderLines)
    .innerJoin(products, eq(products.id, orderLines.productId))
    .where(eq(orderLines.orderId, id))
    .orderBy(asc(orderLines.productName));
  const preparedByName = o.preparedBy
    ? ((await db.select({ name: users.name }).from(users).where(eq(users.id, o.preparedBy)))[0]?.name ?? null)
    : null;
  return { ...o, preparedByName, lines: ls };
}

export async function startPreparing(storekeeperId: string, id: string) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const [o] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!o) throw errors.notFound("الأوردر");
    if (o.status === "preparing" && o.preparedBy === storekeeperId) return { ok: true };
    if (o.status === "cancelled") throw errors.conflict("الأوردر ده اتلغى.");
    if (o.status !== "new") throw errors.conflict("الأوردر ده حد تاني بدأ يجهزه أو خلص.");
    await tx.update(orders).set({ status: "preparing", preparedBy: storekeeperId, preparingStartedAt: new Date() }).where(eq(orders.id, id));
    await notify(tx, [o.merchantId], `بدأنا نجهز أوردر #${o.number}`, "المخزن بدأ يجهز الأوردر، فمبقاش ينفع يتعدل أو يتلغي.", `/merchant/orders/${id}`);
    return { ok: true };
  });
}

export const finishInput = z.object({
  lines: z.array(z.object({ lineId: uuid, qtyPrepared: z.number().int().min(0) })).min(1),
  invoiceImageId: uuid.optional(),
});

export async function finishPreparing(storekeeperId: string, id: string, input: z.infer<typeof finishInput>) {
  const db = await getDb();
  const invoiceUrl = input.invoiceImageId ? await claimUpload(storekeeperId, input.invoiceImageId, "invoice") : null;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const [o] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!o) throw errors.notFound("الأوردر");
    if (o.status !== "preparing") throw errors.conflict(o.status === "prepared" ? "الأوردر ده اتأكد تجهيزه قبل كده." : "لازم تدوس «بدء التجهيز» الأول.");
    const ls = await tx.select().from(orderLines).where(eq(orderLines.orderId, id));
    const given = new Map(input.lines.map((l) => [l.lineId, l.qtyPrepared]));
    if (ls.some((l) => !given.has(l.id)) || given.size !== ls.length) throw errors.badRequest("لازم تكتب الكمية اللي اتجهزت لكل صنف.");
    let total = 0;
    for (const l of ls) {
      const q = given.get(l.id)!;
      if (q > l.qtyOrdered) throw errors.badRequest(`«${l.productName}»: اللي اتجهز أكتر من المطلوب.`);
      total += lineNet(l) * q;
      await tx.update(orderLines).set({ qtyPrepared: q }).where(eq(orderLines.id, l.id));
    }
    await tx
      .update(orders)
      .set({ status: "prepared", finalTotal: total, preparedAt: new Date(), preparedBy: storekeeperId, invoiceImageUrl: invoiceUrl })
      .where(eq(orders.id, id));
    // Say plainly what is missing: "3 من 5 باكو" or "ما اتجهزش".
    const missing = ls
      .filter((l) => given.get(l.id)! < l.qtyOrdered)
      .map((l) => `${l.productName} (${given.get(l.id) ? `اتجهز ${given.get(l.id)} من ${qtyLabel(l.qtyOrdered, l.unit)}` : "ما اتجهزش"})`);
    const nothing = ls.every((l) => given.get(l.id) === 0);
    const due = `المطلوب منك ${egp(total)}.`;
    const [title, text] = !missing.length
      ? [`أوردر #${o.number} اتجهز`, `اتجهز بالكامل. ${due}`]
      : nothing
        ? [`أوردر #${o.number} ما اتجهزش`, "مفيش ولا صنف منه كان متاح، ومش مطلوب منك حاجة عليه."]
        : [`أوردر #${o.number} اتجهز جزء منه`, `الناقص: ${missing.join("، ")}. ${due}`];
    await notify(tx, [o.merchantId], title, text, `/merchant/orders/${id}`);
    await notify(tx, await adminIds(tx), `أوردر #${o.number} اتجهز`, `القيمة النهائية ${toPounds(total).toLocaleString("en-US")} ج.م.`, `/admin/orders`);
    return { ok: true, finalTotal: toPounds(total) };
  });
}

/* ───────────── Admin ───────────── */

export async function adminOrders(opts: { status?: OrderStatus; q?: string }) {
  const db = await getDb();
  const conds = [];
  if (opts.status) conds.push(eq(orders.status, opts.status));
  if (opts.q) {
    const n = Number(opts.q.replace(/^#/, ""));
    conds.push(
      or(
        ilike(users.name, `%${opts.q}%`),
        ilike(merchantProfiles.shopName, `%${opts.q}%`),
        ...(Number.isInteger(n) && n > 0 ? [eq(orders.number, n)] : []),
      ),
    );
  }
  const rows = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      preparedAt: orders.preparedAt,
      estimatedTotal: orders.estimatedTotal,
      finalTotal: orders.finalTotal,
      merchantId: orders.merchantId,
      merchantName: users.name,
      shopName: merchantProfiles.shopName,
      lineCount: sql<number>`(select count(*) from ${orderLines} where ${orderLines.orderId} = ${orders.id})::int`,
    })
    .from(orders)
    .innerJoin(users, eq(users.id, orders.merchantId))
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, orders.merchantId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(orders.updatedAt), desc(orders.number))
    .limit(300);
  return rows.map((r) => ({
    ...r,
    lineCount: Number(r.lineCount),
    estimatedTotal: toPounds(r.estimatedTotal),
    finalTotal: r.finalTotal == null ? null : toPounds(r.finalTotal),
  }));
}

export async function adminOrder(id: string) {
  const db = await getDb();
  const [o] = await db.select({ merchantId: orders.merchantId }).from(orders).where(eq(orders.id, id));
  if (!o) throw errors.notFound("الأوردر");
  const detail = await merchantOrder(o.merchantId, id);
  const s = await storeOrder(id);
  return { ...detail, merchantId: o.merchantId, merchantName: s.merchantName, shopName: s.shopName, preparedByName: s.preparedByName };
}

export const correctInput = z.object({
  lines: z.array(z.object({ lineId: uuid, qtyPrepared: z.number().int("الكمية لازم تكون رقم صحيح.").min(0, "الكمية مينفعش تبقى بالسالب.") })).min(1),
  extraDiscount: money,
  reason: z.string().trim().min(3, "اكتب سبب التعديل. التاجر هيشوفه.").max(300),
});

// Admin fixes a prepared order (returned items, wrong count, manual discount).
// The merchant's balance follows by itself because it is always summed from final totals.
export async function correctOrder(adminId: string, id: string, input: z.infer<typeof correctInput>) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const [o] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!o) throw errors.notFound("الأوردر");
    if (o.status !== "prepared") throw errors.conflict("التعديل ده للأوردر اللي اتجهز بس.");
    const ls = await tx.select().from(orderLines).where(eq(orderLines.orderId, id));
    const given = new Map(input.lines.map((l) => [l.lineId, l.qtyPrepared]));
    if (ls.some((l) => !given.has(l.id)) || given.size !== ls.length) throw errors.badRequest("لازم تبعت كمية كل صنف في الأوردر.");
    let items = 0;
    for (const l of ls) {
      const q = given.get(l.id)!;
      if (q > l.qtyOrdered) throw errors.badRequest(`«${l.productName}»: الكمية أكتر من اللي التاجر طلبه.`);
      items += lineNet(l) * q;
    }
    const extra = toPiasters(input.extraDiscount);
    if (extra > items) throw errors.badRequest("الخصم أكبر من قيمة الأوردر.", { extraDiscount: `أقصى خصم ${egp(items)}.` });
    const changed = ls.filter((l) => given.get(l.id) !== (l.qtyPrepared ?? 0));
    if (!changed.length && extra === o.extraDiscount) throw errors.badRequest("ما غيّرتش حاجة في الأوردر.");
    for (const l of changed) await tx.update(orderLines).set({ qtyPrepared: given.get(l.id)! }).where(eq(orderLines.id, l.id));
    const total = items - extra;
    await tx.update(orders).set({ finalTotal: total, extraDiscount: extra, correctionReason: input.reason, correctedAt: new Date() }).where(eq(orders.id, id));
    await notify(tx, [o.merchantId], `أوردر #${o.number} اتعدّل`, `الإدارة عدّلت الحساب من ${egp(o.finalTotal ?? 0)} لـ ${egp(total)}. السبب: ${input.reason}`, `/merchant/orders/${id}`);
    await audit(tx, adminId, "correct", "order", id, {
      number: o.number,
      reason: input.reason,
      total: { from: toPounds(o.finalTotal ?? 0), to: toPounds(total) },
      extraDiscount: { from: toPounds(o.extraDiscount), to: toPounds(extra) },
      lines: changed.map((l) => ({ product: l.productName, from: l.qtyPrepared, to: given.get(l.id) })),
    });
    return { ok: true, finalTotal: toPounds(total) };
  });
}

export const adminCancelInput = z.object({ reason: optionalText });

export async function adminCancelOrder(adminId: string, id: string, reason: string | null | undefined) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${orders} where ${orders.id} = ${id} for update`);
    const [o] = await tx.select().from(orders).where(eq(orders.id, id));
    if (!o) throw errors.notFound("الأوردر");
    if (o.status === "cancelled") return { ok: true };
    if (o.status === "prepared") throw errors.conflict("الأوردر اتجهز خلاص، فمينفعش يتلغي.");
    await tx
      .update(orders)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: adminId, cancelReason: reason || "الإدارة لغته" })
      .where(eq(orders.id, id));
    await notify(tx, [o.merchantId], `أوردر #${o.number} اتلغى`, `الإدارة لغت الأوردر.${reason ? ` السبب: ${reason}` : ""}`, `/merchant/orders/${id}`);
    const sk = o.status === "preparing" && o.preparedBy ? [o.preparedBy] : await activeStorekeeperIds(tx);
    await notify(tx, sk, `أوردر #${o.number} اتلغى`, "الإدارة لغت الأوردر. متجهزوش.", `/store/orders/${id}`);
    await audit(tx, adminId, "cancel", "order", id, { number: o.number, reason });
    return { ok: true };
  });
}
