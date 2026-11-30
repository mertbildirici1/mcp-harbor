import { loadConfigFromEnv } from '@mcp-harbor/config';
import { bootstrapDemoAccess, createHarborApp } from './app.js';

async function main() {
  const config = loadConfigFromEnv();
  const listen = process.env.HARBOR_LISTEN ?? '127.0.0.1';

  const harbor = await createHarborApp(config);

  if (config.servers.length > 0) {
    const discovery = await harbor.refresh();
    if (!discovery.ok) {
      harbor.app.log.warn({ errors: discovery.errors }, 'Initial discovery incomplete');
    } else {
      harbor.app.log.info(
        { tools: harbor.registry.listEnabledTools().length },
        'Initial discovery complete',
      );
    }
  }

  if (process.env.HARBOR_DEMO_BOOTSTRAP === 'true') {
    const demo = await bootstrapDemoAccess(harbor.store, {
      username: process.env.HARBOR_OPERATOR_USER ?? 'admin',
      password: process.env.HARBOR_OPERATOR_PASSWORD ?? 'harbor-dev-change-me',
      keyLabel: 'demo',
    });
    harbor.app.log.warn(
      {
        clientKey: demo.clientKey,
        operator: demo.username,
      },
      'Demo bootstrap complete — client key printed once; change the operator password',
    );
  }

  const address = await harbor.app.listen({
    host: listen,
    port: config.port,
  });
  harbor.app.log.info({ address }, 'Harbor gateway listening');

  const shutdown = async (signal: string) => {
    harbor.app.log.info({ signal }, 'Shutting down');
    try {
      await harbor.shutdown();
      process.exit(0);
    } catch (error) {
      console.error(error);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
