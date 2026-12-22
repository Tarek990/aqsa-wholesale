import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { categories, merchantProfiles, orderLines, orders, payments, products, users } from "@/db/schema";
import { toPounds } from "@/lib/money";

const TZ = "Africa/Cairo";

export const reportInput = z.object({
  // Days back, today included. 0 = since the beginning.
  days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365), z.literal(0)])).default(30),
  // A merchant is "quiet" after this many days.
  quiet: z.coerce.number().pipe(z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60)])).default(14),
});

// Sales count when an order is prepared, by the quantities that were really prepared.
export async function reports({ days, quiet }: z.infer<typeof reportInput>) {
  const db = await getDb();
  const rows = async <T>(q: ReturnType<typeof sql>) => ((await db.execute(q)) as unknown as { rows: T[] }).rows;
  // Midnight in Cairo at the start of the period.
  const since = sql`(((now() at time zone ${TZ}::text)::date - ${days - 1}::int)::timestamp at time zone ${TZ}::text)`;
  const soldIn = days ? sql`and ${orders.preparedAt} >= ${since}` : sql``;
  const paidAt = sql`coalesce(${payments.reviewedAt}, ${payments.createdAt})`;
  const paidIn = days ? sql`and ${paidAt} >= ${since}` : sql``;
  const lineTotal = sql`round(${orderLines.unitPrice} * (10000 - ${orderLines.discountBp}) / 10000.0) * coalesce(${orderLines.qtyPrepared}, 0)`;

  const [totals, best, top, notOrdering, notPaying] = await Promise.all([
    rows<{ sales: string; orders: number; collected: string }>(sql`
      select
        (select coalesce(sum(${orders.finalTotal}), 0) from ${orders} where ${orders.status} = 'prepared' ${soldIn}) as sales,
        (select count(*) from ${orders} where ${orders.status} = 'prepared' ${soldIn})::int as orders,
        (select coalesce(sum(${payments.amount}), 0) from ${payments} where ${payments.status} = 'approved' ${paidIn}) as collected`),
    rows<{ id: string; name: string; category: string | null; packs: string; orders: number; total: string }>(sql`
      select ${products.id} as id, ${products.name} as name, ${categories.name} as category,
        sum(case ${orderLines.unit}
          when 'carton' then ${orderLines.qtyPrepared} * ${products.packsPerCarton}
          when 'piece' then ${orderLines.qtyPrepared}::numeric / ${products.piecesPerPack}
          else ${orderLines.qtyPrepared} end) as packs,
        count(distinct ${orders.id})::int as orders,
        sum(${lineTotal}) as total
      from ${orderLines}
        join ${orders} on ${orders.id} = ${orderLines.orderId}
        join ${products} on ${products.id} = ${orderLines.productId}
        left join ${categories} on ${categories.id} = ${products.categoryId}
      where ${orders.status} = 'prepared' and ${orderLines.qtyPrepared} > 0 ${soldIn}
      group by ${products.id}, ${categories.name}
      order by total desc, packs desc limit 10`),
    rows<{ id: string; name: string; shop: string | null; orders: number; total: string; paid: string }>(sql`
      select ${users.id} as id, ${users.name} as name, ${merchantProfiles.shopName} as shop, count(*)::int as orders, sum(${orders.finalTotal}) as total,
        (select coalesce(sum(${payments.amount}), 0) from ${payments} where ${payments.merchantId} = ${users.id} and ${payments.status} = 'approved' ${paidIn}) as paid
      from ${orders} join ${users} on ${users.id} = ${orders.merchantId}
        left join ${merchantProfiles} on ${merchantProfiles.userId} = ${users.id}
      where ${orders.status} = 'prepared' ${soldIn}
      group by ${users.id}, ${merchantProfiles.shopName}
      order by total desc limit 10`),
    // Active merchants whose last order (or account, if they never ordered) is older than `quiet` days.
    rows<{ id: string; name: string; shop: string | null; phone: string; last: string | Date | null; since: string | Date }>(sql`
      select * from (
        select ${users.id} as id, ${users.name} as name, ${merchantProfiles.shopName} as shop, ${users.phone} as phone, o.last,
          coalesce(o.last, ${users.createdAt}) as since
        from ${users}
          left join ${merchantProfiles} on ${merchantProfiles.userId} = ${users.id}
          left join (select ${orders.merchantId} as mid, max(${orders.createdAt}) as last from ${orders} where ${orders.status} <> 'cancelled' group by ${orders.merchantId}) o on o.mid = ${users.id}
        where ${users.role} = 'merchant' and ${users.active}) m
      where since < now() - ${quiet}::int * interval '1 day'
      order by since limit 50`),
    // Merchants who owe money that has been waiting longer than `quiet` days: neither a payment nor
    // the oldest order that isn't fully paid (payments cover the oldest orders first) is newer than that.
    rows<{ id: string; name: string; shop: string | null; phone: string; balance: string; last: string | Date | null; since: string | Date }>(sql`
      with paid as (
        select ${payments.merchantId} as mid, sum(${payments.amount}) as amount, max(${paidAt}) as last
        from ${payments} where ${payments.status} = 'approved' group by ${payments.merchantId}
      ), running as (
        select ${orders.merchantId} as mid, ${orders.preparedAt} as at,
          sum(${orders.finalTotal}) over (partition by ${orders.merchantId} order by ${orders.preparedAt}, ${orders.number}) as cum
        from ${orders} where ${orders.status} = 'prepared'
      ), owed as (
        select r.mid, max(r.cum) - coalesce(max(p.amount), 0) as balance, min(r.at) filter (where r.cum > coalesce(p.amount, 0)) as oldest, max(p.last) as last
        from running r left join paid p on p.mid = r.mid group by r.mid
      )
      select ${users.id} as id, ${users.name} as name, ${merchantProfiles.shopName} as shop, ${users.phone} as phone, o.balance, o.last, greatest(o.oldest, o.last) as since
      from owed o join ${users} on ${users.id} = o.mid
        left join ${merchantProfiles} on ${merchantProfiles.userId} = ${users.id}
      where o.balance > 0 and greatest(o.oldest, o.last) < now() - ${quiet}::int * interval '1 day'
      order by since limit 50`),
  ]);

  const pounds = (v: string | number | null) => toPounds(Number(v ?? 0));
  const iso = (d: string | Date | null) => (d ? new Date(d).toISOString() : null);
  const daysAgo = (d: string | Date) => Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);
  const t = totals[0];
  return {
    days,
    quiet,
    totals: { sales: pounds(t.sales), orders: t.orders, collected: pounds(t.collected), average: t.orders ? toPounds(Number(t.sales) / t.orders) : 0 },
    products: best.map((p) => ({ id: p.id, name: p.name, categoryName: p.category, packs: Math.round(Number(p.packs) * 100) / 100, orders: p.orders, total: pounds(p.total) })),
    merchants: top.map((m) => ({ id: m.id, name: m.name, shopName: m.shop, orders: m.orders, total: pounds(m.total), paid: pounds(m.paid) })),
    notOrdering: notOrdering.map((m) => ({ id: m.id, name: m.name, shopName: m.shop, phone: m.phone, lastOrderAt: iso(m.last), days: daysAgo(m.since) })),
    notPaying: notPaying.map((m) => ({ id: m.id, name: m.name, shopName: m.shop, phone: m.phone, balance: pounds(m.balance), lastPaymentAt: iso(m.last), days: daysAgo(m.since) })),
  };
}
