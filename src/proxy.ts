import { NextResponse, type NextRequest } from "next/server";

// Quick redirect only. The real permission check happens in every API endpoint.
export function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("aqsa_session");
  const { pathname } = req.nextUrl;
  if (pathname === "/") return NextResponse.redirect(new URL(hasSession ? "/api/auth/home" : "/login", req.url));
  if (!hasSession && (pathname.startsWith("/admin") || pathname.startsWith("/merchant") || pathname.startsWith("/store")))
    return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/", "/admin/:path*", "/merchant/:path*", "/store/:path*"] };
