#!/usr/bin/env node
/**
 * One-shot local operator bootstrap helper.
 * Prefer HARBOR_DEMO_BOOTSTRAP=true on gateway start for the full demo path.
 */
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const rl = createInterface({ input, output });
const username = (await rl.question('operator username: ')).trim();
const password = (await rl.question('operator password: ')).trim();
rl.close();

if (!username || !password) {
  console.error('username and password required');
  process.exit(1);
}

console.log(`
Set these env vars before starting the gateway (or use make gateway demo bootstrap):

  HARBOR_DEMO_BOOTSTRAP=true
  HARBOR_OPERATOR_USER=${username}
  HARBOR_OPERATOR_PASSWORD=${password}

The gateway will create the operator + a demo client key on startup and print the key once.
`);
