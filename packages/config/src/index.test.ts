import { describe, expect, it } from 'vitest';
import { loadConfigFromEnv } from './index.js';

describe('loadConfigFromEnv', () => {
  it('loads defaults for local development', () => {
    const config = loadConfigFromEnv({
      DATABASE_URL: 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
    });

    expect(config.port).toBe(8080);
    expect(config.telemetry.capturePayloads).toBe(false);
    expect(config.allowedOrigins).toContain('http://localhost:3000');
  });

  it('rejects invalid port values', () => {
    expect(() =>
      loadConfigFromEnv({
        DATABASE_URL: 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
        HARBOR_PORT: 'not-a-port',
      }),
    ).toThrow(/Invalid Harbor configuration/);
  });
});
