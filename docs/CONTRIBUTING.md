# Contributing to LabScout

## Ground rules

1. **No mock data in production paths.** Dashboards, search results, prices and notifications come from live Postgres reads.
2. **Authorisation lives in Postgres.** UI guards are navigation affordances only; never trust a role sent by the client.
3. **No service-role key in the browser.** Only public `VITE_*` values may enter the client bundle.
4. **Every invariant-critical write is a `SECURITY DEFINER` RPC.** Validate again in SQL, even if Zod already checked the form.
5. **Migrations are forward-only.** Add a new migration rather than editing an applied one.
6. **Security tests check allow *and* deny.** A passing happy path is not proof that RLS works.
7. **Accessibility is part of done.** Keyboard, labels, focus, contrast and reduced motion are review criteria, not a later cleanup.

## Local setup

```bash
npm install
cp .env.example .env.local          # paste the anon key from `supabase status`
npm run db:start                    # requires Docker Desktop
npm run db:reset
npm run db:types                    # regenerate database.ts after schema changes
npm run dev
```

Seeded local accounts and lab ids are listed in the root `README.md`. They are throwaway credentials for local/E2E use only. Never copy them into staging or production, and never commit `.env.local`.

Keep unrelated files out of commits. The repository is the Vite/Supabase LabScout app; other frameworks, generated build directories and ad-hoc scripts do not belong in a change.

## Branch and commit flow

- Work from `main` in a short-lived branch named for the task, for example `feat/price-audit` or `fix/booking-slot`.
- Keep changes reviewable: one concern per commit, with tests and docs alongside the code.
- Use Conventional Commits: `feat(scope): summary`, `fix(scope): summary`, `docs: summary`, `chore: summary`.
- Explain **why** in the commit body when the reason is not obvious from the diff.
- Do not commit generated reports, `node_modules/`, `dist/`, coverage output or local environment files.

## Change checklist

### Schema or RLS change

- [ ] New migration under `supabase/migrations/` with a descriptive timestamp.
- [ ] Explicit grants; privileged tables remain read-only or RPC-only for API roles.
- [ ] Definer functions use `set search_path = ''` and fully qualified names.
- [ ] pgTAP case proves the allowed actor succeeds **and** a different actor is denied.
- [ ] `docs/DATABASE_SCHEMA.md` updated; `npm run db:types` regenerated if available.
- [ ] Architecture-level change recorded in `docs/ADR.md`.

### API or frontend change

- [ ] Zod validates the form, and Postgres validates the payload again.
- [ ] Errors map to the stable codes in `src/lib/errors.ts`; raw database prose never reaches the UI.
- [ ] Loading, empty, error and success states are implemented.
- [ ] Money uses integer paise; timestamps are `timestamptz` displayed in Asia/Kolkata.
- [ ] Responsive at 360 / 768 / 1024 / 1440.
- [ ] Keyboard-operable, labelled, contrast-checked; no focus traps or keyboard-only dead ends.
- [ ] No `any`, no non-null assertion used only to silence the compiler.
- [ ] Unit tests for logic and user-visible states; E2E for cross-role journeys.

### Security or operations change

- [ ] Reviewed against the STRIDE table in `docs/SECURITY.md`.
- [ ] Audit row written for trust-affecting actions.
- [ ] Secrets remain in Edge Function/host environment settings; no new `VITE_` secret.
- [ ] Rate limit added where a user can create repeated rows or expensive work.
- [ ] `docs/DEPLOYMENT.md` and `docs/API_DOCUMENTATION.md` updated if behaviour or configuration changed.

## Quality gates

Run these before opening a pull request:

```bash
npm run format:check     # Prettier, excluding hand-authored docs/SQL and generated files
npm run lint             # ESLint with type-aware rules; zero warnings
npm run typecheck        # app + node/config projects
npm run test             # Vitest + React Testing Library
npm run build            # typecheck + production bundle
npm run verify           # lint + test + build in one command
```

With Docker and browsers installed, also run:

```bash
npm run db:reset && npm run db:test
npx playwright install chromium
E2E_SUPABASE=1 npm run e2e
npm run build && npm run lighthouse
```

The initial JS budget is **250 KB gzip** (ADR-013). A regression needs an explicit ADR and review, not a silently raised number. Lighthouse gates mobile performance and accessibility at ≥ 90 on home, search and the seeded lab profile; axe gates WCAG 2.1 A/AA and best-practice rules on primary flows.

CI runs the secret scan over full git history, the web gates and the pgTAP suite. A green web job alone does not mean the database gate passed.

## Pull request template

```markdown
### What changed
-

### Why
-

### Verification
- [ ] npm run verify
- [ ] pgTAP allow + deny (if schema/RLS changed)
- [ ] Playwright / manual browser check (if UI changed)
- [ ] a11y keyboard + focus check
- [ ] security review against docs/SECURITY.md

### Risks / follow-ups
-

### Docs / ADRs updated
-
```

Reviewers should reject a change that cannot explain where authorisation is enforced, or whose tests only cover the allowed actor.
