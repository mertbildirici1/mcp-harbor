export type PolicyEffect = 'allow' | 'deny';

export interface PolicyRule {
  id: string;
  name: string;
  clientKeyId: string | null;
  serverId: string | null;
  toolId: string | null;
  effect: PolicyEffect;
  enabled: boolean;
}

export interface PolicySubject {
  clientKeyId: string;
  serverId: string;
  toolId: string;
}

/**
 * Default deny. Explicit deny wins over allow.
 * A rule matches when each non-null selector equals the subject field.
 */
export function evaluatePolicy(
  rules: PolicyRule[],
  subject: PolicySubject,
): { allowed: boolean; matchedRuleId?: string; reason: string } {
  const applicable = rules.filter((rule) => rule.enabled);

  const matches = (rule: PolicyRule): boolean => {
    if (rule.clientKeyId && rule.clientKeyId !== subject.clientKeyId) return false;
    if (rule.serverId && rule.serverId !== subject.serverId) return false;
    if (rule.toolId && rule.toolId !== subject.toolId) return false;
    return true;
  };

  const matched = applicable.filter(matches);
  const deny = matched.find((rule) => rule.effect === 'deny');
  if (deny) {
    return { allowed: false, matchedRuleId: deny.id, reason: `denied by policy ${deny.name}` };
  }

  const allow = matched.find((rule) => rule.effect === 'allow');
  if (allow) {
    return { allowed: true, matchedRuleId: allow.id, reason: `allowed by policy ${allow.name}` };
  }

  return { allowed: false, reason: 'default deny' };
}

export function filterToolsByPolicy<T extends { id: string; serverId: string }>(
  tools: T[],
  rules: PolicyRule[],
  clientKeyId: string,
): T[] {
  return tools.filter((tool) => {
    const result = evaluatePolicy(rules, {
      clientKeyId,
      serverId: tool.serverId,
      toolId: tool.id,
    });
    return result.allowed;
  });
}
