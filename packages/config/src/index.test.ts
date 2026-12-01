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
    expect(config.localOpenUi).toBe(true);
  });

  it('disables local open UI when explicitly requested', () => {
    const config = loadConfigFromEnv({
      DATABASE_URL: 'postgres://harbor:harbor@127.0.0.1:5433/harbor',
      HARBOR_LOCAL_OPEN_UI: 'false',
    });
    expect(config.localOpenUi).toBe(false);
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
