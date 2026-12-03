# AGENTS.md

## Safety

- Production is live. Preserve production data and applied migration history. Local sample data is disposable; production is not.
- Run deployments, remote migrations, and production secret changes only for an explicitly requested production operation. A schema change in a development task is not deployment authorization.
- Feature branches merge to `main`. Prepare required production migrations before deploying code that needs them.
- Keep production credentials in local ignored environment files or Cloudflare secrets, not committed files. The local sample owner login below is the exception.

## Local sign-in

Sign in to the local portal as owner `kevin` with password `owner horse battery staple`. `pnpm db:reset:local` migrates the local database, replaces its data with sample reservations, and creates that account. Use this login for local dev.

## Toolchain and validation

- Run local project commands from the repo root with `vp env exec pnpm <command>` (for example, `vp env exec pnpm check`). Vite+ resolves Node from `.node-version` and pnpm from `package.json`. Root `package.json` scripts are the command reference.
- Before changing tests or reviewing code, read [CODING_STANDARDS.md](CODING_STANDARDS.md). Run affected tests and `pnpm check` for code changes; checks do not run tests.
- Root `vite.config.ts` owns formatting; package configs own lint and type checks.
- Keep TypeScript and Zod dependencies as `"catalog:"`; use the APIs of the versions in `pnpm-workspace.yaml`.

## Database

- After editing `apps/backend/src/db/schema.ts`, run `pnpm db:generate` to append a migration. Never edit, consolidate, or regenerate applied migrations, snapshots, or journal entries.
- Hand-written trigger changes go in a new migration registered in `apps/backend/drizzle/meta/_journal.json`. Tests execute journal entries, so an unregistered migration is untested.
- Destructive production migrations, resets, or database replacement require explicit approval for the specific data loss.

## Task-specific context

- **Backend/API:** [apps/backend/AGENTS.md](apps/backend/AGENTS.md).
- **Public website:** [apps/website/AGENTS.md](apps/website/AGENTS.md).
- **Portal/UI:** [apps/portal/AGENTS.md](apps/portal/AGENTS.md).
- **Shared schemas:** `packages/shared` (`@pms/shared`) supplies backend request schemas and `z.input` request body types. The portal imports only types from it, except `@pms/shared/phone`, and keeps its own form schemas and response types; check both sides when changing a contract. `packages/shared/src/phone.ts` is the only phone parser, validator, and mask; apps reach `libphonenumber-js` only through it. `packages/shared/src/online-arrival.ts` is the only Online same-day close, shared by the backend calendar and the website's arrival picker.
- **Domain/architecture:** [docs/agents/domain.md](docs/agents/domain.md); terms live in [GLOSSARY.md](GLOSSARY.md).
- **Issues/specs:** [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md). Use GitHub Issues in `meldarstudio/pms`.
- **Triage:** [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

## Documentation

Keep `AGENTS.md` unchanged during feature work unless a pointer, guardrail, or gotcha needs correcting. See [CODING_STANDARDS.md](CODING_STANDARDS.md#documentation) for what belongs where.

## Cross-package contracts

- Business dates are timezone-free `YYYY-MM-DD` labels; UTC calendar arithmetic preserves those labels. Operational today comes from the backend's `PROPERTY_TIME_ZONE`, supplied to the portal by login/session metadata. Stay nights and room closures use `[start, end)`; rate ranges include both ends. A stay cannot exceed 60 nights.
- Money is integer cents. Currency comes from the Worker's `CURRENCY` var (`PEN`).
- Backend error messages stay English. Add each new message's Spanish translation to `apps/portal/src/lib/errors.ts`, including authentication and database-conflict errors.
- Guest API routes under `/public` are called by the website, not the portal; their response changes must update the website's Effect schemas in `apps/website/src/lib/reservation/` (`offers.ts`, `checkout.ts`, `payment.ts`, `summary.ts`) and `apps/website/src/lib/complaints.ts`. Those schemas reject a whole response with an unknown enum value (a rate plan, availability, or payment state) and show it as unavailable, so deploy website support for a new value before the backend sends it. The website maps their English validation messages to localized copy in `apps/website/src/components/rooms/RoomsBooking.svelte`, `apps/website/src/lib/reservation/checkout-copy.ts` (`backendProblems`, `contactProblems`, used by Review) and `apps/website/src/lib/complaints.ts`; `apps/backend/src/routes/public-offers.test.ts`, `public-checkout.test.ts` and `complaints.test.ts` assert those exact messages, so rewording one must update both.
- API response and query-string changes must update the portal's hand-written types in `apps/portal/src/lib/api.ts`. Request body types come from `@pms/shared`. Any API change must also update affected fetch helpers in `api.ts` and query hooks in `apps/portal/src/lib/queries.ts`.
