import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const here = fileURLToPath(new URL('.', import.meta.url));
const repository = path.resolve(here, '../..');
const portDefaults = { 'pg-port': 25432, 'redis-port': 26379, 'api-port': 23081, 'dashboard-port': 23082, 'deny-port': 23083 };
const targetSpecs = { catalog: 'learning-journey.spec.ts', recertification: 'recertification-journey.spec.ts', qa: 'learning-journey.spec.ts' };
const databaseName = 'mp_learning_e2e';
const username = 'mp_e2e';
const launcherVersion = '10.19.0';
const secret = () => randomBytes(32).toString('hex');
const origin = (port) => `http://127.0.0.1:${port}`;

const usage = `Windows MP Learning E2E fixture
Usage: node e2e/windows/run.mjs --pg-bin ABS_DIR --redis-server ABS_EXE --pnpm ABS_CJS_OR_EXE_OR_CMD [options]
  --dry-run       validate inputs and print the plan; no children, sockets or files
  --prepare       assemble a fresh fixture without starting or building anything
  --run           build installed dependencies, start owned services and run Edge tests
  --redis-cli ABS_EXE  optional Redis PING check
  --targets catalog,recertification,qa (default catalog,recertification)
  --pg-port 25432 --redis-port 26379 --api-port 23081 --dashboard-port 23082 --deny-port 23083
  --help | --version
Exactly one mode is required. All ports must be distinct integers in 20000..59999.
Use an explicit Node 24.22.x executable; no downloads or dependency installation.`;

export function parseOptions(args) {
  const flags = new Set(['--dry-run', '--prepare', '--run']);
  const values = new Set(['--pg-bin', '--redis-server', '--redis-cli', '--pnpm', '--targets', ...Object.keys(portDefaults).map((key) => `--${key}`)]);
  const options = {};
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (Object.hasOwn(options, flag)) throw new Error(`Repeated option ${flag}`);
    if (flags.has(flag)) {
      options[flag] = true;
    } else if (values.has(flag)) {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);

      options[flag] = value;
    } else {
      throw new Error(`Unknown option ${flag}`);
    }
  }
  const modes = [...flags].filter((flag) => options[flag]);
  if (modes.length !== 1) throw new Error('Select exactly one of --dry-run, --prepare or --run');

  for (const flag of ['--pg-bin', '--redis-server', '--pnpm']) {
    if (!options[flag]) throw new Error(`Required option ${flag}`);
  }
  const ports = Object.fromEntries(Object.entries(portDefaults).map(([key, fallback]) => {
    const value = options[`--${key}`] ?? String(fallback);
    if (!/^\d{5}$/.test(value) || Number(value) < 20000 || Number(value) > 59999) throw new Error(`Invalid --${key}`);

    return [key, Number(value)];
  }));
  if (new Set(Object.values(ports)).size !== Object.keys(ports).length) throw new Error('Ports must be distinct');

  const targets = (options['--targets'] ?? 'catalog,recertification').split(',');
  if (!targets.every((target) => Object.hasOwn(targetSpecs, target)) || new Set(targets).size !== targets.length) {
    throw new Error('Targets must be unique names from catalog, recertification, qa');
  }

  return { mode: modes[0], pgBin: options['--pg-bin'], redisServer: options['--redis-server'], redisCli: options['--redis-cli'], pnpm: options['--pnpm'], ports, targets, specs: [...new Set(targets.map((target) => targetSpecs[target]))] };
}

function checkedPath(value, extensions, type = 'file') {
  if (!path.isAbsolute(value) || /[\r\n"%&|<>^!]/.test(value) || value.startsWith('\\\\')) throw new Error(`Expected a local absolute ${type} path without shell metacharacters`);

  const resolved = fs.realpathSync(value);
  if (/[\r\n"%&|<>^!]/.test(resolved) || resolved.startsWith('\\\\')) throw new Error('Tool path resolves outside supported local path syntax');

  const stats = fs.statSync(resolved);
  if (type === 'directory' ? !stats.isDirectory() : !stats.isFile() || !extensions.includes(path.extname(resolved).toLowerCase())) {
    throw new Error(`Invalid ${type}: ${value}`);
  }

  return resolved;
}

export function validateTools(options) {
  const pgBin = checkedPath(options.pgBin, [], 'directory');
  const pg = Object.fromEntries(['initdb', 'pg_ctl', 'psql', 'postgres'].map((name) => [name, checkedPath(path.join(pgBin, `${name}.exe`), ['.exe'])]));
  return { pg, redisServer: checkedPath(options.redisServer, ['.exe']), redisCli: options.redisCli ? checkedPath(options.redisCli, ['.exe']) : undefined, pnpm: checkedPath(options.pnpm, ['.cjs', '.exe', '.cmd']), node: checkedPath(process.execPath, ['.exe']) };
}

export function fixtureEnvironment(root, ports, node, system = process.env, secrets = { pg: secret(), redis: secret(), server: secret(), auth: secret() }) {
  const env = {};
  const allowed = ['SystemRoot', 'WINDIR', 'ComSpec', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'ProgramData', 'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS'];
  for (const name of allowed) {
    const actual = Object.keys(system).find((key) => key.toLowerCase() === name.toLowerCase());
    if (actual && system[actual]) env[name] = system[actual];
  }
  if (!env.SystemRoot || !env.ComSpec) throw new Error('SystemRoot and ComSpec are required Windows tool variables');

  const api = origin(ports['api-port']);
  const dashboard = origin(ports['dashboard-port']);
  const databaseUrl = `postgresql://${username}:${secrets.pg}@127.0.0.1:${ports['pg-port']}/${databaseName}`;
  const home = path.join(root, 'home');
  const temp = path.join(root, 'tmp');
  return {
    ...env,
    PATH: [path.join(root, 'bin'), path.dirname(node), path.join(env.SystemRoot, 'System32'), env.SystemRoot].join(path.delimiter),
    PATHEXT: '.COM;.EXE;.BAT;.CMD',
    USERPROFILE: home,
    HOME: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    TEMP: temp,
    TMP: temp,
    npm_config_userconfig: path.join(root, 'empty.npmrc'),
    npm_config_globalconfig: path.join(root, 'empty.npmrc'),
    npm_config_offline: 'true',
    npm_config_manage_package_manager_versions: 'false',
    COREPACK_ENABLE_NETWORK: '0',
    COREPACK_ENABLE_AUTO_PIN: '0',
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    PLAYWRIGHT_BROWSERS_PATH: path.join(root, 'browsers'),
    DOTENV_CONFIG_PATH: path.join(root, '.env'),
    NODE_OPTIONS: `--import=${pathToFileURL(path.join(here, 'preload.mjs')).href}`,
    MP_WINDOWS_FIXTURE_ROOT: root,
    MP_WINDOWS_FIXTURE_PORTS: Object.values(ports).join(','),
    DATABASE_URL: databaseUrl,
    E2E_DATABASE_URL: databaseUrl,
    REDIS_URL: `redis://:${secrets.redis}@127.0.0.1:${ports['redis-port']}`,
    E2E_BASE_URL: dashboard,
    E2E_ADMIN_EMAIL: 'admin@e2e.test',
    LMS_ALLOWED_EMAILS: 'admin@e2e.test',
    PRIVATE_SERVER_KEY: secrets.server,
    BETTER_AUTH_SECRET: secrets.auth,
    PUBLIC_IS_SELFHOSTED: 'true',
    PUBLIC_SERVER_URL: api,
    PRIVATE_SERVER_URL: api,
    DASHBOARD_ORIGIN: dashboard,
    TRUSTED_ORIGINS: dashboard,
    ORIGIN: dashboard,
    HOST: '127.0.0.1',
    PLATFORM_TEMPLATES_ORG_ID: '',
    CLOUDFLARE_BUCKET_DOMAIN: `${dashboard}/fixture-assets`,
    CLOUDFLARE_IMAGE_BUCKET_DOMAIN: `${dashboard}/fixture-assets`,
    NODE_ENV: 'production'
  };
}

function linkDirectory(source, destination) {
  fs.symlinkSync(fs.realpathSync(source), destination, 'junction');
}

export function pnpmShim(node, pnpm) {
  const command = path.extname(pnpm).toLowerCase() === '.cjs' ? `"${node}" "${pnpm}"` : `"${pnpm}"`;
  return `@echo off\r\n${command} %*\r\nexit /b %errorlevel%\r\n`;
}

function playwrightConfig(root, ports, specs) {
  const browserPorts = [ports['dashboard-port'], ports['api-port']];
  const args = [
    `--proxy-server=${origin(ports['deny-port'])}`,
    `--proxy-bypass-list=<-loopback>;${browserPorts.map((port) => `127.0.0.1:${port}`).join(';')}`,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'
  ];
  return `import { defineConfig, devices } from '@playwright/test';\nexport default defineConfig({\n  testDir: ${JSON.stringify(path.join(repository, 'e2e', 'mp'))},\n  testMatch: ${JSON.stringify(specs.map((spec) => `**/${spec}`))},\n  fullyParallel: false, forbidOnly: true, retries: 0, workers: 1, timeout: 90000, expect: { timeout: 20000 },\n  reporter: [['list'], ['html', { open: 'never', outputFolder: ${JSON.stringify(path.join(root, 'playwright-report'))} }]],\n  outputDir: ${JSON.stringify(path.join(root, 'test-results'))},\n  use: { ...devices['Desktop Chrome'], channel: 'msedge', headless: true, locale: 'vi-VN',\n    baseURL: ${JSON.stringify(origin(ports['dashboard-port']))}, screenshot: 'only-on-failure', trace: 'retain-on-failure',\n    launchOptions: { args: ${JSON.stringify(args)} } }\n});\n`;
}

export function assembleFixture(root, options, tools, source = repository) {
  const env = fixtureEnvironment(root, options.ports, tools.node);
  for (const directory of [env.APPDATA, env.LOCALAPPDATA, env.TEMP, 'bin', 'redis', 'logs', 'node_modules', 'apps/dashboard']) {
    fs.mkdirSync(path.resolve(root, directory), { recursive: true });
  }
  fs.writeFileSync(env.DOTENV_CONFIG_PATH, '', { flag: 'wx' });
  fs.writeFileSync(env.npm_config_userconfig, '', { flag: 'wx' });
  fs.writeFileSync(path.join(root, 'bin', 'pnpm.cmd'), pnpmShim(tools.node, tools.pnpm), { flag: 'wx' });
  const pgPassword = new URL(env.DATABASE_URL).password;
  const redisPassword = new URL(env.REDIS_URL).password;
  fs.writeFileSync(path.join(root, 'pg-password.txt'), `${pgPassword}\n`, { flag: 'wx' });
  fs.writeFileSync(path.join(root, 'redis', 'redis.conf'), `bind 127.0.0.1\nport ${options.ports['redis-port']}\nprotected-mode yes\ndaemonize no\nsave ""\nappendonly no\ndir .\nrequirepass ${redisPassword}\n`, { flag: 'wx' });

  const dashboard = path.join(root, 'apps', 'dashboard');
  const dashboardSource = path.join(source, 'apps', 'dashboard');
  const sourceEntries = ['src', 'static', 'package.json', 'server.js', 'svelte.config.js', 'vite.config.ts', 'postcss.config.js', 'tsconfig.json'];
  for (const entry of sourceEntries) {
    fs.cpSync(path.join(dashboardSource, entry), path.join(dashboard, entry), { recursive: true, filter: (file) => {
      if (/^\.env(?:\.|$)/i.test(path.basename(file))) return false;
      if (fs.lstatSync(file).isSymbolicLink()) throw new Error(`Unexpected link in dashboard fixture source: ${file}`);

      return true;
    } });
  }
  const dependencies = path.join(dashboard, 'node_modules');
  fs.mkdirSync(dependencies);
  for (const entry of fs.readdirSync(path.join(dashboardSource, 'node_modules'), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;

    const dependency = path.join(dashboardSource, 'node_modules', entry.name);
    if (fs.statSync(dependency).isDirectory()) linkDirectory(dependency, path.join(dependencies, entry.name));
  }
  linkDirectory(path.join(source, 'packages'), path.join(root, 'packages'));
  linkDirectory(path.join(source, 'node_modules', '@playwright'), path.join(root, 'node_modules', '@playwright'));
  fs.writeFileSync(path.join(dashboard, 'vite.fixture.config.ts'), `import config from './vite.config';\nexport default (options) => ({ ...config(options), envDir: ${JSON.stringify(dashboard)}, cacheDir: ${JSON.stringify(path.join(root, 'vite-cache'))} });\n`);
  fs.writeFileSync(path.join(root, 'playwright.config.mjs'), playwrightConfig(root, options.ports, options.specs));
  return { root, dashboard, env, pgPassword, redisPassword };
}

export function listenerRows(output, port) {
  return output.split(/\r?\n/).map((line) => line.trim().split(/\s+/)).filter((columns) => columns[0] === 'TCP' && columns[1]?.endsWith(`:${port}`) && columns[2]?.endsWith(':0') && /^\d+$/.test(columns.at(-1))).map((columns) => ({ address: columns[1], pid: Number(columns.at(-1)) }));
}

export function assertOwnedListener(rows, port, pid) {
  if (rows.length === 0) return false;
  if (rows.length !== 1 || rows[0].address !== `127.0.0.1:${port}` || rows[0].pid !== pid) throw new Error(`Port ${port} is not exclusively owned by the expected loopback process`);

  return true;
}

async function reservePorts(ports) {
  const reservations = [];
  try {
    for (const port of ports) {
      const server = net.createServer();
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen({ host: '127.0.0.1', port, exclusive: true }, resolve);
      });
      reservations.push(server);
    }
  } finally {
    await Promise.all(reservations.map((server) => new Promise((resolve) => server.close(resolve))));
  }
}

function runCaptured(file, args, env, cwd, timeout = 15000) {
  const result = spawnSync(file, args, { cwd, env, encoding: 'utf8', timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${path.basename(file)} failed: ${result.error?.message ?? `exit ${result.status}`}`);

  return result.stdout.trim();
}

function pnpmCommand(fixture, args) {
  const shim = path.join(fixture.root, 'bin', 'pnpm.cmd');
  const command = `""${shim}" ${args.map((arg) => `"${arg}"`).join(' ')}"`;
  return [fixture.env.ComSpec, ['/d', '/s', '/c', command], { windowsVerbatimArguments: true }];
}

function startChild(label, file, args, fixture, env, cwd, extra = {}) {
  const log = fs.openSync(path.join(fixture.root, 'logs', `${label}.log`), 'a');
  let child;
  try {
    child = spawn(file, args, { cwd, env, stdio: ['ignore', log, log], windowsHide: true, ...extra });
  } finally {
    fs.closeSync(log);
  }
  const completed = new Promise((resolve) => {
    child.once('error', (error) => resolve({ error }));
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  return { label, child, completed };
}

async function finishCommand(processHandle) {
  const result = await processHandle.completed;
  if (result.error || result.code !== 0) throw new Error(`${processHandle.label} failed (${result.error?.message ?? result.code ?? result.signal}); see its fixture log`);
}

function isRunning(handle) {
  return !!handle.child.pid && handle.child.exitCode === null && handle.child.signalCode === null;
}

async function stopChild(handle) {
  if (!isRunning(handle)) return;

  handle.child.kill();
  await Promise.race([handle.completed, delay(10000).then(() => { if (isRunning(handle)) throw new Error(`Could not stop owned ${handle.label} child`); })]);
}

async function waitForOwner(handle, port, fixture, checkInterrupted) {
  const netstat = path.join(fixture.env.SystemRoot, 'System32', 'netstat.exe');
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    checkInterrupted();
    if (!isRunning(handle)) throw new Error(`${handle.label} exited before listening; see its fixture log`);

    const output = runCaptured(netstat, ['-ano', '-p', 'TCP'], fixture.env, fixture.root);
    if (assertOwnedListener(listenerRows(output, port), port, handle.child.pid)) return;

    await delay(500);
  }
  throw new Error(`${handle.label} did not acquire loopback port ${port}`);
}

async function waitForHealth(url, check, checkInterrupted) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    checkInterrupted();
    try {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(2000) });
      if (await check(response)) return;
    } catch {
      // A just-started HTTP listener can reject requests before it becomes ready.
    }
    await delay(1000);
  }
  throw new Error(`Readiness failed for ${url}`);
}

async function executeRun(fixture, options, tools) {
  const { root, dashboard, env } = fixture;
  const ports = options.ports;
  const owned = [];
  let denyProxy;
  let postgresHandle;
  let interrupted = false;
  const markInterrupted = () => { interrupted = true; };
  const checkInterrupted = () => { if (interrupted) throw new Error('Windows E2E interrupted'); };
  process.on('SIGINT', markInterrupted);
  process.on('SIGTERM', markInterrupted);
  const command = async (label, file, args, cwd = root, childEnv = env, extra) => {
    checkInterrupted();
    await finishCommand(startChild(label, file, args, fixture, childEnv, cwd, extra));
    checkInterrupted();
  };
  const start = (label, file, args, cwd, childEnv = env) => {
    checkInterrupted();
    const handle = startChild(label, file, args, fixture, childEnv, cwd);
    owned.push(handle);
    return handle;
  };
  const pnpm = async (label, args) => {
    const [file, commandArgs, extra] = pnpmCommand(fixture, args);
    await command(label, file, commandArgs, repository, env, extra);
  };
  try {
    const versions = Object.values(tools.pg).map((file) => runCaptured(file, ['--version'], env, root).match(/\b16\.\d+\b/)?.[0]);
    if (!versions[0] || versions.some((version) => version !== versions[0])) throw new Error('All four PostgreSQL tools must be the same PostgreSQL 16 release');

    runCaptured(tools.redisServer, ['--version'], env, root);
    const [pnpmFile, pnpmArgs, pnpmExtra] = pnpmCommand(fixture, ['--version']);
    const versionResult = spawnSync(pnpmFile, pnpmArgs, { cwd: repository, env, encoding: 'utf8', windowsHide: true, timeout: 15000, ...pnpmExtra });
    if (versionResult.error || versionResult.status !== 0 || versionResult.stdout.trim() !== launcherVersion) throw new Error(`Supplied pnpm must already be version ${launcherVersion}`);

    await reservePorts(Object.values(ports));
    await pnpm('build-api-dependencies', ['--filter', '@cio/api^...', 'build']);
    await pnpm('build-api', ['--filter', '@cio/api', 'build']);
    await pnpm('build-dashboard-dependencies', ['--filter', '@cio/dashboard^...', 'build']);
    await command('build-dashboard', tools.node, [path.join(dashboard, 'node_modules/vite/bin/vite.js'), 'build', '--config', 'vite.fixture.config.ts'], dashboard);
    await reservePorts(Object.values(ports));

    const data = path.join(root, 'pg-data');
    await command('initdb', tools.pg.initdb, ['-D', data, '-U', username, '--pwfile', path.join(root, 'pg-password.txt'), '--encoding=UTF8', '--locale=C', '--auth=scram-sha-256']);
    postgresHandle = start('postgres', tools.pg.postgres, ['-D', data, '-h', '127.0.0.1', '-p', String(ports['pg-port'])], root);
    await waitForOwner(postgresHandle, ports['pg-port'], fixture, checkInterrupted);
    const pgEnv = { ...env, PGPASSWORD: fixture.pgPassword, PGPASSFILE: path.join(root, 'no-pgpass') };
    const psql = ['-X', '-w', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', String(ports['pg-port']), '-U', username, '-d', 'postgres'];
    await command('create-db', tools.pg.psql, [...psql, '-c', `CREATE DATABASE ${databaseName}`, '-c', 'CREATE ROLE authenticated', '-c', 'CREATE ROLE anon'], root, pgEnv);
    const dbDir = path.join(repository, 'packages/db');
    await command('migrate', tools.node, [path.join(dbDir, 'node_modules/drizzle-kit/bin.cjs'), 'migrate', '--config', 'drizzle.config.ts'], dbDir);
    await command('seed-reference-data', tools.node, [path.join(dbDir, 'dist/scripts/seed.js'), '--roles', '--submissions', '--question-types'], dbDir);

    const redisHandle = start('redis', tools.redisServer, [path.join(root, 'redis/redis.conf')], path.join(root, 'redis'));
    await waitForOwner(redisHandle, ports['redis-port'], fixture, checkInterrupted);
    if (tools.redisCli) {
      const response = runCaptured(tools.redisCli, ['-h', '127.0.0.1', '-p', String(ports['redis-port']), 'PING'], { ...env, REDISCLI_AUTH: fixture.redisPassword }, root);
      if (response !== 'PONG') throw new Error('Owned Redis did not return PONG');
    }
    const apiHandle = start('api', tools.node, [path.join(here, 'api.mjs')], root, { ...env, NODE_ENV: 'test', PORT: String(ports['api-port']) });
    await waitForOwner(apiHandle, ports['api-port'], fixture, checkInterrupted);
    await waitForHealth(`${origin(ports['api-port'])}/health`, async (response) => {
      if (!response.ok) return false;

      const body = await response.json();
      return body.database === 'ok' && body.redis === 'ok';
    }, checkInterrupted);
    const dashboardHandle = start('dashboard', tools.node, [path.join(dashboard, 'server.js')], dashboard, { ...env, PORT: String(ports['dashboard-port']) });
    await waitForOwner(dashboardHandle, ports['dashboard-port'], fixture, checkInterrupted);
    await waitForHealth(`${origin(ports['dashboard-port'])}/login`, (response) => response.ok, checkInterrupted);

    denyProxy = http.createServer((_request, response) => { response.writeHead(403); response.end(); });
    denyProxy.on('connect', (_request, socket) => socket.destroy());
    denyProxy.on('upgrade', (_request, socket) => socket.destroy());
    await new Promise((resolve, reject) => {
      denyProxy.once('error', reject);
      denyProxy.listen({ host: '127.0.0.1', port: ports['deny-port'], exclusive: true }, resolve);
    });
    await command('playwright', tools.node, [path.join(repository, 'node_modules/@playwright/test/cli.js'), 'test', '--config', path.join(root, 'playwright.config.mjs')]);
    console.log('Selected Edge E2E tests passed.');
  } finally {
    const failures = [];
    if (denyProxy?.listening) {
      denyProxy.closeAllConnections();
      await new Promise((resolve) => denyProxy.close(resolve));
    }
    for (const handle of owned.reverse()) {
      try {
        if (handle === postgresHandle && isRunning(handle)) {
          const data = path.join(root, 'pg-data');
          const pidFile = path.join(data, 'postmaster.pid');
          if (fs.existsSync(pidFile) && Number(fs.readFileSync(pidFile, 'utf8').split(/\r?\n/)[0]) === handle.child.pid) {
            runCaptured(tools.pg.pg_ctl, ['stop', '-D', data, '-m', 'fast', '-w', '-t', '15'], env, root, 20000);
          }
        }
      } catch (error) {
        failures.push(error.message);
      } finally {
        try { await stopChild(handle); } catch (error) { failures.push(error.message); }
      }
    }
    process.off('SIGINT', markInterrupted);
    process.off('SIGTERM', markInterrupted);
    if (failures.length) throw new Error(`Fixture cleanup failed: ${failures.join('; ')}`);
  }
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  if (args.length === 1 && args[0] === '--version') { console.log('Windows E2E fixture runner 1 (no tests executed)'); return; }

  if (process.platform !== 'win32' || !/^24\.22\.\d+$/.test(process.versions.node)) throw new Error('Use Windows Node 24.22.x');

  const options = parseOptions(args);
  const tools = validateTools(options);
  for (const spec of options.specs) {
    if (!fs.statSync(path.join(repository, 'e2e/mp', spec)).isFile()) throw new Error(`Missing test ${spec}`);
  }
  console.log(JSON.stringify({ mode: options.mode, repository, node: tools.node, pg: tools.pg, redisServer: tools.redisServer, redisCli: tools.redisCli ?? '(API health check)', pnpm: tools.pnpm, ports: options.ports, specs: options.specs, browser: 'headless msedge, vi-VN' }, null, 2));
  if (options.mode === '--dry-run') { console.log('Dry run only: no children, port checks, files or tests executed.'); return; }

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-learning-e2e-'));
  console.log(`Fixture directory: ${root}`);
  const fixture = assembleFixture(root, options, tools);
  if (options.mode === '--prepare') { console.log('Fixture assembled. No builds, services, port checks or browser tests executed.'); return; }

  await executeRun(fixture, options, tools);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
