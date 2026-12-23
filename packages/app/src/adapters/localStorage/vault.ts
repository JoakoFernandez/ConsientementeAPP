// Encrypted live storage for the web app.
//
// One random AES-256-GCM data key (DEK) encrypts every table, stored as
// `consientemente_enc_<table>` = { iv, data } with the table name as additional data.
// The DEK itself is stored only wrapped (encrypted):
//   - with a key derived from the professional's password (PBKDF2-SHA256),
//   - with a key derived from a one-time recovery code shown at setup,
//   - with the developer's escrow PUBLIC key (RSA-OAEP), if one is configured. Only the
//     developer's offline private key can unwrap it (tools/escrow/recover.mjs).
// While unlocked, decrypted tables live only in memory; writes are encrypted and persisted
// asynchronously, in order, per table. Locking reloads the page, which wipes the memory.

import { BACKUP_TABLES } from "@consientemente/core";
import escrowConfigJson from "../../config/escrowPublicKey.json";
import { PBKDF2_ITERATIONS, deriveKey, fromBase64, isSaneKdf, randomBytes, toBase64 } from "../../utils/crypto";

const LEGACY_PREFIX = "consientemente_";
const ENC_PREFIX = "consientemente_enc_";
const VAULT_KEY = "consientemente_vault";
const CHECK_TEXT = "consientemente-vault-check";
const RECOVERY_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O, U

interface Sealed {
  iv: string;
  data: string;
}

interface SecretWrap extends Sealed {
  salt: string;
  iterations: number;
}

interface EscrowConfig {
  kid: string;
  jwk: JsonWebKey;
}

interface VaultMeta {
  format: "consientemente-vault";
  version: 1;
  id: string;
  createdAt: string;
  password: SecretWrap;
  recovery: SecretWrap;
  escrow: { kid: string; data: string } | null;
  /** DEK-encrypted constant, to verify a support key. */
  check: Sealed;
}

export interface RecoveryRequest {
  format: "consientemente-recovery-request";
  vaultId: string;
  kid: string;
  data: string;
  createdAt: string;
}

const escrowConfig = escrowConfigJson as unknown as EscrowConfig | null;

let dek: CryptoKey | null = null;
const cache = new Map<string, unknown[]>();
const pending = new Map<string, Promise<void>>();
/** Tables whose last encrypted write failed (e.g. browser storage full), until the next flush reports it. */
const failed = new Set<string>();
const failureListeners = new Set<(table: string) => void>();

/** Called when an encrypted write fails, so the UI can tell the user the change was not saved. */
export function onPersistError(listener: (table: string) => void): () => void {
  failureListeners.add(listener);
  return () => failureListeners.delete(listener);
}

// ---------- metadata ----------

function readMeta(): VaultMeta | null {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    return raw ? (JSON.parse(raw) as VaultMeta) : null;
  } catch {
    return null;
  }
}

function writeMeta(meta: VaultMeta): void {
  localStorage.setItem(VAULT_KEY, JSON.stringify(meta));
}

export function isVaultSupported(): boolean {
  return typeof localStorage !== "undefined" && typeof globalThis.crypto?.subtle?.wrapKey === "function";
}

export function vaultExists(): boolean {
  return readMeta() !== null;
}

export function isUnlocked(): boolean {
  return dek !== null;
}

export function escrowAvailable(): boolean {
  return readMeta()?.escrow != null;
}

export function escrowConfigured(): boolean {
  return escrowConfig !== null;
}

/** Tables stored in plain text by versions before encryption. */
export function legacyTables(): string[] {
  return BACKUP_TABLES.filter((t) => localStorage.getItem(LEGACY_PREFIX + t) !== null);
}

// ---------- crypto helpers ----------

const encoder = new TextEncoder();
const aad = (table: string) => encoder.encode(`consientemente:${table}`);

async function seal(key: CryptoKey, plain: string, additionalData?: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = randomBytes(12);
  // Browsers reject `additionalData: undefined`, so only include it when given.
  const params: AesGcmParams = additionalData ? { name: "AES-GCM", iv, additionalData } : { name: "AES-GCM", iv };
  const data = await crypto.subtle.encrypt(params, key, encoder.encode(plain));
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

async function open(key: CryptoKey, sealed: Sealed, additionalData?: Uint8Array<ArrayBuffer>): Promise<string> {
  const iv = fromBase64(sealed.iv);
  const params: AesGcmParams = additionalData ? { name: "AES-GCM", iv, additionalData } : { name: "AES-GCM", iv };
  const plain = await crypto.subtle.decrypt(params, key, fromBase64(sealed.data));
  return new TextDecoder().decode(plain);
}

async function wrapWithSecret(key: CryptoKey, secret: string): Promise<SecretWrap> {
  const salt = randomBytes(16);
  const kek = await deriveKey(secret, salt, PBKDF2_ITERATIONS, ["wrapKey", "unwrapKey"]);
  const iv = randomBytes(12);
  const data = await crypto.subtle.wrapKey("raw", key, kek, { name: "AES-GCM", iv });
  return { salt: toBase64(salt), iterations: PBKDF2_ITERATIONS, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** Returns the DEK, or null if the secret is wrong (GCM authentication fails). */
async function unwrapWithSecret(wrap: SecretWrap, secret: string): Promise<CryptoKey | null> {
  if (!isSaneKdf(wrap.iterations, wrap.salt, wrap.iv)) return null;
  try {
    const kek = await deriveKey(secret, fromBase64(wrap.salt), wrap.iterations, ["wrapKey", "unwrapKey"]);
    return await crypto.subtle.unwrapKey(
      "raw",
      fromBase64(wrap.data),
      kek,
      { name: "AES-GCM", iv: fromBase64(wrap.iv) },
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
  } catch {
    return null;
  }
}

async function wrapForEscrow(key: CryptoKey): Promise<VaultMeta["escrow"]> {
  if (!escrowConfig) return null;
  const pub = await crypto.subtle.importKey("jwk", escrowConfig.jwk, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["wrapKey"]);
  const data = await crypto.subtle.wrapKey("raw", key, pub, { name: "RSA-OAEP" });
  return { kid: escrowConfig.kid, data: toBase64(new Uint8Array(data)) };
}

function newRecoveryCode(): string {
  const bytes = randomBytes(24);
  const chars = [...bytes].map((b) => RECOVERY_ALPHABET[b % 32]).join("");
  return chars.match(/.{4}/g)!.join("-");
}

/** Accepts the code with or without dashes/spaces, lower case, and O/I/L typed for 0/1/1. */
function normalizeRecoveryCode(code: string): string {
  return code
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/[^0-9A-Z]/g, "")
    .match(/.{1,4}/g)
    ?.join("-") ?? "";
}

// ---------- table storage ----------

async function loadAllTables(key: CryptoKey): Promise<void> {
  cache.clear();
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (!name?.startsWith(ENC_PREFIX)) continue;
    const table = name.slice(ENC_PREFIX.length);
    const sealed = JSON.parse(localStorage.getItem(name)!) as Sealed;
    cache.set(table, JSON.parse(await open(key, sealed, aad(table))));
  }
}

async function persist(key: CryptoKey, table: string, rows: unknown[]): Promise<void> {
  const sealed = await seal(key, JSON.stringify(rows), aad(table));
  // The vault was locked or replaced (snapshot restore) while encrypting: drop the old-key write.
  if (dek !== key) return;
  localStorage.setItem(ENC_PREFIX + table, JSON.stringify(sealed));
}

export function readTable(table: string): unknown[] {
  return cache.get(table) ?? [];
}

export function writeTable(table: string, rows: unknown[]): void {
  if (!dek) return;
  const key = dek;
  const snapshot = rows.slice();
  cache.set(table, snapshot);
  const previous = pending.get(table) ?? Promise.resolve();
  const next = previous
    .then(() => persist(key, table, snapshot))
    .then(() => {
      failed.delete(table);
    })
    .catch((e) => {
      console.error("vault persist failed:", table, e);
      failed.add(table);
      failureListeners.forEach((listener) => listener(table));
    });
  pending.set(table, next);
}

/**
 * Waits until every queued write, including ones queued meanwhile, is encrypted and stored.
 * Throws "PERSIST_FAILED" if a table could not be stored (its latest changes are only in memory).
 */
export async function flush(): Promise<void> {
  let waiting: Promise<void>[];
  do {
    waiting = [...pending.values()];
    await Promise.all(waiting);
  } while ([...pending.values()].some((p) => !waiting.includes(p)));
  if (failed.size > 0) throw new Error("PERSIST_FAILED");
}

// ---------- lifecycle ----------

async function startSession(key: CryptoKey): Promise<void> {
  await loadAllTables(key);
  // Only count as unlocked once every table could be read.
  dek = key;
}

/** Creates the vault, migrates any plain-text tables into it and returns the recovery code. */
export async function createVault(password: string): Promise<string> {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const recoveryCode = newRecoveryCode();
  const meta: VaultMeta = {
    format: "consientemente-vault",
    version: 1,
    id: toBase64(randomBytes(9)),
    createdAt: new Date().toISOString(),
    password: await wrapWithSecret(key, password),
    recovery: await wrapWithSecret(key, normalizeRecoveryCode(recoveryCode)),
    escrow: await wrapForEscrow(key),
    check: await seal(key, CHECK_TEXT),
  };

  dek = key;
  cache.clear();
  for (const table of legacyTables()) {
    const rows = JSON.parse(localStorage.getItem(LEGACY_PREFIX + table)!);
    cache.set(table, rows);
    await persist(key, table, rows);
  }
  writeMeta(meta);
  // Only remove the plain text once the encrypted copies and the metadata are stored.
  for (const table of legacyTables()) localStorage.removeItem(LEGACY_PREFIX + table);
  return recoveryCode;
}

export async function unlockWithPassword(password: string): Promise<boolean> {
  const meta = readMeta();
  if (!meta) return false;
  const key = await unwrapWithSecret(meta.password, password);
  if (!key) return false;
  await startSession(key);
  return true;
}

async function resetPassword(key: CryptoKey, newPassword: string): Promise<void> {
  const meta = readMeta()!;
  writeMeta({ ...meta, password: await wrapWithSecret(key, newPassword) });
  await startSession(key);
}

/** Forgotten password: the recovery code unlocks and sets a new password. */
export async function unlockWithRecoveryCode(code: string, newPassword: string): Promise<boolean> {
  const meta = readMeta();
  if (!meta) return false;
  const key = await unwrapWithSecret(meta.recovery, normalizeRecoveryCode(code));
  if (!key) return false;
  await resetPassword(key, newPassword);
  return true;
}

/** File the professional sends to the developer when both password and recovery code are lost. */
export function recoveryRequest(): RecoveryRequest | null {
  const meta = readMeta();
  if (!meta?.escrow) return null;
  return {
    format: "consientemente-recovery-request",
    vaultId: meta.id,
    kid: meta.escrow.kid,
    data: meta.escrow.data,
    createdAt: new Date().toISOString(),
  };
}

/** Support key = the DEK recovered by the developer (base64); verified against the vault check. */
export async function unlockWithSupportKey(supportKey: string, newPassword: string): Promise<boolean> {
  const meta = readMeta();
  if (!meta) return false;
  try {
    const raw = fromBase64(supportKey.replace(/\s/g, ""));
    const key = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
    if ((await open(key, meta.check)) !== CHECK_TEXT) return false;
    await resetPassword(key, newPassword);
    return true;
  } catch {
    return false;
  }
}

export async function changePassword(current: string, next: string): Promise<boolean> {
  const meta = readMeta();
  if (!meta || !dek) return false;
  if (!(await unwrapWithSecret(meta.password, current))) return false;
  writeMeta({ ...meta, password: await wrapWithSecret(dek, next) });
  return true;
}

/** Replaces the recovery code (the old one stops working). Requires an unlocked vault. */
export async function regenerateRecoveryCode(): Promise<string> {
  const meta = readMeta();
  if (!meta || !dek) throw new Error("Vault is locked");
  const code = newRecoveryCode();
  writeMeta({ ...meta, recovery: await wrapWithSecret(dek, normalizeRecoveryCode(code)) });
  return code;
}

// ---------- snapshots (automatic backups) ----------
//
// A snapshot is the vault metadata plus every encrypted table, copied as-is (still ciphertext).
// It needs no password to write (works while locked) and, once restored, opens with the password
// that was in use when it was taken, or with the recovery code.

const SNAPSHOT_FORMAT = "consientemente-vault-snapshot";

export interface VaultSnapshot {
  format: typeof SNAPSHOT_FORMAT;
  version: 1;
  createdAt: string;
  vaultId: string;
  meta: VaultMeta;
  tables: Record<string, Sealed>;
}

const isSealed = (v: any): v is Sealed => typeof v?.iv === "string" && typeof v?.data === "string";

export async function exportVaultSnapshot(): Promise<string> {
  await flush();
  const meta = readMeta();
  if (!meta) throw new Error("NO_VAULT");
  const tables: Record<string, Sealed> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (name?.startsWith(ENC_PREFIX)) tables[name.slice(ENC_PREFIX.length)] = JSON.parse(localStorage.getItem(name)!);
  }
  const snapshot: VaultSnapshot = { format: SNAPSHOT_FORMAT, version: 1, createdAt: new Date().toISOString(), vaultId: meta.id, meta, tables };
  return JSON.stringify(snapshot);
}

/** Parses and checks a snapshot file; throws "NOT_A_SNAPSHOT" if it is not one. */
export function parseVaultSnapshot(text: string): VaultSnapshot {
  let s: any;
  try {
    s = JSON.parse(text);
  } catch {
    throw new Error("NOT_A_SNAPSHOT");
  }
  const m = s?.meta;
  const valid =
    s?.format === SNAPSHOT_FORMAT &&
    s.version === 1 &&
    m?.format === "consientemente-vault" &&
    isSealed(m.password) &&
    isSealed(m.recovery) &&
    isSealed(m.check) &&
    isSaneKdf(m.password.iterations, m.password.salt, m.password.iv) &&
    isSaneKdf(m.recovery.iterations, m.recovery.salt, m.recovery.iv) &&
    s.tables && typeof s.tables === "object" &&
    Object.entries(s.tables).every(([name, v]) => /^\w+$/.test(name) && isSealed(v));
  if (!valid) throw new Error("NOT_A_SNAPSHOT");
  return s as VaultSnapshot;
}

/**
 * Replaces the whole stored vault with the snapshot. Reload the page afterwards to unlock it.
 * All-or-nothing: if storing fails part-way (storage full), the previous vault is put back.
 */
export async function importVaultSnapshot(snapshot: VaultSnapshot): Promise<void> {
  await flush().catch(() => undefined);
  // From here on no write with the current key may land (see persist).
  dek = null;
  cache.clear();
  const previous = new Map<string, string>();
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i);
    if (name === VAULT_KEY || name?.startsWith(ENC_PREFIX)) previous.set(name, localStorage.getItem(name)!);
  }
  try {
    for (const name of previous.keys()) if (name !== VAULT_KEY) localStorage.removeItem(name);
    for (const [table, sealed] of Object.entries(snapshot.tables)) localStorage.setItem(ENC_PREFIX + table, JSON.stringify(sealed));
    writeMeta(snapshot.meta);
  } catch (e) {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i);
      if (name?.startsWith(ENC_PREFIX)) localStorage.removeItem(name);
    }
    previous.forEach((value, name) => localStorage.setItem(name, value));
    throw e;
  }
}

// Development builds only: lets browser tests read decrypted tables (never in production exports).
if (typeof __DEV__ !== "undefined" && __DEV__ && typeof window !== "undefined") {
  (window as any).__consientementeDev = { readTable, flush };
}

/** Writes pending data and reloads the page, which wipes the key and all decrypted data. */
export async function lockNow(): Promise<void> {
  await flush().catch(() => undefined);
  dek = null;
  cache.clear();
  if (typeof window !== "undefined") window.location.reload();
}
