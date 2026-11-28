import { EncryptJWT, jwtDecrypt, type JWTPayload } from "jose";
import { isMock } from "./config";

let keyPromise: Promise<Uint8Array> | null = null;

function key(): Promise<Uint8Array> {
  if (!keyPromise) {
    const secret = process.env.SESSION_SECRET || (isMock() ? "mock-secret-for-local-dev-only" : "");
    if (!secret || secret.length < 16) throw new Error("SESSION_SECRET must be set (at least 16 characters).");
    keyPromise = crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(secret))
      .then((buf) => new Uint8Array(buf));
  }
  return keyPromise;
}

/** Encrypt a small object into an opaque string (A256GCM). */
export async function seal(payload: JWTPayload, expiresInSeconds: number): Promise<string> {
  return new EncryptJWT(payload)
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .encrypt(await key());
}

export async function unseal<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, await key());
    return payload as T;
  } catch {
    return null;
  }
}
