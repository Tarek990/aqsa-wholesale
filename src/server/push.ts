import "server-only";
import { createECDH, hkdfSync } from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { sendNotification, WebPushError } from "web-push";
import { z } from "zod";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { errors } from "@/lib/http";

// Web Push: notifications on the phone or computer while the site is closed. Free, no outside account.
// On iPhone it only works after adding the site to the home screen.

const MAX_DEVICES = 10; // per account; the oldest is dropped
const SUBJECT = "https://aqsa-wholesale-tarek990s-projects.vercel.app";

// The signing key is derived from SESSION_SECRET, so there is no extra secret to set up.
// If that secret changes, devices notice the new public key and subscribe again (see lib/push-client.ts).
let keys: { publicKey: string; privateKey: string } | undefined;
export function vapidKeys() {
  if (keys) return keys;
  const secret = process.env.SESSION_SECRET || "dev-only-secret-change-me-dev-only-secret";
  const ecdh = createECDH("prime256v1");
  let priv: Buffer;
  for (let i = 0; ; i++) {
    try {
      priv = Buffer.from(hkdfSync("sha256", secret, "aqsa-web-push", `vapid-${i}`, 32));
      ecdh.setPrivateKey(priv);
      break;
    } catch {
      if (i > 5) throw new Error("Could not derive the push key.");
    }
  }
  return (keys = { publicKey: ecdh.getPublicKey("base64url"), privateKey: priv.toString("base64url") });
}

// The browser gives us the address to send to. Only real push services are accepted,
// so nobody can make our server call an address of his choice.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^[a-z0-9.-]+\.push\.services\.mozilla\.com$/, /^[a-z0-9.-]+\.push\.apple\.com$/, /^[a-z0-9.-]+\.notify\.windows\.com$/];
function isPushAddress(s: string) {
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}
const endpoint = z.string().max(2000).refine(isPushAddress, "المتصفح ده مش مدعوم للإشعارات.");
const b64 = (bytes: number) => z.string().max(200).refine((s) => /^[A-Za-z0-9_-]+=*$/.test(s) && Buffer.from(s, "base64url").length === bytes, "بيانات الإشعارات غلط.");
export const subscribeInput = z.object({ endpoint, keys: z.object({ p256dh: b64(65), auth: b64(16) }) });
export const unsubscribeInput = z.object({ endpoint: z.string().max(2000) });

export async function subscribe(userId: string, input: z.infer<typeof subscribeInput>) {
  const db = await getDb();
  const row = { p256dh: input.keys.p256dh, auth: input.keys.auth };
  await db
    .insert(pushSubscriptions)
    .values({ userId, endpoint: input.endpoint, ...row })
    .onConflictDoUpdate({ target: [pushSubscriptions.userId, pushSubscriptions.endpoint], set: row });
  const all = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).orderBy(desc(pushSubscriptions.createdAt));
  const extra = all.slice(MAX_DEVICES).map((r) => r.id);
  if (extra.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, extra));
  return { ok: true };
}

export async function unsubscribe(userId: string, address: string) {
  const db = await getDb();
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, address)));
  return { ok: true };
}

export type PushMessage = { id?: string; title: string; body: string; link: string | null };

// Sends to all of one account's devices. Returns how many accepted it.
export async function pushToUser(userId: string, m: PushMessage) {
  const db = await getDb();
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const payload = JSON.stringify({ id: m.id, title: m.title, body: m.body.slice(0, 400), link: m.link });
  const sent = await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          vapidDetails: { subject: SUBJECT, ...vapidKeys() },
          TTL: 24 * 60 * 60, // phone off: keep trying for a day
          urgency: "high",
          timeout: 10_000,
        });
        return true;
      } catch (e) {
        const status = e instanceof WebPushError ? e.statusCode : 0;
        // The device removed the site or turned notifications off.
        if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        else console.error("[push] not sent:", status || (e as Error).message);
        return false;
      }
    }),
  );
  return sent.filter(Boolean).length;
}

export async function sendTest(userId: string) {
  const n = await pushToUser(userId, { title: "الإشعارات شغالة", body: "ده إشعار تجربة. كل جديد هيوصلك كده حتى والموقع مقفول.", link: null });
  if (!n) throw errors.conflict("الإشعار ما اتبعتش. اقفل الإشعارات وشغّلها تاني من نفس الجهاز.");
  return { sent: n };
}
