# End-to-end tests

Playwright specs in `e2e/mp/` walk the paths MP Learning cannot break: an employee is created, activates their
account, signs in with their employee code, finishes an assigned course, and the certificate shows up in the register,
on its public verification page and in the training report.

## Running

The specs need a running API and dashboard on an empty database whose name ends in `_e2e`. CI starts both from the
build output (see the `e2e` job in `.github/workflows/ci.yml`). Locally:

```bash
createdb mp_learning_e2e
DATABASE_URL=postgresql://…/mp_learning_e2e pnpm --filter @cio/db db:setup
# start the API with LMS_ALLOWED_EMAILS=admin@e2e.test and the dashboard pointing at it
E2E_BASE_URL=http://localhost:3092 E2E_DATABASE_URL=postgresql://…/mp_learning_e2e pnpm e2e
```

The first run signs `admin@e2e.test` up, which creates the organization. Steps a person would do by email, verifying
the administrator and issuing an activation link, go straight to the database through `e2e/helpers/mp.ts`.

Start the built dashboard with `node server.js` from `apps/dashboard`; the standalone `node build` command
does not install the practice WebSocket proxy. The main CI journey runs the API in test mode because one
synthetic actor sends requests much faster than an ordinary user.

### Synthetic voice smoke

The CI voice step starts a second API on an isolated loopback `_e2e` database with
`NODE_ENV=test MP_E2E_VOICE_SMOKE=1 node --import ../../e2e/helpers/synthetic-voice-provider.mjs dist/index.js`.
Set the dashboard's `PRIVATE_SERVER_URL` to that API and run `MP_E2E_VOICE_SMOKE=1 pnpm e2e voice-practice.spec.ts`.
The browser uses Chromium's synthetic microphone and the real app WebSocket; the loader replaces speech,
model and recording providers. It is not a check of live provider credentials or audio quality.
This scenario rehearses a new telesales employee's first training cycle on a 390 px viewport: activation,
role-based assignment, an initial skill gap, the required lesson, microphone recovery and call reconnect,
then a manager's skill review and separate QA sign-off. The learner and L&D must both see the final result.

## Locators

1. `getByRole` / `getByLabel` when the control is accessible
2. Existing `#id` attributes
3. `getByTestId` for stable, locale-independent hooks

Never select by CSS class or translated copy. State that a test checks (for example a certificate being valid) goes in
a `data-*` attribute such as `data-state`.
