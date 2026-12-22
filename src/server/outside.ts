import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import { notifications, users } from "@/db/schema";
import { pushToUser } from "./push";

// Sends in-app notifications outside the system too, for people who don't have it open.
// Every notification passes through notify() in common.ts, which calls deliverOutside().
// "push" (phone notifications) is always on. To add WhatsApp, SMS...: write one function here,
// then set NOTIFY_CHANNEL to its name.
export type OutsideMessage = { id: string; userId: string; name: string; phone: string; role: "admin" | "merchant" | "storekeeper"; title: string; body: string; link: string | null };
type Channel = (m: OutsideMessage) => Promise<unknown>;

const push: Channel = (m) => pushToUser(m.userId, m);
const extraChannels: Record<string, Channel> = {
  // For trying it out: writes what would be sent to the server log.
  log: async (m) => console.log(`[outside] to ${m.role} …${m.phone.slice(-3)}: ${m.title} | ${m.body}`),
};

export function deliverOutside(ids: string[]) {
  if (!ids.length) return;
  const extra = extraChannels[process.env.NOTIFY_CHANNEL ?? ""];
  const channels = extra ? [push, extra] : [push];
  // After the response, so sending never slows down or breaks the action itself.
  after(async () => {
    const db = await getDb();
    // Read back from the database: if the action was rolled back, there is nothing to send.
    const rows = await db
      .select({ id: notifications.id, userId: users.id, name: users.name, phone: users.phone, role: users.role, title: notifications.title, body: notifications.body, link: notifications.link })
      .from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .where(and(inArray(notifications.id, ids), eq(users.active, true)));
    const results = await Promise.allSettled(rows.flatMap((m) => channels.map((send) => send(m))));
    for (const r of results) if (r.status === "rejected") console.error("[outside] not sent:", r.reason);
  });
}
