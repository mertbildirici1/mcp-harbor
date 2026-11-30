import { describe, expect, it } from 'vitest';
import { evaluatePolicy, filterToolsByPolicy, type PolicyRule } from './engine.js';

describe('evaluatePolicy', () => {
  const rules: PolicyRule[] = [
    {
      id: '1',
      name: 'allow-key',
      clientKeyId: 'key-a',
      serverId: null,
      toolId: null,
      effect: 'allow',
      enabled: true,
    },
    {
      id: '2',
      name: 'deny-tool',
      clientKeyId: 'key-a',
      serverId: null,
      toolId: 'tool-x',
      effect: 'deny',
      enabled: true,
    },
  ];

  it('default denies when no allow matches', () => {
    const result = evaluatePolicy(rules, {
      clientKeyId: 'key-b',
      serverId: 'srv',
      toolId: 'tool-y',
    });
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe('default deny');
  });

  it('deny overrides allow', () => {
    const result = evaluatePolicy(rules, {
      clientKeyId: 'key-a',
      serverId: 'srv',
      toolId: 'tool-x',
    });
    expect(result.allowed).toBe(false);
    expect(result.matchedRuleId).toBe('2');
  });

  it('allows when allow matches and no deny', () => {
    const result = evaluatePolicy(rules, {
      clientKeyId: 'key-a',
      serverId: 'srv',
      toolId: 'tool-y',
    });
    expect(result.allowed).toBe(true);
  });
});

describe('filterToolsByPolicy', () => {
  it('filters tools to allowed set', () => {
    const tools = [
      { id: 'tool-x', serverId: 'srv' },
      { id: 'tool-y', serverId: 'srv' },
    ];
    const rules: PolicyRule[] = [
      {
        id: '1',
        name: 'allow',
        clientKeyId: 'key-a',
        serverId: null,
        toolId: null,
        effect: 'allow',
        enabled: true,
      },
      {
        id: '2',
        name: 'deny-x',
        clientKeyId: 'key-a',
        serverId: null,
        toolId: 'tool-x',
        effect: 'deny',
        enabled: true,
      },
    ];
    expect(filterToolsByPolicy(tools, rules, 'key-a').map((tool) => tool.id)).toEqual(['tool-y']);
  });
});
