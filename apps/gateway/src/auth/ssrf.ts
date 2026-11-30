import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const BLOCKED_LITERALS = new Set([
  '0.0.0.0',
  '::',
  '::1',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return false;
  const [a, b] = parts as [number, number, number, number];
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  return false;
}

function isBlockedIp(ip: string): boolean {
  if (BLOCKED_LITERALS.has(ip)) return true;
  if (ip === '127.0.0.1') return false; // loopback allowed only via allowlist origin match
  if (isPrivateIpv4(ip)) return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) return true;
  return false;
}

/**
 * Validate upstream HTTP URL against configured allowlist and block dangerous destinations.
 * Allowlisted origins (including local fixtures) are permitted after DNS resolution checks.
 */
export async function assertSafeUpstreamUrl(
  urlString: string,
  allowedOrigins: string[],
): Promise<void> {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error('Invalid upstream URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Upstream URL must be http(s)');
  }

  const originAllowed = allowedOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === url.origin;
    } catch {
      return allowed === url.origin;
    }
  });
  if (!originAllowed) {
    throw new Error(`Upstream origin not allowlisted: ${url.origin}`);
  }

  const hostname = url.hostname;
  if (hostname === 'metadata.google.internal' || hostname.endsWith('.internal')) {
    throw new Error('Blocked upstream hostname');
  }

  const addresses: string[] = [];
  if (isIP(hostname)) {
    addresses.push(hostname);
  } else {
    const resolved = await lookup(hostname, { all: true });
    for (const entry of resolved) {
      addresses.push(entry.address);
    }
  }

  for (const address of addresses) {
    // Permit loopback / private only when origin was explicitly allowlisted (fixtures).
    if (address === '127.0.0.1' || address === '::1') {
      continue;
    }
    if (isBlockedIp(address) && !originAllowed) {
      throw new Error(`Blocked upstream address ${address}`);
    }
    // Still block link-local / metadata even if somehow allowlisted poorly.
    if (address.startsWith('169.254.') || address === '169.254.169.254') {
      throw new Error('Blocked link-local / metadata address');
    }
  }
}

/** Bundled fixture stdio templates only (M3). */
export const STDIO_COMMAND_ALLOWLIST = new Set([
  process.execPath,
  'node',
  'pnpm',
  'npx',
]);

export function assertAllowedStdioCommand(command: string): void {
  const base = command.split(/[/\\]/).pop() ?? command;
  if (!STDIO_COMMAND_ALLOWLIST.has(command) && !STDIO_COMMAND_ALLOWLIST.has(base)) {
    throw new Error('stdio command not in allowlist');
  }
  if (command.includes(' ') || command.includes(';') || command.includes('|')) {
    throw new Error('stdio command must not use shell metacharacters');
  }
}
