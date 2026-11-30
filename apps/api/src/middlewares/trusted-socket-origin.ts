import type { Context, Next } from 'hono';

import { ErrorCodes } from '@api/utils/errors';
import { resolveTrustedBrowserOriginForCors } from '@api/utils/origins';

/** Browsers send cookies with cross-site WebSocket handshakes, so the origin is checked here instead of by CORS. */
export async function trustedSocketOriginMiddleware(c: Context, next: Next) {
  const origin = c.req.header('origin');

  if (origin && !resolveTrustedBrowserOriginForCors(origin)) {
    return c.json({ success: false, error: 'Origin not allowed', code: ErrorCodes.UNAUTHORIZED }, 403);
  }

  await next();
}
