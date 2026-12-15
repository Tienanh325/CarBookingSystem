# Backend integration tests

These tests exercise the real Express application, authentication middleware, business services, and Prisma database. Business services are not mocked.

## Prerequisites

1. Point `DATABASE_URL` at a migrated MySQL test database. A local `.env` file is loaded automatically.
2. Run `npm run prisma:deploy` (and `npm run prisma:generate` after schema changes). On a new, dedicated test database, run `npm run db:seed` to initialize the ADMIN permission matrix before testing.
3. Run `npm run test:integration` from `backend/`.

If `DATABASE_URL` is absent, the integration suite is skipped so fast local/unit workflows remain safe. If it is present but the database is unreachable or not migrated, the integration command fails with a focused setup error.

The suite never resets or drops the database. Every run creates uniquely marked fixtures and removes only records whose exact IDs were created by that run. Shared role/reference rows are reused through idempotent upserts and are not deleted.

## Concurrent rental operations

The suite sends simultaneous requests through the real business services and MySQL transactions, without mocking database locks. It checks:

- Repeated pending extension requests reuse one request; simultaneous owner approvals charge and hold wallet funds once.
- Automatic extensions cannot apply the same return time twice.
- Vehicle and driver conflicts created while an extension awaits review prevent approval.
- New bookings and maintenance blocks compete with extension approval under the same vehicle lock, including turnaround time.
- Stale requests, checkout, expired/revoked KYC and insufficient funds leave the schedule, charges and ledger unchanged.
- Revoked KYC prevents both PIN handover and customer confirmation.
- Concurrent bookings on different vehicles cannot exceed global or per-customer promotion limits.

CI runs this suite after migrations and seed, in addition to the unit tests and frontend E2E tests.

Phase 2 coverage also verifies frozen extension prices after live rates change, read-only extension quotes and customer ownership, persisted calculation snapshots, depot-based delivery fees, and password changes invalidating every access/refresh session and prior password-reset token. Unit tests cover rounding, tax inclusion, legacy price snapshots, location ambiguity, and socket revocation. The portal smoke suite includes browser logout and login with the new password.
