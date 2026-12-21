import { NextResponse, type NextRequest } from "next/server";

// Quick redirect only. The real permission check happens in every API endpoint.
export function proxy(req: NextRequest) {
  // One login cookie per app: aqsa_admin, aqsa_merchant, aqsa_store.
  const { pathname } = req.nextUrl;
  const app = (["admin", "merchant", "store"] as const).find((a) => pathname === `/${a}` || pathname.startsWith(`/${a}/`));
  if (pathname === "/") {
    const any = req.cookies.has("aqsa_admin") || req.cookies.has("aqsa_merchant") || req.cookies.has("aqsa_store");
    return NextResponse.redirect(new URL(any ? "/api/auth/home" : "/login", req.url));
  }
  if (app && !req.cookies.has(`aqsa_${app}`)) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/", "/admin/:path*", "/merchant/:path*", "/store/:path*"] };
