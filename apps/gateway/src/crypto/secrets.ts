import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ALGO = 'aes-256-gcm';

function createHashKey(material: string): Buffer {
  return createHash('sha256').update(material).digest();
}

export function loadMasterKey(path: string | undefined): Buffer {
  if (!path) {
    // Local/dev fallback — never use for remote exposure.
    return createHashKey('harbor-dev-master-key-not-for-production');
  }
  const raw = readFileSync(path, 'utf8').trim();
  const buf = Buffer.from(raw, 'base64');
  if (buf.length === 32) {
    return buf;
  }
  return createHashKey(raw);
}

export function encryptSecret(
  masterKey: Buffer,
  plaintext: string,
  aad: string,
): { ciphertext: string; nonce: string } {
  const nonce = randomBytes(12);
  const cipher = createCipheriv(ALGO, masterKey, nonce);
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: Buffer.concat([encrypted, tag]).toString('base64'),
    nonce: nonce.toString('base64'),
  };
}

export function decryptSecret(
  masterKey: Buffer,
  ciphertextB64: string,
  nonceB64: string,
  aad: string,
): string {
  const blob = Buffer.from(ciphertextB64, 'base64');
  const nonce = Buffer.from(nonceB64, 'base64');
  const tag = blob.subarray(blob.length - 16);
  const data = blob.subarray(0, blob.length - 16);
  const decipher = createDecipheriv(ALGO, masterKey, nonce);
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
