# Synthetic onboarding pilot reviewer guide

## Run on an authorized disposable Linux preview

The fixture is off by default (`MP_ONBOARDING_PILOT` must equal `1`). Use only a runner-owned, isolated Linux preview with a dedicated, initialized `mp_onboarding_pilot_e2e` database, synthetic accounts and its own Redis. The API and dashboard must already be running from this revision with the MP Learning self-hosted E2E configuration (`LMS_ALLOWED_EMAILS=admin@e2e.test`, matching trusted origins and private server key). Disable external egress and real delivery/provider integrations on the runner and services. Do not reuse a working, customer or shared environment.

For example, with the four services already configured on the following distinct loopback ports, set the test environment from the repository root. Substitute only disposable fixture credentials for the placeholders; never copy an existing environment secret. Do not enable shell tracing.

```bash
export E2E_BASE_URL=http://127.0.0.1:43082
export PRIVATE_SERVER_URL=http://127.0.0.1:43081
export PUBLIC_SERVER_URL="$PRIVATE_SERVER_URL"
export DASHBOARD_ORIGIN="$E2E_BASE_URL"
export E2E_DATABASE_URL='postgresql://<fixture-user>:<fixture-password>@127.0.0.1:45432/mp_onboarding_pilot_e2e'
export DATABASE_URL="$E2E_DATABASE_URL"
unset PGBOUNCER_DATABASE_URL
export REDIS_URL=redis://127.0.0.1:46379/0
export E2E_ADMIN_EMAIL=admin@e2e.test
export MP_PILOT_SENTINEL=/absolute/runner-owned/onboarding-pilot.json
```

The authorized runner owner creates the sentinel at that absolute path only after confirming the actual services, database and synthetic identity belong to this disposable preview. For the example above, its exact JSON is:

```json
{
  "kind": "mp-onboarding-pilot-disposable-seeded-v1",
  "adminEmail": "admin@e2e.test",
  "dashboard": "http://127.0.0.1:43082",
  "api": "http://127.0.0.1:43081",
  "database": "postgresql://127.0.0.1:45432/mp_onboarding_pilot_e2e",
  "redis": "redis://127.0.0.1:46379/0"
}
```

Keep the sentinel outside the checkout and free of credentials. The fixture checks the marker, endpoints, synthetic administrator, Playwright base URL and the database name with a read-only `SELECT` before signing in or creating records. Browser HTTP requests are limited to the two loopback origins and service workers are blocked. The runner's isolation is still required for service-side traffic.

To enable just this fixture on the prepared Linux runner, enter a fresh synthetic password of at least 12 characters that meets the app's password policy:

```bash
read -rsp 'Synthetic pilot password: ' MP_PILOT_PASSWORD; printf '\n'
export MP_PILOT_PASSWORD
MP_ONBOARDING_PILOT=1 pnpm e2e onboarding-pilot.spec.ts --grep 'seed two demo onboarding journeys and inspect essential surfaces$' --retries=0
unset MP_PILOT_PASSWORD
```

Successful completion prints the random demo suffix and four employee codes only. Keep the synthetic password privately for manual review. The fixture leaves its demo records in the disposable database for review; discard that preview when finished.

## Review the seeded journeys

Sign in at `/login` using the printed employee code and the synthetic password. Use a separate browser session for each actor within the isolated preview. Filter the `[DEMO]` titles by the printed suffix.

| Actor code | Start page | Expected evidence after a successful run |
| --- | --- | --- |
| `DEMO-LND-<suffix>` | `/lms/employees` → Learning paths | Two onboarding paths with one published required course each; assignment and progress reports for both learners. |
| `DEMO-MGR-<suffix>` | `/lms/skills/team` → Team learning paths | CSKH direct-report progress and required-course details; no access to the unrelated telesales employee's report. |
| `DEMO-CSKH-<suffix>` | `/lms/mylearning` | Completed CSKH complaint-handling lesson and passing knowledge check, no deadline. The course has a published quick reference; `/lms/training-record` shows dated coursework completion. |
| `DEMO-SALE-<suffix>` | `/lms/mylearning` | Assigned, unfinished telesales objection-handling course and knowledge check, with a seven-day deadline from seeding. No CSKH path or access to its quick reference. |

The content is fictional Vietnamese training material, with no actual customer data or approved operating procedure. Coursework completion is the automated evidence. QA readiness is a manual review gap in this original fixture: neither path has a practice scenario, live call, QA review or supervisor sign-off. Do not infer readiness for real work from a passing knowledge check.

## Optional synthetic human QA sign-off

On the same authorized disposable Linux setup, the independent QA case requires both opt-ins. Use the exact test title to select only this case (add `--list` for focused discovery before running):

```bash
read -rsp 'Synthetic pilot password: ' MP_PILOT_PASSWORD; printf '\n'
export MP_PILOT_PASSWORD
MP_ONBOARDING_PILOT=1 MP_ONBOARDING_PILOT_QA=1 pnpm e2e onboarding-pilot.spec.ts --grep 'seed one demo onboarding learner with scoped human QA sign-off$' --retries=0
unset MP_PILOT_PASSWORD
```

This case creates a fresh suffix and four synthetic actors. Only the CSKH path has a linked, fictional QA scenario. The telesales path remains coursework-only and outside the CSKH manager's reporting scope. The test follows `course completion and AI scores cannot bypass an explicit human QA decision` in `e2e/mp/learning-journey.spec.ts`: create the scenario via `POST /practice/scenarios`, seed one ended practice attempt with a fabricated transcript and passing automated score, submit the manager's scored review via `PUT /practice/calls/:callId/review`, then submit the separate path decision via `POST /learning-paths/:pathId/qa/:employeeId`. No call is placed, no recording is made, and no provider, AI grading or skill-rating pipeline is invoked.

Expected evidence after a successful run:

| Check | Evidence |
| --- | --- |
| Coursework | Lesson completion alone leaves required coursework unfinished. Passing the quiz completes coursework and leaves readiness at `practice`. The dated coursework record remains visible after sign-off. |
| Automated evidence | The synthetic passing score of 95 moves readiness to `pending`. An approval request without a valid human review revision returns `409 VALIDATION_ERROR`. |
| Human review | The unrelated learner's review request returns `404 PRACTICE_CALL_NOT_FOUND`. The direct manager saves a separate score of 88 and comment. Readiness remains `pending` until the distinct QA decision. |
| Authorization | The learner and unrelated learner cannot approve (`403 FORBIDDEN`). The CSKH manager cannot approve the telesales assignment or an unassigned path/learner pair (`404 NOT_FOUND`). A random instance ID returns `404 ORGANIZATION_NOT_FOUND` from the global instance guard. Course-management staff also have the existing authorized QA capability; this case exercises the direct-manager route. |
| Sign-off and stability | The scoped manager's explicit approval returns 201. The decision row identifies the exact assignment, organization, learner, scenario, call, review revision and reviewer profile; replay returns `409 VALIDATION_ERROR`. The row, decision and creation timestamp remain unchanged after subsequent reads and browser navigation. L&D, the manager and learner see approval for the CSKH path only. |

Use the printed `Demo QA pilot` suffix and the same actor-code pattern above. In `/lms/mylearning`, the CSKH learner should see completed coursework and a separate approved QA status with the fictional sign-off note. The manager can view that row in `/lms/skills/team` → Team learning paths. L&D can inspect the corresponding path report. The telesales learner should see only their own unfinished coursework path with a seven-day deadline and no QA status. These are synthetic application-state checks. A passing score, practice review, or recorded path sign-off does not authorize anyone to perform real work or certify operational readiness.

## Verification limit

The original pilot has previously passed on the isolated Linux preview. The optional QA extension and focused route/test contracts have been reviewed statically on Windows; its Linux execution, browser navigation and resulting reviewer screens still require verification on the authorized isolated preview. The sentinel is a runner attestation of service wiring; the read-only query verifies the test helper's database connection.
