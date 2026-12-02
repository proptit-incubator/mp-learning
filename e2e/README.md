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

## Locators

1. `getByRole` / `getByLabel` when the control is accessible
2. Existing `#id` attributes
3. `getByTestId` for stable, locale-independent hooks

Never select by CSS class or translated copy. State that a test checks (for example a certificate being valid) goes in
a `data-*` attribute such as `data-state`.

## MP Office on an empty database

`mp/office-loop.spec.ts` runs in CI like the learning journey: it switches MP Office on, assigns a course to a new employee, opens the office, learns the day's mission on the desk monitor without leaving the office, waits for the reward and checks the administrator's report. Rewards are paid by the jobs worker, so CI starts `apps/jobs` next to the API and dashboard; run it locally too (`node apps/jobs/dist/index.js` with the same `DATABASE_URL` and `REDIS_URL`). Sign-in allows only a few attempts per address within ten seconds, so the spec signs the employee in once and waits the window out if it is hit.

## MP Office spec on a seeded database

`mp/office.spec.ts` runs against a seeded development database instead of an empty `_e2e` one, so it is skipped unless `E2E_OFFICE_LESSON_PATHS` is set. It needs the API, the jobs worker and the dashboard running, MP Office switched on, and a learner (`E2E_OFFICE_EMAIL`, default `student@test.com`) who is an activated employee enrolled in the courses of the listed lessons, at least five of which are unlocked and not yet completed.

```bash
E2E_BASE_URL=http://localhost:5173 E2E_OFFICE_LESSON_PATHS=/courses/<courseId>/lessons/<lessonId>,… pnpm e2e mp/office.spec.ts
```

Set `E2E_OFFICE_SCREENSHOTS=<directory>` to keep a screenshot of each step.
