#!/usr/bin/env node
// Generates the developer escrow key pair (RSA-OAEP 3072 / SHA-256).
//   public key  -> packages/app/src/config/escrowPublicKey.json (committed, shipped in the app)
//   private key -> outside the repo (default ~/.consientemente-escrow/private-key.jwk, mode 600)
// Anyone holding the private key can recover the data key of any vault created afterwards, given
// that vault's recovery request. Keep it offline and backed up; never commit or share it.
//
// Usage: npm run escrow:keygen [-- --out /secure/path/private-key.jwk] [-- --force]
import { webcrypto as crypto } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync, chmodSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const privatePath = resolve(outIdx >= 0 ? args[outIdx + 1] : join(homedir(), ".consientemente-escrow", "private-key.jwk"));
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const publicPath = join(repoRoot, "packages", "app", "src", "config", "escrowPublicKey.json");

if (existsSync(privatePath) && !args.includes("--force")) {
  console.error(`A private key already exists at ${privatePath}. Use --force to replace it (vaults created with the old key will need the old key).`);
  process.exit(1);
}
if (privatePath.startsWith(repoRoot)) {
  console.error("Refusing to write the private key inside the repository.");
  process.exit(1);
}

const pair = await crypto.subtle.generateKey(
  { name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["wrapKey", "unwrapKey"]
);
const kid = `escrow-${new Date().toISOString().slice(0, 10)}-${Buffer.from(crypto.getRandomValues(new Uint8Array(4))).toString("hex")}`;
const privateJwk = { ...(await crypto.subtle.exportKey("jwk", pair.privateKey)), kid };
const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);

mkdirSync(dirname(privatePath), { recursive: true, mode: 0o700 });
writeFileSync(privatePath, JSON.stringify(privateJwk, null, 2) + "\n", { mode: 0o600 });
chmodSync(privatePath, 0o600);
const previous = existsSync(publicPath) ? readFileSync(publicPath, "utf8").trim() : "null";
writeFileSync(publicPath, JSON.stringify({ kid, jwk: publicJwk }, null, 2) + "\n");

console.log(`Key id:       ${kid}`);
console.log(`Private key:  ${privatePath}  (keep offline, back it up, never commit)`);
console.log(`Public key:   ${publicPath}  (commit and rebuild the app)`);
if (previous !== "null") console.log("Note: the previous public key was replaced; keep its private key to help vaults created before.");
