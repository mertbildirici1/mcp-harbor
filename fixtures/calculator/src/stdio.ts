import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createCalculatorServer } from './server.js';

async function main() {
  const server = createCalculatorServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
