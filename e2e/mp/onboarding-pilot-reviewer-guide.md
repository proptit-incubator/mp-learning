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
| `DEMO-MGR-<suffix>` | `/lms/employees` → Team learning paths | CSKH direct-report progress and required-course details; no access to the unrelated telesales employee's report. |
| `DEMO-CSKH-<suffix>` | `/lms/mylearning` | Completed CSKH complaint-handling lesson and passing knowledge check, no deadline. The course has a published quick reference; `/lms/training-record` shows dated coursework completion. |
| `DEMO-SALE-<suffix>` | `/lms/mylearning` | Assigned, unfinished telesales objection-handling course and knowledge check, with a seven-day deadline from seeding. No CSKH path or access to its quick reference. |

The content is fictional Vietnamese training material, with no actual customer data or approved operating procedure. Coursework completion is the automated evidence.
