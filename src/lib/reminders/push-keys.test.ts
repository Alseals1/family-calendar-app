// @vitest-environment node
import { execFileSync } from "node:child_process";
import { createECDH } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pushKeysFromEnv } from "./push-keys";

// A new pair for every run: no key is ever written in this repo.
function newPair() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    PUSH_PUBLIC_KEY: ecdh.getPublicKey().toString("base64url"),
    PUSH_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"),
  };
}

describe("pushKeysFromEnv", () => {
  it("reads a pair", () => {
    const env = newPair();
    expect(pushKeysFromEnv(env)).toEqual({ publicKey: env.PUSH_PUBLIC_KEY, privateKey: env.PUSH_PRIVATE_KEY });
  });

  it("is null when either is missing or malformed, or when they do not belong together", () => {
    const env = newPair();
    expect(pushKeysFromEnv({})).toBeNull();
    expect(pushKeysFromEnv({ PUSH_PUBLIC_KEY: "", PUSH_PRIVATE_KEY: "" })).toBeNull();
    expect(pushKeysFromEnv({ PUSH_PUBLIC_KEY: env.PUSH_PUBLIC_KEY })).toBeNull();
    expect(pushKeysFromEnv({ PUSH_PRIVATE_KEY: env.PUSH_PRIVATE_KEY })).toBeNull();
    expect(pushKeysFromEnv({ ...env, PUSH_PUBLIC_KEY: "abc" })).toBeNull();
    expect(pushKeysFromEnv({ ...env, PUSH_PRIVATE_KEY: "A".repeat(43) })).toBeNull();
    expect(pushKeysFromEnv({ ...env, PUSH_PUBLIC_KEY: newPair().PUSH_PUBLIC_KEY })).toBeNull();
  });

  it("accepts what npm run push:keys prints", () => {
    const printed = execFileSync(process.execPath, ["scripts/push-keys.mjs"], { encoding: "utf8" });
    const env = Object.fromEntries([...printed.matchAll(/^(PUSH_[A-Z_]+)=(\S+)$/gm)].map((m) => [m[1], m[2]]));
    expect(Object.keys(env).sort()).toEqual(["PUSH_PRIVATE_KEY", "PUSH_PUBLIC_KEY"]);
    expect(pushKeysFromEnv(env)).not.toBeNull();
  });
});
