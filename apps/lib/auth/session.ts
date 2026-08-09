// Stateless JWT session (jose) stored in an httpOnly cookie.
import "server-only";
import { SignJWT, jwtVerify } from "jose";

const secretKey = process.env.AUTH_SECRET ?? "dev-auth-secret-change-me";
const encodedKey = new TextEncoder().encode(secretKey);

export const SESSION_COOKIE = "ptpt_session";
const SESSION_TTL = 7 * 24 * 60 * 60; // 7 days (seconds)

export type SessionPayload = {
  userId: string;
  role: string;
  email: string | null;
};

export async function encryptSession(payload: SessionPayload): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL}s`)
    .sign(encodedKey);
}

export async function decryptSession(
  token: string | undefined
): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, encodedKey, {
      algorithms: ["HS256"],
    });
    return {
      userId: String(payload.userId ?? ""),
      role: String(payload.role ?? "guest"),
      email: payload.email ? String(payload.email) : null,
    };
  } catch {
    return null;
  }
}
