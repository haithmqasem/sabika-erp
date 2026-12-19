# Sabika ERP: notes for AI assistants

Follow docs/CODE_STYLE.md. Key rules:

- Run `npm run check` before committing; never bypass hooks.
- All user-visible text goes in src/i18n/ar.ts and en.ts (Arabic is the source of truth).
- Money/weights: Prisma Decimal in DB, round with `round2`, recompute prices server-side, shared logic in src/lib with tests.
- Business logic and permission checks live in src/server/services; UI actions (`runAction`) and REST routes (`apiRoute`) are thin wrappers over them.
- Pages call `requirePage(perm)`; services call `assertCan(actor, perm)`. Check permissions, never role names. New permission: see docs/ARCHITECTURE.md.
- Sensitive writes call `audit(tx, ...)` inside the transaction; errors are `AppError(code)` with code in `errors` of the dictionaries.
- API changes must keep src/server/openapi.ts in sync; integration tests: `npm run test:integration` against a DB whose name contains "test".
- Schema changes need a migration (`npm run db:migrate -- --name x`); CI fails on drift.
- Merging to main deploys to production (deploy/deploy.sh, auto-rollback).
