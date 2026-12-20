import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { handler } from "@/lib/http";

const HOME = { admin: "/admin", merchant: "/merchant", storekeeper: "/store" } as const;

// GET /api/auth/home   sends the browser to the right app for the logged-in account
export const GET = handler(async (req) => {
  const me = await currentUser();
  return NextResponse.redirect(new URL(me ? HOME[me.role] : "/login", req.url));
});
