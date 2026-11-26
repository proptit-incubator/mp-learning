import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const apiDir = fileURLToPath(new URL('../../apps/api/', import.meta.url));
const requireApi = createRequire(path.join(apiDir, 'package.json'));
const port = Number(process.env.PORT);
if (!process.env.MP_WINDOWS_FIXTURE_ROOT || !process.env.MP_WINDOWS_FIXTURE_PORTS?.split(',').includes(String(port))) {
  throw new Error('Start this API through the Windows E2E runner');
}

const fromDist = (file) => import(pathToFileURL(path.join(apiDir, 'dist', file)).href);
await fromDist('instrument.js');
const { app } = await fromDist('app.js');
const { attachWebSockets } = await fromDist('utils/websocket.js');
const { configureOpenAPI } = await fromDist('utils/openapi/index.js');
const { preloadVerifiedCustomDomainOriginsRegistry } = await fromDist('utils/origins.js');
const { registerProcessErrorGuards } = await fromDist('process-error-guards.js');
const { connectRedis, redis } = await import(pathToFileURL(requireApi.resolve('@cio/core/utils/redis/redis')).href);
const { serve } = requireApi('@hono/node-server');

registerProcessErrorGuards();
configureOpenAPI(app);
await connectRedis();
if (!redis.isReady) throw new Error('Redis must be ready before starting the E2E API');

await preloadVerifiedCustomDomainOriginsRegistry();
const server = serve({ fetch: app.fetch, port, hostname: '127.0.0.1' });
attachWebSockets(app, server);
