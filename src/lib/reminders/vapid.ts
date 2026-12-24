import { createPrivateKey, sign } from "node:crypto";
import type { PushKeys } from "./push-keys";

/** Apple refuses a token that lasts more than 24 hours. */
const TOKEN_SECONDS = 12 * 60 * 60;

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/**
 * The Authorization header that tells a push service who is sending (VAPID, RFC 8292): a token
 * signed with ES256 for the service's origin. `subject` is the site's address, `now` is in ms.
 */
export function vapidAuthorization(endpoint: string, keys: PushKeys, subject: string, now: number): string {
  const point = Buffer.from(keys.publicKey, "base64url");
  const key = createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: point.subarray(1, 33).toString("base64url"),
      y: point.subarray(33).toString("base64url"),
      d: keys.privateKey,
    },
  });
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SECONDS, sub: subject };
  const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode(claims)}`;
  // JWT wants the raw 64-byte signature, not the DER form Node gives by default.
  const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${unsigned}.${signature.toString("base64url")}, k=${keys.publicKey}`;
}
