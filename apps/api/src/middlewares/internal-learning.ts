import type { MiddlewareHandler } from 'hono';

const AUTH_ENDPOINTS = [
  'get-session',
  'sign-in/email',
  'sign-in/social',
  'callback/google',
  'sign-out',
  'sign-up/email',
  'request-password-reset',
  'reset-password(?:/[^/]+)?',
  'change-password',
  'change-email',
  'update-user',
  'send-verification-email',
  'verify-email',
  'login-link',
  'list-sessions',
  'revoke-session',
  'revoke-sessions',
  'revoke-other-sessions'
];

const LEARNING_PATH_COURSE_DETAILS_PATH = /^\/learning-paths\/[^/]+\/progress\/[^/]+\/courses\/?$/;
const LEARNING_PATH_TEAM_ACTIONS_PATH = /^\/learning-paths\/team-actions\/?$/;

const ALLOWED_PATHS = [
  /^\/(?:docs|health)?$/,
  /^\/session\/?$/,
  /^\/coach\/(studio|turn|transcribe)\/?$/,
  new RegExp(`^/api/auth/(?:${AUTH_ENDPOINTS.join('|')})/?$`),
  /^\/(account|employees|course|certificate|hls|transcripts|media|jobs|mail|organization|dash|community|report|internal|agent|practice|skills)(\/|$)/,
  /^\/learning-paths(?:\/(?:mine|evaluations-mine|team|courses|roles|role-targets|practice-scenarios|[^/]+\/(?:assign|progress|progress-export|role-rules|lifecycle|evaluation|reminders|(?:qa|deadline)\/[^/]+)))?\/?$/,
  LEARNING_PATH_COURSE_DETAILS_PATH,
  LEARNING_PATH_TEAM_ACTIONS_PATH,
  /^\/public-api\/v1(\/|$)/,
  /^\/invite\/organization\/pending\/?$/,
  /^\/admin\/queues(\/|$)/
];

const RETIRED_PATHS = [
  /^\/course\/(slug\/|[^/]+\/payment-request(?:\/|$))/,
  /^\/course\/[^/]+\/invites(?:\/|$)/,
  /^\/public-api\/v1\/courses\/[^/]+\/invites(?:\/|$)/,
  /^\/public-api\/v1\/organization\/landing-page(\/|$)/,
  /^\/account\/(workspaces|usage|invites)(\/|$)/,
  /^\/organization\/(courses|tags)\/public\/?$/,
  /^\/organization\/(join|plan|plans|setup|early-adopter|team\/invite|link-invite)(\/|$)/,
  /^\/organization\/(sso|token-auth|widgets)(\/|$)/,
  /^\/dash\/track(\/|$)/,
  /^\/agent\/credits\/purchase(\/|$)/
];

/**
 * MP Learning serves only the routes listed here. Anything else, including routes that upstream ClassroomIO adds
 * later, answers 404 until it is reviewed and added.
 */
export function isServedPath(method: string, pathname: string): boolean {
  if (/^\/course\/[^/]+\/quick-reference\/favorite(?:\/|$)/.test(pathname)) {
    return method === 'PUT' && /^\/course\/[^/]+\/quick-reference\/favorite\/?$/.test(pathname);
  }

  if (/^\/organization\/training-collections(?:\/|$)/.test(pathname)) {
    return (
      (method === 'GET' && /^\/organization\/training-collections(?:\/(?:author|courses))?\/?$/.test(pathname)) ||
      (method === 'POST' && /^\/organization\/training-collections\/author\/?$/.test(pathname)) ||
      (method === 'PUT' && /^\/organization\/training-collections\/author\/[^/]+\/?$/.test(pathname)) ||
      (method === 'PUT' && /^\/organization\/training-collections\/[^/]+\/saved\/?$/.test(pathname))
    );
  }

  if (!ALLOWED_PATHS.some((pattern) => pattern.test(pathname))) return false;
  if (RETIRED_PATHS.some((pattern) => pattern.test(pathname))) return false;
  if (LEARNING_PATH_COURSE_DETAILS_PATH.test(pathname) && method !== 'GET') return false;
  if (LEARNING_PATH_TEAM_ACTIONS_PATH.test(pathname) && method !== 'GET') return false;

  const organizationCreation = /^\/organization\/?$/.test(pathname) && ['POST', 'DELETE'].includes(method);
  const teamMembershipChange =
    /^\/organization\/team\/[^/]+\/?$/.test(pathname) && ['PATCH', 'DELETE'].includes(method);

  return !organizationCreation && !teamMembershipChange;
}

export const internalLearning: MiddlewareHandler = async (context, next) => {
  if (!isServedPath(context.req.method, context.req.path)) {
    return context.json({ success: false, error: 'Not found' }, 404);
  }

  await next();
};
