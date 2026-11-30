import { describe, expect, it } from 'vitest';
import { ToolRegistry } from './registry.js';

describe('ToolRegistry', () => {
  it('namespaces tools from two servers with the same original name', () => {
    const registry = new ToolRegistry();
    const echo = registry.upsertServer({
      slug: 'echo',
      displayName: 'Echo',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:8090/mcp',
      args: [],
      enabled: true,
      timeoutMs: 30_000,
    });
    const other = registry.upsertServer({
      slug: 'echo2',
      displayName: 'Echo 2',
      transport: 'streamable-http',
      url: 'http://127.0.0.1:8090/echo/mcp',
      args: [],
      enabled: true,
      timeoutMs: 30_000,
    });

    registry.replaceToolsForServers([
      {
        server: echo,
        tools: [{ name: 'echo_text', description: 'a', inputSchema: { type: 'object' } }],
      },
      {
        server: other,
        tools: [{ name: 'echo_text', description: 'b', inputSchema: { type: 'object' } }],
      },
    ]);

    const aliases = registry.listEnabledTools().map((tool) => tool.alias).sort();
    expect(aliases).toEqual(['echo2_echo_text', 'echo_echo_text']);
    expect(registry.getToolByAlias('echo_echo_text')?.serverSlug).toBe('echo');
    expect(registry.getToolByAlias('echo2_echo_text')?.serverSlug).toBe('echo2');
  });
});
