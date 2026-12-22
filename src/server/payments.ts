import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { merchantProfiles, orders, payments, users } from "@/db/schema";
import { errors } from "@/lib/http";
import { toPct, toPiasters, toPounds } from "@/lib/money";
import { money, optionalText, uuid } from "@/lib/validation";
import { adminIds, audit, notify } from "./common";
import { creditUse, merchantBalance } from "./orders";
import { getSettings } from "./settings";
import { claimUpload } from "./uploads";

const METHOD_AR = { instapay: "إنستاباي", wallet: "محفظة", cash: "كاش", other: "أخرى" } as const;
const egp = (p: number) => `${toPounds(p).toLocaleString("en-US")} ج.م`;

/* ───────────── Merchant ───────────── */

export async function merchantHome(merchantId: string) {
  const db = await getDb();
  const [u] = await db
    .select({ name: users.name, phone: users.phone, shopName: merchantProfiles.shopName, address: merchantProfiles.address, discountBp: merchantProfiles.discountBp, creditLimit: merchantProfiles.creditLimit })
    .from(users)
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, users.id))
    .where(eq(users.id, merchantId));
  const b = await merchantBalance(db, merchantId);
  const s = await getSettings();
  const limit = u?.creditLimit ?? null;
  const use = await creditUse(db, merchantId, limit);
  return {
    name: u?.name,
    phone: u?.phone,
    shopName: u?.shopName,
    address: u?.address ?? null,
    discountPct: toPct(u?.discountBp ?? 0),
    balance: toPounds(b.balance),
    pending: toPounds(b.pending),
    creditLimit: limit == null ? null : toPounds(limit),
    // Orders not prepared yet count toward the limit too.
    openOrders: toPounds(use.open),
    available: use.available == null ? null : toPounds(use.available),
    canOrder: use.available == null || use.available > 0,
    payTo: { instapay: String(s.instapayNumber ?? ""), wallet: String(s.walletNumber ?? ""), supportPhone: String(s.supportPhone ?? "") },
  };
}

export async function merchantStatement(merchantId: string) {
  const db = await getDb();
  const b = await merchantBalance(db, merchantId);
  const ords = await db
    .select({ id: orders.id, number: orders.number, at: orders.preparedAt, correctedAt: orders.correctedAt, total: orders.finalTotal })
    .from(orders)
    .where(and(eq(orders.merchantId, merchantId), eq(orders.status, "prepared")));
  const pays = await db.select().from(payments).where(eq(payments.merchantId, merchantId));
  const moves = [
    ...ords.map((o) => ({ type: "order" as const, id: o.id, label: `أوردر #${o.number}`, at: o.at, last: o.correctedAt ?? o.at, amount: toPounds(o.total ?? 0), status: "prepared" })),
    ...pays.map((p) => ({ type: "payment" as const, id: p.id, label: `دفعة ${METHOD_AR[p.method]}`, at: p.createdAt, last: p.reviewedAt ?? p.createdAt, amount: toPounds(p.amount), status: p.status, rejectReason: p.rejectReason })),
  ].sort((a, b) => (b.last?.getTime() ?? 0) - (a.last?.getTime() ?? 0)); // latest action first
  return { due: toPounds(b.due), paid: toPounds(b.paid), pending: toPounds(b.pending), balance: toPounds(b.balance), moves };
}

export const paymentInput = z.object({
  amount: money.refine((n) => n > 0, "المبلغ لازم يكون أكبر من صفر."),
  method: z.enum(["instapay", "wallet", "cash", "other"]),
  reference: optionalText,
  receiptImageId: uuid,
});

export async function submitPayment(merchantId: string, merchantName: string, input: z.infer<typeof paymentInput>) {
  const db = await getDb();
  const url = await claimUpload(merchantId, input.receiptImageId, "receipt");
  return db.transaction(async (tx) => {
    const [p] = await tx
      .insert(payments)
      .values({ merchantId, amount: toPiasters(input.amount), method: input.method, reference: input.reference ?? null, receiptImageUrl: url })
      .returning({ id: payments.id });
    await notify(tx, await adminIds(tx), "وصل دفع جديد", `${merchantName} رفع وصل بـ ${egp(toPiasters(input.amount))} (${METHOD_AR[input.method]}). محتاج موافقتك.`, "/admin/payments");
    return { id: p.id, status: "pending" };
  });
}

/* ───────────── Admin ───────────── */

export async function adminPayments(status?: "pending" | "approved" | "rejected") {
  const db = await getDb();
  const rows = await db
    .select({
      id: payments.id,
      amount: payments.amount,
      method: payments.method,
      reference: payments.reference,
      receiptImageUrl: payments.receiptImageUrl,
      status: payments.status,
      rejectReason: payments.rejectReason,
      createdAt: payments.createdAt,
      reviewedAt: payments.reviewedAt,
      recordedByAdmin: sql<boolean>`${payments.recordedBy} is not null`,
      merchantId: payments.merchantId,
      merchantName: users.name,
      shopName: merchantProfiles.shopName,
    })
    .from(payments)
    .innerJoin(users, eq(users.id, payments.merchantId))
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, payments.merchantId))
    .where(status ? eq(payments.status, status) : undefined)
    .orderBy(desc(payments.updatedAt), desc(payments.createdAt))
    .limit(300);
  return rows.map((r) => ({ ...r, amount: toPounds(r.amount) }));
}

async function review(adminId: string, id: string, approve: boolean, reason?: string | null) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select 1 from ${payments} where ${payments.id} = ${id} for update`);
    const [p] = await tx.select().from(payments).where(eq(payments.id, id));
    if (!p) throw errors.notFound("الدفعة");
    if (p.status !== "pending") throw errors.conflict("الدفعة دي اتراجعت قبل كده.");
    await tx
      .update(payments)
      .set({ status: approve ? "approved" : "rejected", reviewedBy: adminId, reviewedAt: new Date(), rejectReason: approve ? null : (reason ?? null) })
      .where(eq(payments.id, id));
    if (approve) {
      const b = await merchantBalance(tx, p.merchantId);
      await notify(tx, [p.merchantId], "الأدمن وافق على دفعتك", `دفعة ${egp(p.amount)} اتأكدت. الباقي عليك دلوقتي ${egp(Math.max(0, b.balance))}.`, "/merchant/wallet");
    } else {
      await notify(tx, [p.merchantId], "دفعتك اترفضت", `دفعة ${egp(p.amount)} اترفضت.${reason ? ` السبب: ${reason}` : ""} لو في مشكلة كلّم الشركة.`, "/merchant/wallet");
    }
    await audit(tx, adminId, approve ? "approve" : "reject", "payment", id, { amount: toPounds(p.amount), reason });
    return { ok: true };
  });
}

export const approvePayment = (adminId: string, id: string) => review(adminId, id, true);
export const rejectInput = z.object({ reason: optionalText });
export const rejectPayment = (adminId: string, id: string, reason?: string | null) => review(adminId, id, false, reason);

// Admin records a payment he received directly (e.g. cash in hand). Approved at once.
export const recordInput = z.object({
  merchantId: uuid,
  amount: money.refine((n) => n > 0, "المبلغ لازم يكون أكبر من صفر."),
  method: z.enum(["instapay", "wallet", "cash", "other"]),
  reference: optionalText,
});

export async function recordPayment(adminId: string, input: z.infer<typeof recordInput>) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [m] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, input.merchantId), eq(users.role, "merchant")));
    if (!m) throw errors.notFound("التاجر");
    const amount = toPiasters(input.amount);
    const [p] = await tx
      .insert(payments)
      .values({
        merchantId: input.merchantId,
        amount,
        method: input.method,
        reference: input.reference ?? null,
        status: "approved",
        recordedBy: adminId,
        reviewedBy: adminId,
        reviewedAt: new Date(),
      })
      .returning({ id: payments.id });
    const b = await merchantBalance(tx, input.merchantId);
    await notify(tx, [input.merchantId], "اتسجّلت دفعة ليك", `الإدارة سجّلت دفعة ${egp(amount)} (${METHOD_AR[input.method]}). الباقي عليك ${egp(Math.max(0, b.balance))}.`, "/merchant/wallet");
    await audit(tx, adminId, "record", "payment", p.id, input);
    return { id: p.id };
  });
}
