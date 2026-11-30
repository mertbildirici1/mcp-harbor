import { describe, expect, it } from 'vitest';
import { loadMasterKey } from '../crypto/secrets.js';
import { SecurityStore } from './store.js';

describe('SecurityStore', () => {
  it('creates and verifies operator sessions', async () => {
    const store = new SecurityStore(loadMasterKey(undefined));
    const operator = await store.createOperator('admin', 's3cret');
    const ok = await store.authenticateOperator('admin', 's3cret');
    expect(ok?.id).toBe(operator.id);
    expect(await store.authenticateOperator('admin', 'wrong')).toBeNull();

    const { token } = store.createSession(operator.id);
    expect(store.resolveSession(token)?.operator.username).toBe('admin');
    store.revokeSession(token);
    expect(store.resolveSession(token)).toBeNull();
  });

  it('creates client keys and supports revocation', () => {
    const store = new SecurityStore(loadMasterKey(undefined));
    const created = store.createClientKey('ci');
    expect(store.verifyClientKey(created.plaintext)?.id).toBe(created.record.id);
    store.revokeClientKey(created.record.id);
    expect(store.verifyClientKey(created.plaintext)).toBeNull();
  });

  it('stores secrets write-only without returning plaintext from put', () => {
    const store = new SecurityStore(loadMasterKey(undefined));
    const record = store.putSecret('srv', 'token', 'abc123');
    expect(record.ciphertext).not.toContain('abc123');
    expect(store.readSecret('srv', 'token')).toBe('abc123');
  });
});
