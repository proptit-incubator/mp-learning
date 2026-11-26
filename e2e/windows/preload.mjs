import { installGuard } from './guard.mjs';

const root = process.env.MP_WINDOWS_FIXTURE_ROOT;
const ports = (process.env.MP_WINDOWS_FIXTURE_PORTS ?? '').split(',').map(Number);
if (!root || ports.length !== 5 || new Set(ports).size !== 5 || ports.some((port) => !Number.isInteger(port) || port < 20000 || port > 59999)) {
  throw new Error('Invalid Windows E2E guard configuration');
}

installGuard(root, ports);
