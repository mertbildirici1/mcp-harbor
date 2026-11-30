import { timingSafeEqual } from 'node:crypto';
import { randomToken } from '../crypto/tokens.js';

const CSRF_COOKIE = 'harbor_csrf';

export function createCsrfToken(): string {
  return randomToken(24);
}

export function csrfCookieName(): string {
  return CSRF_COOKIE;
}

export function verifyCsrf(
  cookieToken: string | undefined,
  headerToken: string | undefined,
): boolean {
  if (!cookieToken || !headerToken) return false;
  const left = Buffer.from(cookieToken);
  const right = Buffer.from(headerToken);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
