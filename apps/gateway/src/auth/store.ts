import { randomUUID } from 'node:crypto';
import { hashPassword, verifyPassword } from '../crypto/passwords.js';
import { createClientKeyMaterial, hashToken, randomToken, safeEqualHex } from '../crypto/tokens.js';
import { decryptSecret, encryptSecret } from '../crypto/secrets.js';
import type { PolicyRule } from '../policy/engine.js';

export interface OperatorRecord {
  id: string;
  username: string;
  passwordHash: string;
  disabledAt: Date | null;
}

export interface OperatorSessionRecord {
  id: string;
  tokenHash: string;
  operatorId: string;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface ClientKeyRecord {
  id: string;
  label: string;
  keyPrefix: string;
  keyHash: string;
  createdAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
}

export interface ServerSecretRecord {
  id: string;
  serverId: string;
  name: string;
  ciphertext: string;
  nonce: string;
  keyVersion: number;
}

export interface AuditRecord {
  id: string;
  operatorId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  safeMetadata: Record<string, unknown>;
  createdAt: Date;
}

export class SecurityStore {
  operators = new Map<string, OperatorRecord>();
  sessions = new Map<string, OperatorSessionRecord>();
  clientKeys = new Map<string, ClientKeyRecord>();
  policies = new Map<string, PolicyRule>();
  secrets = new Map<string, ServerSecretRecord>();
  audit: AuditRecord[] = [];

  constructor(private readonly masterKey: Buffer) {}

  async createOperator(username: string, password: string): Promise<OperatorRecord> {
    if ([...this.operators.values()].some((op) => op.username === username)) {
      throw new Error('username already exists');
    }
    const record: OperatorRecord = {
      id: randomUUID(),
      username,
      passwordHash: await hashPassword(password),
      disabledAt: null,
    };
    this.operators.set(record.id, record);
    return record;
  }

  async authenticateOperator(
    username: string,
    password: string,
  ): Promise<OperatorRecord | null> {
    const operator = [...this.operators.values()].find((op) => op.username === username);
    if (!operator || operator.disabledAt) {
      return null;
    }
    const ok = await verifyPassword(operator.passwordHash, password);
    return ok ? operator : null;
  }

  createSession(operatorId: string, ttlMs = 12 * 60 * 60 * 1000): { token: string; session: OperatorSessionRecord } {
    const token = randomToken(32);
    const session: OperatorSessionRecord = {
      id: randomUUID(),
      tokenHash: hashToken(token),
      operatorId,
      expiresAt: new Date(Date.now() + ttlMs),
      revokedAt: null,
    };
    this.sessions.set(session.id, session);
    return { token, session };
  }

  resolveSession(token: string): { session: OperatorSessionRecord; operator: OperatorRecord } | null {
    const tokenHash = hashToken(token);
    const session = [...this.sessions.values()].find(
      (entry) =>
        safeEqualHex(entry.tokenHash, tokenHash) &&
        !entry.revokedAt &&
        entry.expiresAt.getTime() > Date.now(),
    );
    if (!session) return null;
    const operator = this.operators.get(session.operatorId);
    if (!operator || operator.disabledAt) return null;
    return { session, operator };
  }

  revokeSession(token: string): void {
    const tokenHash = hashToken(token);
    for (const session of this.sessions.values()) {
      if (safeEqualHex(session.tokenHash, tokenHash)) {
        session.revokedAt = new Date();
      }
    }
  }

  createClientKey(label: string, expiresAt: Date | null = null): {
    record: ClientKeyRecord;
    plaintext: string;
  } {
    const material = createClientKeyMaterial();
    const record: ClientKeyRecord = {
      id: randomUUID(),
      label,
      keyPrefix: material.prefix,
      keyHash: material.hash,
      createdAt: new Date(),
      expiresAt,
      revokedAt: null,
      lastUsedAt: null,
    };
    this.clientKeys.set(record.id, record);
    return { record, plaintext: material.plaintext };
  }

  verifyClientKey(plaintext: string): ClientKeyRecord | null {
    const keyHash = hashToken(plaintext);
    const record = [...this.clientKeys.values()].find((entry) =>
      safeEqualHex(entry.keyHash, keyHash),
    );
    if (!record || record.revokedAt) return null;
    if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) return null;
    record.lastUsedAt = new Date();
    return record;
  }

  revokeClientKey(id: string): ClientKeyRecord | null {
    const record = this.clientKeys.get(id);
    if (!record) return null;
    record.revokedAt = new Date();
    return record;
  }

  upsertPolicy(input: Omit<PolicyRule, 'id'> & { id?: string }): PolicyRule {
    const rule: PolicyRule = {
      id: input.id ?? randomUUID(),
      name: input.name,
      clientKeyId: input.clientKeyId,
      serverId: input.serverId,
      toolId: input.toolId,
      effect: input.effect,
      enabled: input.enabled,
    };
    this.policies.set(rule.id, rule);
    return rule;
  }

  listPolicies(): PolicyRule[] {
    return [...this.policies.values()];
  }

  deletePolicy(id: string): boolean {
    return this.policies.delete(id);
  }

  putSecret(serverId: string, name: string, plaintext: string): ServerSecretRecord {
    const aad = `${serverId}:${name}`;
    const encrypted = encryptSecret(this.masterKey, plaintext, aad);
    const existing = [...this.secrets.values()].find(
      (secret) => secret.serverId === serverId && secret.name === name,
    );
    const record: ServerSecretRecord = {
      id: existing?.id ?? randomUUID(),
      serverId,
      name,
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      keyVersion: 1,
    };
    this.secrets.set(record.id, record);
    return record;
  }

  readSecret(serverId: string, name: string): string | null {
    const record = [...this.secrets.values()].find(
      (secret) => secret.serverId === serverId && secret.name === name,
    );
    if (!record) return null;
    return decryptSecret(this.masterKey, record.ciphertext, record.nonce, `${serverId}:${name}`);
  }

  deleteSecret(serverId: string, name: string): boolean {
    const record = [...this.secrets.values()].find(
      (secret) => secret.serverId === serverId && secret.name === name,
    );
    if (!record) return false;
    return this.secrets.delete(record.id);
  }

  appendAudit(input: {
    operatorId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    safeMetadata?: Record<string, unknown>;
  }): void {
    this.audit.push({
      id: randomUUID(),
      operatorId: input.operatorId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      safeMetadata: input.safeMetadata ?? {},
      createdAt: new Date(),
    });
  }
}
