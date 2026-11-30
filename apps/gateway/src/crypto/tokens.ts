import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

export function createClientKeyMaterial(): {
  plaintext: string;
  prefix: string;
  hash: string;
} {
  const secret = randomBytes(32).toString('base64url');
  const plaintext = `hbr_${secret}`;
  return {
    plaintext,
    prefix: plaintext.slice(0, 12),
    hash: hashToken(plaintext),
  };
}
