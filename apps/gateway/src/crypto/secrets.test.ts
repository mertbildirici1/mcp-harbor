import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret, loadMasterKey } from './secrets.js';

describe('secret encryption', () => {
  it('round-trips with AAD binding', () => {
    const key = loadMasterKey(undefined);
    const encrypted = encryptSecret(key, 'super-secret', 'server-1:api_token');
    const plain = decryptSecret(key, encrypted.ciphertext, encrypted.nonce, 'server-1:api_token');
    expect(plain).toBe('super-secret');
  });

  it('fails when AAD mismatches', () => {
    const key = loadMasterKey(undefined);
    const encrypted = encryptSecret(key, 'super-secret', 'server-1:api_token');
    expect(() =>
      decryptSecret(key, encrypted.ciphertext, encrypted.nonce, 'server-1:other'),
    ).toThrow();
  });
});
