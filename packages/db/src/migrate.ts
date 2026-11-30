import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  const databaseUrl =
    process.env.DATABASE_URL ?? 'postgres://harbor:harbor@127.0.0.1:5433/harbor';
  const sql = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sql);

  const migrationsFolder = join(__dirname, '..', 'migrations');
  console.log(`Running migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  console.log('Migrations complete');
  await sql.end({ timeout: 5 });
}

main().catch((error: unknown) => {
  console.error('Migration failed', error);
  process.exit(1);
});
