import { createECDH } from "node:crypto";

/** The pair that signs pushes (VAPID, RFC 8292), base64url: a 65-byte P-256 point and its 32-byte key. */
export type PushKeys = { publicKey: string; privateKey: string };

/**
 * PUSH_PUBLIC_KEY and PUSH_PRIVATE_KEY, or null when either is missing or malformed or they are not
 * a pair. Null means reminders are not set up: Settings says so and nothing is sent. Server only.
 */
export function pushKeysFromEnv(env: Record<string, string | undefined> = process.env): PushKeys | null {
  const publicKey = env.PUSH_PUBLIC_KEY;
  const privateKey = env.PUSH_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  if (!/^[\w-]{87}$/.test(publicKey) || !/^[\w-]{43}$/.test(privateKey)) return null;
  try {
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
    return ecdh.getPublicKey().toString("base64url") === publicKey ? { publicKey, privateKey } : null;
  } catch {
    return null;
  }
}
