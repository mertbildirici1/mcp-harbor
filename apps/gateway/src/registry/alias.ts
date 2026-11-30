import { createHash } from 'node:crypto';

const MAX_ALIAS_LENGTH = 64;

export function normalizeToolName(originalName: string): string {
  return originalName
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function shortHash(input: string): string {
  return createHash('sha256').update(input).digest('hex').slice(0, 8);
}

/**
 * Deterministic alias from server slug + original tool name.
 * Never route by splitting aliases later — persist and look up by alias key.
 */
export function generateToolAlias(
  slug: string,
  originalName: string,
  existingAliases: ReadonlySet<string>,
): string {
  const normalized = normalizeToolName(originalName) || 'tool';
  let candidate = `${slug}_${normalized}`;

  if (candidate.length > MAX_ALIAS_LENGTH) {
    const hash = shortHash(`${slug}:${originalName}`);
    const keep = MAX_ALIAS_LENGTH - hash.length - 1;
    candidate = `${candidate.slice(0, keep)}_${hash}`;
  }

  if (!existingAliases.has(candidate)) {
    return candidate;
  }

  const hash = shortHash(`${slug}:${originalName}:collision`);
  let withHash = `${candidate.slice(0, Math.max(1, MAX_ALIAS_LENGTH - hash.length - 1))}_${hash}`;
  if (withHash.length > MAX_ALIAS_LENGTH) {
    withHash = withHash.slice(0, MAX_ALIAS_LENGTH);
  }

  if (!existingAliases.has(withHash)) {
    return withHash;
  }

  // Extremely unlikely: keep appending numeric suffix within length bound.
  for (let i = 2; i < 10_000; i += 1) {
    const suffix = `_${i}`;
    const base = withHash.slice(0, MAX_ALIAS_LENGTH - suffix.length);
    const next = `${base}${suffix}`;
    if (!existingAliases.has(next)) {
      return next;
    }
  }

  throw new Error(`Unable to allocate unique alias for ${slug}/${originalName}`);
}
