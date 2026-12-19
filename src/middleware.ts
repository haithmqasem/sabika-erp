import { NextResponse, type NextRequest } from "next/server";
import { decodeSession, SESSION_COOKIE } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const session = await decodeSession(req.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = req.nextUrl;
  // الـ API يتحقق بمفتاحه الخاص، وصفحة التوثيق عامة للمطورين
  const isPublic = pathname === "/login" || pathname.startsWith("/api/") || pathname === "/api-docs";
  if (!session && !isPublic) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|favicon.ico|.*\\..*).*)"] };
