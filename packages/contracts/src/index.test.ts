import { describe, expect, it } from 'vitest';
import { CreateServerSchema, ServerSlugSchema } from './index.js';

describe('ServerSlugSchema', () => {
  it('accepts valid slugs', () => {
    expect(ServerSlugSchema.parse('echo')).toBe('echo');
    expect(ServerSlugSchema.parse('calc_1')).toBe('calc_1');
  });

  it('rejects invalid slugs', () => {
    expect(() => ServerSlugSchema.parse('Echo')).toThrow();
    expect(() => ServerSlugSchema.parse('has-dash')).toThrow();
    expect(() => ServerSlugSchema.parse('a'.repeat(25))).toThrow();
  });
});

describe('CreateServerSchema', () => {
  it('requires url for streamable-http', () => {
    const result = CreateServerSchema.safeParse({
      slug: 'echo',
      displayName: 'Echo',
      transport: 'streamable-http',
    });
    expect(result.success).toBe(false);
  });

  it('accepts a valid http server', () => {
    const result = CreateServerSchema.parse({
      slug: 'echo',
      displayName: 'Echo',
      transport: 'streamable-http',
      url: 'http://fixtures:8090/mcp',
    });
    expect(result.timeoutMs).toBe(30_000);
    expect(result.enabled).toBe(true);
  });
});
