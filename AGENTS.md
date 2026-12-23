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
| `desktop/` | Electron shell (workspace): serves the web export on `app://consientemente`, automatic backups, auto-update. Windows installer built by CI. | Active |

npm workspaces cover `packages/*` and `desktop`, and dependencies are hoisted to the root `node_modules`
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
npm run desktop:start            # build web export + Electron and open it like the installed app
npm run desktop:pack             # unpacked desktop build in desktop/release/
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
- **Day keys are local time**: use `toDateKey` / `fromDateKey` / `eachDateKey` (core,
  `domain/services/dateKey.ts`, re-exported by `utils/date.ts`). Never use
  `toISOString().split("T")[0]` — it is UTC and shifts evening events (Paraguay is UTC-3) to the
  next day. Day-only values (birth dates, vacation ranges) are stored as `"YYYY-MM-DD"` strings.
- **Amounts typed by users** go through `parseAmount()` in `utils/formatters.ts` (handles
  `150.000` Gs. and `1,250.50` $). Never `parseFloat` user input.
- **Strings**: every user-visible string uses `t("section.key")`; add the key to
  `src/i18n/es.ts`, `en.ts` and `it.ts` (keep the three in sync). Spanish uses voseo.
- **Styling**: colors/radii/type only from `src/theme.ts`. On web/desktop `colors.*` are CSS variables
  (`var(--c-…)`, light + dark palettes defined by `themeCss()` in `app/_layout.tsx`; the Appearance
  setting sets `data-theme` on `<html>`), so never compute colours from them (no `${color}33`); props that
  need a raw value (SVG strokes, `ActivityIndicator`) use `useRawColors()` or `ui/Spinner`. Build screens from
  `src/components/ui/` (`Button`, `Segmented`, `Badge`, `Field`, `ModalCard`, `Checkbox`, `Icon` = Feather).
  Hairline borders instead of shadows; no emoji or glyphs as icons; Spanish/Italian labels in sentence case.
- **Feedback**: run user actions through `attempt(action, successText, undo?)` (`utils/errors.ts`): it shows a
  toast, an error toast with the translated core message, and "Deshacer" when `undo` is given. Map new
  user-facing core error messages in `CORE_ERRORS`.
- **Alerts/confirmations**: `showAlert` / `askConfirm(title, message, ok, cancel, destructive)` from
  `src/utils/alert.ts` (in-app dialog on web, system alert on native).
- **Shared stores**: `usePaymentStore` and `useSessionStore` hold a single list reused by several
  screens, and drawer screens stay mounted. Any screen reading them must reload in
  `useFocusEffect` (see `payments/index.tsx`, `calendar.tsx`, `patients/[id].tsx`).
- **Holidays** are computed, not stored: `getParaguayHolidays(year)` in
  `packages/core/src/domain/services/paraguayHolidays.ts` implements Ley 7544/2025 (only national
  holidays; no Carnival). Decree moves/extras go in `DECREES[year]` — **update it every year** when
  the Executive publishes them. The app layer (`utils/holidays.ts`) adds i18n names and applies the
  professional's `CalendarException`s (`EXTRA_HOLIDAY` adds a day, `WORKING_DAY` cancels a holiday).
  Use `getHoliday(date)` for the effective holiday, `getNationalHoliday` for the built-in one.
- **Calendar / regular patients**: regular-schedule sessions are created lazily, one day at a time, by
  `ensureRegularSessions(day)` (`utils/regularSessions.ts`), called by every screen that shows that day
  (calendar, dashboard for today/tomorrow, reminders). They are **always** created: on a holiday or vacation
  day as `CANCELLED` with `cancelReason` `HOLIDAY` / `VACATION`. No slots before the patient's `createdAt`.
  Never delete sessions to "remove" them: set `CANCELLED` + reason so they are not re-created.
  - `REMOVED` (or legacy `null`): hidden in the day plan.
  - `RESCHEDULED`: placeholder left at a regular slot whose session was moved (`RescheduleSession` with
    `keepRegularSlot`); hidden and not counted as a cancellation in reports.
  - `HOLIDAY` / `VACATION`: shown greyed with "Reactivar"; reactivating clears the reason.
- **Vacations** (`utils/dayOff.ts`): never save a vacation over active sessions. `findConflicts`
  includes regular slots not yet created; the user must cancel them explicitly
  (`cancelConflicts(..., VACATION)`). Removing a vacation/extra holiday reactivates the sessions
  cancelled for that reason (`removeDayOff`). Modals must be rendered outside the calendar's
  `loading` branch or a month reload resets them.
- **Attendance**: use `markAttendance` (core `MarkSessionAttendance`), not `setStatus`, for
  COMPLETED / NO_SHOW — it creates/removes the per-session PENDING charge (`Payment.sessionId`).
  `SetSessionStatus` (built with the payment repo) deletes the unpaid charge when a session leaves
  COMPLETED / NO_SHOW. Money "collected" in a period counts by `paidAt` (core `paidOn` / `collectedBetween`)
  on every screen.
  Balances come from `GetPatientBalance` (overdue = pending older than 30 days).
- **Birthdays/age**: when `Patient.birthDate` is set, age and minor/adult are derived in core
  (`ageOn`, `ageCategoryFor`); display with `displayAge()` from `utils/birthdays.ts`.
- **Phones**: free text in `Patient.phone`; always go through `toWhatsAppNumber()` (core) before
  building links (`utils/reminders.ts`).
- **Backups**: format `consientemente-backup` v1 = all rows of `BACKUP_TABLES` (core
  `domain/ports/BackupPort.ts`), validated by `validateBackupData`, then encrypted by
  `utils/crypto.ts` (PBKDF2-SHA256 310k → AES-256-GCM, header as additional data). A new stored
  table must be added to `BACKUP_TABLES` and to the backup adapter. Never log or store the password.
- **Desktop app** (`desktop/src/main.ts`, `preload.ts`): the origin `app://consientemente` and
  `productName` "Consientemente" (data folder `%APPDATA%\Consientemente`) must **never change**, or installed
  copies open an empty vault. The renderer talks to Electron only through `window.consientementeDesktop`
  (typed in `src/utils/desktop.ts`; `getDesktop()` is null on web/native). Keep it small and validate inputs in
  `main.ts` (backup file names). Links open in the system browser; `about:blank` windows are allowed for printing.
- **Automatic backups** (`utils/autoBackup.ts`, desktop): vault snapshots (`exportVaultSnapshot` /
  `importVaultSnapshot` in `vault.ts`) = metadata + encrypted tables copied as ciphertext, so no password is
  needed or stored. Written daily, on demand and before the window closes (`window.__consientementeBeforeQuit`).
  Restoring takes a `before-restore` snapshot first.
- **Releases**: push a `vX.Y.Z` tag; `.github/workflows/release.yml` builds a draft GitHub release (Windows
  NSIS + Linux AppImage). Publishing the draft is what ships the update (electron-updater ignores drafts).
  `electron` must stay pinned to an exact version (electron-builder requires it).
- Commits follow Conventional Commits (`feat(scope): …`, `fix(scope): …`).

## Testing

- Core: `npm test -w packages/core` (Vitest, ~100 tests). Every new rule in core gets a test.
- App: no unit tests; type-check with `npx tsc --noEmit -p packages/app`, then verify in the
  browser with `npm run app:web`. Seed data by writing the `consientemente_*` localStorage keys.

## Encryption & new tables

- Web storage is encrypted (`src/adapters/localStorage/vault.ts`); always go through `readRows`/`writeRows`
  and call `flushStorage()` before reloading the page. Nothing is readable before unlock.
- A new table must be added to `BACKUP_TABLES` (core `domain/ports/BackupPort.ts`) and, if older backups
  lack it, to `OPTIONAL_TABLES` in `backupData.ts`; plus both app adapters.
- `packages/app/src/config/escrowPublicKey.json` must stay `null` in commits unless it holds the real
  developer key; never commit a private key (`*private-key*.jwk` is gitignored).

## Known issues (not yet fixed)

- Native sqlite storage is not encrypted (web is).
- Sync is a stub: nothing writes `sync_queue`; Settings no longer shows it (`syncStore` is dead code).
- Prisma schema lags core: missing `WAITING_CONFIRMATION`/`CONFIRMED`/`NO_SHOW`, `cancelReason`,
  `birthDate`, `phone`, `Payment.sessionId`/`method`/`receiptNumber`, session types/fees, clinical notes,
  calendar exceptions and `ClinicProfile`;
  `PaymentController` ignores `invoiceStatus`.
- Backups work on web and desktop only (`createBackupPort()` returns null on native).
- Desktop builds are unsigned: SmartScreen warns on the first install (updates install without it).
- Language, currency, birthday and backup settings are persisted via `localStorage` (web and desktop),
  not on native. Changing the language re-mounts the navigator (`key={language}` in `app/_layout.tsx`).
- Sessions are sorted ASC in sqlite and DESC in localStorage.
- `DECREES[2027]` is empty: no 2027 holiday decree had been published as of 2026-12-21.
- See `docs/qa-report-2026-12-23.md` for the open findings of the last QA pass.
- No UI to deactivate a patient.
- `cdp-test.js` / `cdp_test.ps1` at the root are ad-hoc browser smoke scripts (they assume Docker
  paths and a Chrome on port 9222); `puppeteer-core` is listed in the app's runtime deps only for them.
