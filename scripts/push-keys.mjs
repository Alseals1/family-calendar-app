// Prints a new key pair for signing reminder pushes (T24, #79). Writes no file: copy the two lines
// into .env.local, or into the hosting settings for production. The private key is a secret.
import { createECDH } from "node:crypto";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
// The private key can come back short when it starts with zero bytes: always print all 32.
const privateKey = Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32);

console.log(`PUSH_PUBLIC_KEY=${ecdh.getPublicKey().toString("base64url")}`);
console.log(`PUSH_PRIVATE_KEY=${privateKey.toString("base64url")}`);
