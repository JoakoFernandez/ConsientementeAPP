// Password-based encryption of backup files with WebCrypto:
// PBKDF2-SHA256 (310 000 iterations, random 16-byte salt) -> AES-256-GCM (random 12-byte IV).
// The header is bound as GCM additional data, so tampering with it also fails decryption.
// The password is never stored; without it the file cannot be read.

export const ENCRYPTED_FORMAT = "consientemente-backup-encrypted";
const VERSION = 1;
export const PBKDF2_ITERATIONS = 310_000;
const ITERATIONS = PBKDF2_ITERATIONS;
// Work factor and sizes are read from files: refuse values that would hang the app (huge counts)
// or that no file written by this app has (weak counts, odd salt/IV lengths).
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 5_000_000;

export function isSaneKdf(iterations: unknown, salt: string, iv: string): boolean {
  try {
    return (
      Number.isInteger(iterations) &&
      (iterations as number) >= MIN_ITERATIONS &&
      (iterations as number) <= MAX_ITERATIONS &&
      fromBase64(salt).length === 16 &&
      fromBase64(iv).length === 12
    );
  } catch {
    return false;
  }
}

interface EncryptedFile {
  format: typeof ENCRYPTED_FORMAT;
  version: number;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  data: string;
}

export function isCryptoAvailable(): boolean {
  return typeof globalThis.crypto?.subtle?.importKey === "function";
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** AES-256-GCM key derived from a secret with PBKDF2-SHA256. */
export async function deriveKey(
  secret: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usages: KeyUsage[] = ["encrypt", "decrypt"]
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    usages
  );
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(new ArrayBuffer(length)));
}

function additionalData(format: string, version: number, iterations: number): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(`${format}|${version}|${iterations}`);
}

export async function encryptText(plain: string, password: string): Promise<string> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKey(password, salt, ITERATIONS);
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(ENCRYPTED_FORMAT, VERSION, ITERATIONS) },
    key,
    new TextEncoder().encode(plain)
  );
  const file: EncryptedFile = {
    format: ENCRYPTED_FORMAT,
    version: VERSION,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt: toBase64(salt) },
    cipher: { name: "AES-GCM", iv: toBase64(iv) },
    data: toBase64(new Uint8Array(cipher)),
  };
  return JSON.stringify(file);
}

/** Throws "WRONG_PASSWORD" when the password is wrong or the file was altered, "NOT_A_BACKUP" otherwise. */
export async function decryptText(fileText: string, password: string): Promise<string> {
  let file: EncryptedFile;
  try {
    file = JSON.parse(fileText);
  } catch {
    throw new Error("NOT_A_BACKUP");
  }
  if (file?.format !== ENCRYPTED_FORMAT || file.version !== VERSION || !file.kdf?.salt || !file.cipher?.iv) {
    throw new Error("NOT_A_BACKUP");
  }
  if (!isSaneKdf(file.kdf.iterations, file.kdf.salt, file.cipher.iv)) throw new Error("NOT_A_BACKUP");
  try {
    const key = await deriveKey(password, fromBase64(file.kdf.salt), file.kdf.iterations);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(file.cipher.iv), additionalData: additionalData(file.format, file.version, file.kdf.iterations) },
      key,
      fromBase64(file.data)
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error("WRONG_PASSWORD");
  }
}
