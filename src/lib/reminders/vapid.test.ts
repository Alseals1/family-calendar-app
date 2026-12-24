// @vitest-environment node
import { createECDH, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { vapidAuthorization } from "./vapid";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const publicPoint = ecdh.getPublicKey();
const keys = {
  publicKey: publicPoint.toString("base64url"),
  privateKey: Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"),
};
const NOW = Date.parse("2030-01-01T09:30:00Z");
const ENDPOINT = "https://web.push.apple.com/QaBc-123?x=1";

function parts(header: string) {
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
  if (!match) throw new Error(`Unexpected header: ${header}`);
  const json = (value: string) => JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Record<string, unknown>;
  return { signed: `${match[1]}.${match[2]}`, head: json(match[1]), claims: json(match[2]), signature: Buffer.from(match[3], "base64url"), k: match[4] };
}

describe("vapidAuthorization", () => {
  it("names the push service, the site and an end 12 hours ahead", () => {
    const { head, claims, k } = parts(vapidAuthorization(ENDPOINT, keys, "https://family.example.test", NOW));
    expect(head).toEqual({ typ: "JWT", alg: "ES256" });
    expect(claims).toEqual({
      aud: "https://web.push.apple.com",
      exp: NOW / 1000 + 12 * 3600,
      sub: "https://family.example.test",
    });
    expect(k).toBe(keys.publicKey);
  });

  it("is signed so that the public key verifies it, and no other text", () => {
    const { signed, signature } = parts(vapidAuthorization(ENDPOINT, keys, "https://family.example.test", NOW));
    const key = createPublicKey({
      format: "jwk",
      key: {
        kty: "EC",
        crv: "P-256",
        x: publicPoint.subarray(1, 33).toString("base64url"),
        y: publicPoint.subarray(33).toString("base64url"),
      },
    });
    const check = (text: string) =>
      verify("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" }, signature);
    expect(signature).toHaveLength(64);
    expect(check(signed)).toBe(true);
    expect(check(`${signed}x`)).toBe(false);
  });
});
