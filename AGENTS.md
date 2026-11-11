# AGENTS.md

Guide for AI agents and contributors working on **Consientemente**, a practice-management
app (patients, calendar, payments) for a psychologist in Paraguay. End users are
non-technical; UI defaults to Spanish (Paraguay, voseo) and Guaraníes.

## Repository layout

| Path | What | Status |
|------|------|--------|
| `packages/core` | Domain entities, value objects, repository ports, use-cases. Pure TypeScript, Vitest tests. | Active |
| `packages/app` | Expo SDK 51 app (Expo Router drawer, Zustand stores, storage adapters). Web is the main target. | Active |
| `packages/api-server` | Express + Prisma (PostgreSQL) API for future sync. | Drifted from core, not used by the app |
| `desktop/` | Electron wrapper. | Not wired up (see Known issues) |

npm workspaces cover `packages/*` only, and dependencies are hoisted to the root `node_modules`
(there is no `packages/app/node_modules`). `packages/app/metro.config.js` therefore sets
`EXPO_USE_METRO_WORKSPACE_ROOT=1`; without it the web dev server 404s on the bundle and shows a
blank page. `@consientemente/core` resolves to `packages/core/dist`,
so **build core before running the app or the API** (`npm run core:build`), and rebuild it after
changing anything in `packages/core`.

## Commands

Requires **Node 18–22 LTS** with npm (Expo SDK 51 does not support newer Node; Docker uses Node 20).
On Arch Linux npm is a separate package: `sudo pacman -S nodejs-lts-jod npm`.

```bash
npm install                      # from the repo root
npm run core:build               # compile packages/core -> dist (required by app/API)
npm test -w packages/core        # run Vitest suite (the only automated tests)
npm run app:web                  # Expo in the browser (localStorage storage)
npm run app:dev                  # Expo dev server (native uses expo-sqlite)
npm run api:dev                  # API with hot reload (needs PostgreSQL: npm run docker:up)
npm run prisma:generate -w packages/api-server
docker-compose up -d --build     # postgres + API + static web build on :8081
```

There is no lint config and no app-level test suite; type-check the app with
`npx tsc --noEmit -p packages/app`.

## Architecture rules

- Dependency direction: **screens → Zustand stores → core use-cases → ports ← adapters**.
  Screens must not touch storage directly (the dashboard uses the `GetDashboardData` use-case
  with repositories from `repositoryFactory`; that is the accepted pattern when a screen needs data
  that must not go through a shared store).
- Business rules go in `packages/core` use-cases, with a test in `src/application/__tests__/`.
- Storage adapters are chosen per platform in `packages/app/src/adapters/repositoryFactory.ts`:
  `localStorage/` on web, `sqlite/` on native. **Both must behave identically** (filters, ordering,
  legacy-field parsing). Change one, change the other.
- Adding a persisted field means touching: the entity in `core/src/domain/entities`, both app
  adapters (plus an `ensureColumn` migration in `adapters/sqlite/database.ts`), and the Prisma schema +
  `api-server/src/adapters` if the API should keep up.

## Conventions

- **Date ranges are half-open**: `from <= date < to`. Use `getDayRange`, `getWeekRange`,
  `getMonthRange` from `packages/app/src/utils/date.ts`; `to` is the start of the next period.
  Never pass "last day at 00:00" as an end bound.
- **Day keys are local time**: use `toDateKey(date)`. Never use `toISOString().split("T")[0]` —
  it is UTC and shifts evening events (Paraguay is UTC-3) to the next day.
- **Amounts typed by users** go through `parseAmount()` in `utils/formatters.ts` (handles
  `150.000` Gs. and `1,250.50` $). Never `parseFloat` user input.
- **Strings**: every user-visible string uses `t("section.key")`; add the key to
  `src/i18n/es.ts`, `en.ts` and `it.ts` (keep the three in sync). Spanish uses voseo.
- **Styling**: colors/radii/shadows only from `src/theme.ts`.
- **Alerts/confirmations**: `showAlert` / `confirmAction` from `src/utils/alert.ts` (works on web).
- **Shared stores**: `usePaymentStore` and `useSessionStore` hold a single list reused by several
  screens, and drawer screens stay mounted. Any screen reading them must reload in
  `useFocusEffect` (see `payments/index.tsx`, `calendar.tsx`, `patients/[id].tsx`).
- **Calendar**: regular-schedule sessions are created lazily when a day is selected
  (`ensureScheduleSessions` in `app/(drawer)/calendar.tsx`). Removing a patient from a day sets the
  session to `CANCELLED` (never delete) so it is not re-created; cancelled sessions are hidden in
  the day plan.
- Commits follow Conventional Commits (`feat(scope): …`, `fix(scope): …`).

## Known issues (not yet fixed)

- Sync is a stub: nothing writes `sync_queue`; on web "Sync now" only sets a timestamp.
- Prisma schema lags core: `SessionStatus` lacks `WAITING_CONFIRMATION`/`CONFIRMED`, no
  `ClinicProfile` model, `PaymentController` ignores `invoiceStatus`.
- Desktop: `desktop/` is outside the workspaces, `npm run desktop:dev` targets a missing script,
  and Electron loads `app/web-build` while Expo exports to `dist`.
- Language choice is not persisted and only re-renders the Settings screen (drawer labels keep the
  old language until reload). Currency is persisted via `localStorage` only (web).
- Sessions are sorted ASC in sqlite and DESC in localStorage.
- Some strings are hard-coded (calendar weekday header, "años"/"a las" in patient detail,
  `getFrequencyLabel`).
- CSV export ignores the selected report period and lists patient IDs instead of names.
- No UI to deactivate a patient; patient detail shows only the last 10 payments.
- `cdp-test.js` / `cdp_test.ps1` at the root are ad-hoc browser smoke scripts (they assume Docker
  paths and a Chrome on port 9222); `puppeteer-core` is listed in the app's runtime deps only for them.
