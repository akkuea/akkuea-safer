import { LONGEST_BODY } from './app.ts';
import { buildAssets } from './assets.ts';
import { readConfig } from './config.ts';
import { createService } from './service.ts';

const config = readConfig(process.env);
const server = Bun.serve({
  port: config.port,
  hostname: config.hostname,
  // Longer than the app waits for the network.
  idleTimeout: 60,
  maxRequestBodySize: 2 * LONGEST_BODY,
  fetch: createService(config, await buildAssets()),
});
console.log(`Safer reads ${config.network}. Open ${server.url.href}`);
