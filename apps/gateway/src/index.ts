import Fastify from 'fastify';
import cors from '@fastify/cors';
import { loadConfigFromEnv } from '@mcp-harbor/config';
import { registerHealthRoutes } from './health/routes.js';

async function main() {
  const config = loadConfigFromEnv();
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? 'info',
    },
    bodyLimit: config.limits.maxBodyBytes,
  });

  await app.register(cors, {
    origin: config.allowedOrigins,
    credentials: true,
  });

  await registerHealthRoutes(app, config);

  app.get('/', async () => ({
    name: 'MCP Harbor Gateway',
    version: '0.1.0',
    docs: 'See README.md and SPEC.md',
  }));

  const address = await app.listen({
    host: config.listen,
    port: config.port,
  });

  app.log.info({ address }, 'Harbor gateway listening');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
