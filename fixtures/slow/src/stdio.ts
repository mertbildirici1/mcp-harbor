import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createSlowServer } from './server.js';

async function main() {
  const server = createSlowServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
