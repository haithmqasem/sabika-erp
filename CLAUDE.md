# Sabika ERP: notes for AI assistants

Follow docs/CODE_STYLE.md. Key rules:

- Run `npm run check` before committing; never bypass hooks.
- All user-visible text goes in src/i18n/ar.ts and en.ts (Arabic is the source of truth).
- Money/weights: Prisma Decimal in DB, round with `round2`, recompute prices server-side, shared logic in src/lib with tests.
- Every page and server action calls `requireSession(roles)`.
- Schema changes need a migration (`npm run db:migrate -- --name x`); CI fails on drift.
- Merging to main deploys to production (deploy/deploy.sh, auto-rollback).
