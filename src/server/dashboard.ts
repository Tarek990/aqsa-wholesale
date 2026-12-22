import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { merchantProfiles, orderLines, orders, payments, users } from "@/db/schema";

const TZ = "Africa/Cairo";

// Charts and short lists for the dashboard home. All sums are done here, not in the browser.
export async function dashboard() {
  const db = await getDb();
  const rows = async <T>(q: ReturnType<typeof sql>) => ((await db.execute(q)) as unknown as { rows: T[] }).rows;

  const [week, debtors, latest] = await Promise.all([
    // The last 7 days in Cairo time, oldest first, including days with nothing.
    rows<{ day: string; prepared: string; collected: string }>(sql`
      select to_char(d, 'YYYY-MM-DD') as day,
        (select coalesce(sum(${orders.finalTotal}), 0) from ${orders}
          where ${orders.status} = 'prepared' and (${orders.preparedAt} at time zone ${TZ}::text)::date = d::date) as prepared,
        (select coalesce(sum(${payments.amount}), 0) from ${payments}
          where ${payments.status} = 'approved' and (coalesce(${payments.reviewedAt}, ${payments.createdAt}) at time zone ${TZ}::text)::date = d::date) as collected
      from generate_series((now() at time zone ${TZ}::text)::date - 6, (now() at time zone ${TZ}::text)::date, interval '1 day') d
      order by d`),
    rows<{ id: string; name: string; shop: string | null; balance: string; credit_limit: string | null }>(sql`
      select * from (
        select ${users.id} as id, ${users.name} as name, ${merchantProfiles.shopName} as shop, ${merchantProfiles.creditLimit} as credit_limit,
          coalesce((select sum(${orders.finalTotal}) from ${orders} where ${orders.merchantId} = ${users.id} and ${orders.status} = 'prepared'), 0)
          - coalesce((select sum(${payments.amount}) from ${payments} where ${payments.merchantId} = ${users.id} and ${payments.status} = 'approved'), 0) as balance
        from ${users} left join ${merchantProfiles} on ${merchantProfiles.userId} = ${users.id}
        where ${users.role} = 'merchant') m
      where balance > 0 order by balance desc limit 5`),
    rows<{ id: string; number: number; status: string; name: string; at: string | Date; total: string; lines: number }>(sql`
      select ${orders.id} as id, ${orders.number} as number, ${orders.status} as status, ${users.name} as name, ${orders.updatedAt} as at,
        coalesce(${orders.finalTotal}, ${orders.estimatedTotal}) as total,
        (select count(*) from ${orderLines} where ${orderLines.orderId} = ${orders.id})::int as lines
      from ${orders} join ${users} on ${users.id} = ${orders.merchantId}
      order by ${orders.updatedAt} desc, ${orders.number} desc limit 6`),
  ]);

  const pounds = (v: string | null) => Number(v ?? 0) / 100;
  const days = week.map((d) => ({ day: d.day, prepared: pounds(d.prepared), collected: pounds(d.collected) }));
  const sum = (k: "prepared" | "collected") => week.reduce((a, d) => a + Number(d[k]), 0) / 100;
  return {
    week: { days, prepared: sum("prepared"), collected: sum("collected") },
    debtors: debtors.map((m) => ({
      id: m.id,
      name: m.name,
      shopName: m.shop,
      balance: pounds(m.balance),
      creditLimit: m.credit_limit == null ? null : pounds(m.credit_limit),
    })),
    latest: latest.map((o) => ({ id: o.id, number: o.number, status: o.status, merchantName: o.name, updatedAt: new Date(o.at).toISOString(), total: pounds(o.total), lineCount: o.lines })),
  };
}
