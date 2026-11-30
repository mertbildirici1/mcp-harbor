import { describe, expect, it } from 'vitest';
import { generateToolAlias, normalizeToolName } from './alias.js';

describe('normalizeToolName', () => {
  it('normalizes unsafe characters', () => {
    expect(normalizeToolName('Echo Text!')).toBe('echo_text');
    expect(normalizeToolName('add')).toBe('add');
  });
});

describe('generateToolAlias', () => {
  it('builds deterministic slug_name aliases', () => {
    const alias = generateToolAlias('echo', 'echo_text', new Set());
    expect(alias).toBe('echo_echo_text');
  });

  it('handles collisions with a stable hash suffix', () => {
    const existing = new Set(['echo_echo_text']);
    const alias = generateToolAlias('echo', 'echo_text', existing);
    expect(alias).not.toBe('echo_echo_text');
    expect(alias.startsWith('echo_echo_text') || alias.includes('_')).toBe(true);
    expect(alias.length).toBeLessThanOrEqual(64);

    // Stable across runs
    const again = generateToolAlias('echo', 'echo_text', existing);
    expect(again).toBe(alias);
  });

  it('keeps aliases within 64 characters', () => {
    const longName = `tool_${'a'.repeat(80)}`;
    const alias = generateToolAlias('verylongslugname_xxxx', longName, new Set());
    expect(alias.length).toBeLessThanOrEqual(64);
  });
});
