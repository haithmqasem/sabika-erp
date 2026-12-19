import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";

export const SESSION_COOKIE = "sabika_session";
const MAX_AGE = 60 * 60 * 12; // 12 ساعة

export type Session = { userId: string; name: string; role: Role };

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export async function encodeSession(s: Session) {
  return new SignJWT(s)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
}

export async function decodeSession(token?: string): Promise<Session | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return { userId: payload.userId as string, name: payload.name as string, role: payload.role as Role };
  } catch {
    return null;
  }
}

export async function createSession(s: Session) {
  (await cookies()).set(SESSION_COOKIE, await encodeSession(s), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession() {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** يُرجع الجلسة أو يحوّل لصفحة الدخول؛ ويتحقق من الصلاحية إن طُلبت */
export async function requireSession(roles?: Role[]) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (roles && s.role !== "ADMIN" && !roles.includes(s.role)) redirect("/?denied=1");
  return s;
}
