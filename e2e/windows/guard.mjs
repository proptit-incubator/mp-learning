import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';

export function assertLoopbackConnection(args, ports) {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const [first, second] = normalized;
  const options = typeof first === 'object' && first !== null ? first : { port: first, host: second };
  if (options.path || options.host !== '127.0.0.1' || !ports.has(Number(options.port))) {
    throw new Error('Windows E2E blocked a connection outside its assigned loopback endpoints');
  }
}

export function assertFixtureEnvFile(file, fixtureRoot, cwd = process.cwd()) {
  const filename = file instanceof URL ? fileURLToPath(file) : Buffer.isBuffer(file) ? file.toString() : file;
  if (typeof filename !== 'string' || !/^\.env(?:\.|$)/i.test(path.basename(filename))) return;

  const resolved = path.resolve(cwd, filename).toLowerCase();
  const root = path.resolve(fixtureRoot).toLowerCase();
  const dashboard = path.join(root, 'apps', 'dashboard');
  if (resolved !== path.join(root, '.env') && path.dirname(resolved) !== dashboard) {
    throw new Error('Windows E2E blocked access to a non-fixture dotenv file');
  }
}

export function installGuard(fixtureRoot, allowedPorts) {
  const ports = new Set(allowedPorts);
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    assertLoopbackConnection(args, ports);
    return connect.apply(this, args);
  };

  for (const method of ['readFile', 'readFileSync', 'open', 'openSync', 'createReadStream']) {
    const original = fs[method];
    fs[method] = function (file, ...args) {
      assertFixtureEnvFile(file, fixtureRoot);
      return original.call(this, file, ...args);
    };
  }
  for (const method of ['readFile', 'open']) {
    const original = fs.promises[method];
    fs.promises[method] = function (file, ...args) {
      assertFixtureEnvFile(file, fixtureRoot);
      return original.call(this, file, ...args);
    };
  }
  syncBuiltinESMExports();
}

