import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { errors } from "./http";

export type Role = "admin" | "merchant" | "storekeeper";
export type SessionUser = { id: string; role: Role; name: string; phone: string };

export const SESSION_COOKIE = "aqsa_session";
const SESSION_DAYS = 7;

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
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// Reads the session cookie and checks it against the database on every request,
// so a suspended account or a changed password logs out immediately.
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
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
  if (!u || !u.active || u.sessionVersion !== v) return null;
  return { id: u.id, role: u.role, name: u.name, phone: u.phone };
}

// Use at the top of every protected endpoint.
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw errors.unauthorized();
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

/* ───── Login throttling (per server instance) ───── */

const attempts = new Map<string, { count: number; until: number }>();
const MAX_FAILS = 5;
const WINDOW_MS = 10 * 60 * 1000;

export function checkThrottle(key: string) {
  const a = attempts.get(key);
  if (a && a.until > Date.now() && a.count >= MAX_FAILS) throw errors.tooMany();
}
export function recordFail(key: string) {
  const a = attempts.get(key);
  if (!a || a.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + WINDOW_MS });
  else a.count++;
}
export function clearFails(key: string) {
  attempts.delete(key);
}
