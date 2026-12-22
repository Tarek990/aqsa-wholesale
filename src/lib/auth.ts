import "server-only";
import { cookies, headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { errors } from "./http";

export type Role = "admin" | "merchant" | "storekeeper";
export type SessionUser = { id: string; role: Role; name: string; phone: string };

// Each app (dashboard, merchant, storekeeper) has its own login cookie, so the three
// can be open in the same browser at once without logging each other out.
// Every cookie is checked the same way; a cookie only ever works for its own app's role.
export type App = "admin" | "merchant" | "store";
const APPS: App[] = ["admin", "merchant", "store"];
const APP_OF: Record<Role, App> = { admin: "admin", merchant: "merchant", storekeeper: "store" };
const ROLE_OF: Record<App, Role> = { admin: "admin", merchant: "merchant", store: "storekeeper" };
export const sessionCookie = (app: App) => `aqsa_${app}`;
const LEGACY_COOKIE = "aqsa_session";
const SESSION_DAYS = 7;

const isApp = (x: unknown): x is App => typeof x === "string" && (APPS as string[]).includes(x);
export const appOfPath = (path: string): App | null => APPS.find((a) => path === `/${a}` || path.startsWith(`/${a}/`)) ?? null;

// Which app a request comes from: the x-aqsa-app header our pages send,
// else the page in the Referer (images loaded by <img>). Null for tools like Postman.
async function requestApp(): Promise<App | null> {
  const h = await headers();
  const x = h.get("x-aqsa-app");
  if (isApp(x)) return x;
  const ref = h.get("referer");
  if (ref) {
    try {
      return appOfPath(new URL(ref).pathname);
    } catch {
      return null;
    }
  }
  return null;
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET (32+ chars) is required in production.");
  return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
}

export async function createSession(user: { id: string; role: Role; sessionVersion: number }) {
  const token = await new SignJWT({ role: user.role, v: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());
  (await cookies()).set(sessionCookie(APP_OF[user.role]), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

// Logs out of the app the request comes from only (all apps when unknown).
export async function clearSession() {
  const jar = await cookies();
  const app = await requestApp();
  for (const a of app ? [app] : APPS) jar.delete(sessionCookie(a));
  jar.delete(LEGACY_COOKIE);
}

// Reads one app's cookie and checks it against the database on every request,
// so a suspended account or a changed password logs out immediately.
async function readSession(app: App): Promise<SessionUser | null> {
  const token = (await cookies()).get(sessionCookie(app))?.value;
  if (!token) return null;
  let sub: string | undefined;
  let v: unknown;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    sub = payload.sub;
    v = payload.v;
  } catch {
    return null;
  }
  if (!sub) return null;
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, sub));
  if (!u || !u.active || u.sessionVersion !== v || u.role !== ROLE_OF[app]) return null;
  return { id: u.id, role: u.role, name: u.name, phone: u.phone };
}

// The logged-in account for this request. A page of one app only ever gets that app's login;
// without an app (Postman, /api/auth/home) the apps of the allowed roles are tried in order.
export async function currentUser(roles: Role[] = []): Promise<SessionUser | null> {
  const app = await requestApp();
  const order = app ? [app] : roles.length ? roles.map((r) => APP_OF[r]) : APPS;
  for (const a of order) {
    const u = await readSession(a);
    if (u) return u;
  }
  return null;
}

// Use at the top of every protected endpoint.
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const u = await currentUser(roles);
  if (!u) {
    // Logged in, but to another app only: that is "not allowed", not "log in first".
    for (const a of APPS) if (await readSession(a)) throw errors.forbidden();
    throw errors.unauthorized();
  }
  if (roles.length && !roles.includes(u.role)) throw errors.forbidden();
  return u;
}

/* ───── Passwords ───── */

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
// Used when the phone is unknown, so a wrong phone takes as long as a wrong password.
let dummyHash: string | undefined;
export async function verifyPassword(pw: string, hash: string | null) {
  dummyHash ??= await bcrypt.hash("not-a-real-password", 10);
  const ok = await bcrypt.compare(pw, hash ?? dummyHash);
  return hash ? ok : false;
}

/* ───── Login throttling (in the database, shared by all server instances) ───── */

const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;

export async function checkThrottle(key: string) {
  const db = await getDb();
  const [a] = await db.select().from(loginAttempts).where(eq(loginAttempts.key, key));
  if (a && a.expiresAt.getTime() > Date.now() && a.fails >= MAX_FAILS) throw errors.tooMany();
}
export async function recordFail(key: string) {
  const db = await getDb();
  const now = new Date();
  await db.delete(loginAttempts).where(lt(loginAttempts.expiresAt, now));
  // One statement, so wrong passwords sent at the same moment are all counted.
  await db
    .insert(loginAttempts)
    .values({ key, fails: 1, expiresAt: new Date(now.getTime() + WINDOW_MS) })
    .onConflictDoUpdate({ target: loginAttempts.key, set: { fails: sql`${loginAttempts.fails} + 1` } });
}
export async function clearFails(key: string) {
  const db = await getDb();
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}
