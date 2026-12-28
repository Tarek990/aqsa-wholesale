import "server-only";
import { connection, NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

// Every API error has the same shape: { error: { code, message, fields? } }
// message is Arabic and safe to show to the user as-is.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const errors = {
  unauthorized: () => new ApiError(401, "unauthorized", "لازم تسجّل دخول الأول."),
  forbidden: () => new ApiError(403, "forbidden", "مش مسموحلك تعمل ده."),
  notFound: (what = "العنصر") => new ApiError(404, "not_found", `${what} مش موجود.`),
  conflict: (message: string, fields?: Record<string, string>) => new ApiError(409, "conflict", message, fields),
  badRequest: (message: string, fields?: Record<string, string>) => new ApiError(400, "bad_request", message, fields),
  tooMany: () => new ApiError(429, "too_many_requests", "محاولات كتير غلط. استنى 10 دقايق وجرّب تاني."),
};

export function json<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status, headers: { "Cache-Control": "no-store" } });
}

function toResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) } },
      { status: err.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
    return NextResponse.json(
      { error: { code: "validation", message: "في بيانات ناقصة أو غلط.", fields } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  // Postgres unique violation (drizzle wraps the driver error in `cause`)
  const pgCode = (e: unknown): string | undefined =>
    typeof e === "object" && e ? ((e as { code?: string }).code ?? pgCode((e as { cause?: unknown }).cause)) : undefined;
  if (pgCode(err) === "23505") {
    return toResponse(errors.conflict("البيانات دي متسجّلة قبل كده."));
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json(
    { error: { code: "server_error", message: "حصلت مشكلة في السيرفر. جرّب تاني." } },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

type Ctx<P> = { params: Promise<P> };

// Wraps a route handler: catches errors, blocks cross-site writes.
export function handler<P = Record<string, string>>(
  fn: (req: Request, ctx: Ctx<P>) => Promise<Response>,
) {
  return async (req: Request, ctx: Ctx<P>) => {
    // API responses are always per-request: never prerender them at build time.
    await connection();
    try {
      assertSameOrigin(req);
      return await fn(req, ctx);
    } catch (err) {
      return toResponse(err);
    }
  };
}

// CSRF guard: a browser sending a write request from another site is refused.
// Tools like Postman send no Origin header, so they still work.
function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host === host) return;
  } catch {}
  throw new ApiError(403, "bad_origin", "الطلب جاي من موقع تاني.");
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw errors.badRequest("الطلب لازم يكون JSON.");
  }
  return schema.parse(raw);
}
