import { describe, expect, it } from 'vitest';
import { createCalculatorServer } from './server.js';

describe('calculator fixture', () => {
  it('creates a named MCP server', () => {
    const server = createCalculatorServer();
    expect(server).toBeTruthy();
    expect(server.server).toBeTruthy();
  });
});
