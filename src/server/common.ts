import "server-only";
import { eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { auditLog, notifications, users } from "@/db/schema";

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

export async function notify(db: Exec, userIds: string[], title: string, body: string, link?: string) {
  if (!userIds.length) return;
  await db.insert(notifications).values(userIds.map((userId) => ({ userId, title, body, link: link ?? null })));
}

export async function activeStorekeeperIds(db: Exec) {
  const rows = await db.select({ id: users.id, active: users.active }).from(users).where(eq(users.role, "storekeeper"));
  return rows.filter((r) => r.active).map((r) => r.id);
}

export async function adminIds(db: Exec) {
  const rows = await db.select({ id: users.id }).from(users).where(inArray(users.role, ["admin"]));
  return rows.map((r) => r.id);
}
