#!/usr/bin/env node
// Turns a professional's recovery request into a support key, with the developer's private key.
// Only run this after verifying the requester's identity: the support key unlocks all their data.
//
// Usage: npm run escrow:recover -- --request consientemente-recovery-request.json [--key ~/.consientemente-escrow/private-key.jwk]
import { webcrypto as crypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.indexOf(name) >= 0 ? args[args.indexOf(name) + 1] : fallback);
const requestPath = arg("--request");
const keyPath = arg("--key", join(homedir(), ".consientemente-escrow", "private-key.jwk"));
if (!requestPath) {
  console.error("Usage: npm run escrow:recover -- --request <file> [--key <private-key.jwk>]");
  process.exit(1);
}

const request = JSON.parse(readFileSync(requestPath, "utf8"));
if (request.format !== "consientemente-recovery-request") throw new Error("Not a Consientemente recovery request");
const jwk = JSON.parse(readFileSync(keyPath, "utf8"));
if (jwk.kid && request.kid !== jwk.kid) {
  console.error(`This request was made for key ${request.kid}, but the private key is ${jwk.kid}.`);
  process.exit(1);
}
const { kid, ...keyData } = jwk;
const privateKey = await crypto.subtle.importKey("jwk", keyData, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["unwrapKey"]);
const dek = await crypto.subtle.unwrapKey(
  "raw", Buffer.from(request.data, "base64"), privateKey, { name: "RSA-OAEP" }, { name: "AES-GCM" }, true, ["encrypt"]
);
const supportKey = Buffer.from(await crypto.subtle.exportKey("raw", dek)).toString("base64");
console.log(`Vault ${request.vaultId} (requested ${request.createdAt})`);
console.log(`Support key: ${supportKey}`);
console.log("Send it through a private channel; the professional pastes it in the unlock screen and sets a new password.");
