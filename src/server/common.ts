import "server-only";
import { and, eq, inArray, isNotNull, lt, or } from "drizzle-orm";
import type { DB } from "@/db";
import { auditLog, notifications, users } from "@/db/schema";
import { deliverOutside } from "./outside";

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type Exec = DB | Tx;

export async function audit(
  db: Exec,
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  details?: unknown,
) {
  await db.insert(auditLog).values({ actorId, action, entity, entityId, details: details ?? null });
}

const DAY = 24 * 60 * 60 * 1000;
const KEEP_READ_DAYS = 30;
const KEEP_UNREAD_DAYS = 90;

// Adds a notification, and clears these users' old ones so the list doesn't grow forever.
export async function notify(db: Exec, userIds: string[], title: string, body: string, link?: string) {
  if (!userIds.length) return;
  const added = await db
    .insert(notifications)
    .values(userIds.map((userId) => ({ userId, title, body, link: link ?? null })))
    .returning({ id: notifications.id });
  deliverOutside(added.map((n) => n.id));
  const ago = (days: number) => new Date(Date.now() - days * DAY);
  await db
    .delete(notifications)
    .where(
      and(
        inArray(notifications.userId, userIds),
        or(lt(notifications.createdAt, ago(KEEP_UNREAD_DAYS)), and(isNotNull(notifications.readAt), lt(notifications.createdAt, ago(KEEP_READ_DAYS)))),
      ),
    );
}

export async function activeStorekeeperIds(db: Exec) {
  const rows = await db.select({ id: users.id, active: users.active }).from(users).where(eq(users.role, "storekeeper"));
  return rows.filter((r) => r.active).map((r) => r.id);
}

export async function adminIds(db: Exec) {
  const rows = await db.select({ id: users.id }).from(users).where(inArray(users.role, ["admin"]));
  return rows.map((r) => r.id);
}
