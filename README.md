# Consientemente

Practice-management app (patients, calendar, payments) for a psychologist in Paraguay. It runs in the
browser and as a Windows desktop app; all data stays on the professional's computer, encrypted.
Install guide for the professional (Spanish): [`docs/instalar.md`](docs/instalar.md).

## Features

- **Dashboard:** today's sessions, pending payments, collected today, **birthdays of the week**, a reminder to make a backup, and quick actions
- **Calendar (day plan):** each day is a button; selecting a day shows the **patients of the day** — regular-schedule patients for that weekday (created automatically the first time the day is opened) plus any added ones. Removing a patient from a day cancels that session, so it is not re-added. Upcoming sessions have two confirmation statuses: **waiting for confirmation** / **confirmed**; once a session has started it records **attendance: attended / no-show**. You can add any patient to any day, remove them, and toggle their status. A **"+ New Session"** button on the selected day opens a form to schedule a session (patient, date, time, duration, notes) for any date
- **Paraguayan national holidays** per **Ley N° 7544/2025**: 1 Jan, 1 Mar, Holy Thursday/Good Friday, 1 May, **14 and 15 May**, 12 Jun, 20 Jun, 15 Aug, 29 Sep, 8 Dec, 25 Dec (no Carnival — it is not a national holiday). Known decree moves and extras are built in (2026: Héroes → 2 Mar, Constitución → 22 Jun, Boquerón → 28 Sep, extra 30 Jun). The professional can **mark an extra holiday** (future decrees) or **mark a holiday as a working day**. Regular patients are always added to their slot; on a holiday they appear as **"Cancelada por feriado"** with a *Reactivar* button
- **Vacations:** mark a vacation period from the calendar. It cannot be saved while active sessions (including regular slots not created yet) exist in the period: they are listed and must be cancelled explicitly first (they stay in the history as *"Cancelada por vacaciones"*). Removing the vacation reactivates them. Vacation days are shaded in the calendar; Settings lists vacations and custom holidays
- **Birthdays:** optional date of birth per patient (age and minor/adult are calculated from it), a marker and list in the calendar, a dashboard card for the next 7 days, and a Settings toggle to hide them
- **Patients:** register, search, view and edit patient records (DNI, phone/WhatsApp, date of birth, age category, **multiple regular schedules** — weekday + time, payment plan, and **multiple bank accounts** with bank name, alias, and account number). From a patient's detail screen you can schedule a new session for that patient (date, time, duration) which then shows on the calendar, and browse the patient's full session history filtered as **all / upcoming / past** with status labels, and see the **account statement** (charged / paid / owed / overdue after 30 days) with the full payment history
- **Attendance & charges:** marking a session as *attended* creates a pending charge for per-session patients (once per session); *no-show* removes it if unpaid
- **Payments:** register payments as **paid** or **pending** (with invoice issued/pending) and a **method** (cash/transfer/card/QR/other), filter by today/week/month, mark pending as paid, print numbered **receipts** (internal, not fiscal). Amounts accept thousands separators (`150.000`)
- **WhatsApp reminders:** a *WhatsApp* button on upcoming sessions opens WhatsApp with a ready-to-send confirmation message (Paraguayan numbers like `0981 123 456` are converted to `595981123456`)
- **Encrypted backup / restore** (web and desktop): export all data to a file encrypted with a password (PBKDF2-SHA256 + AES-256-GCM) and restore it on any browser. Without the password the file is unreadable — and cannot be recovered
- **Reports:** month/year financial report — collected by method and patient, debtors, no-show rate, IVA 10% included on invoiced payments, year-to-date (IRP reference), CSV of the period with names
- **Security (web and desktop):** all live data encrypted at rest (AES-256-GCM); app lock with password, auto-lock, recovery code, and developer support recovery (public-key escrow, see below)
- **Clinical notes** per session with templates (first interview, SOAP, closing), hidden until "Mostrar"
- **Session types & fees** (individual/couple/family/online with video link) and a configurable **no-show fee %**
- **Reminders screen** (today/tomorrow/in 2 days) with an editable WhatsApp template
- **Week view** with drag-and-drop rescheduling and overlap/holiday/vacation warnings
- **Desktop app (Windows):** one-click installer, **automatic daily backups** to a chosen folder (pendrive / OneDrive), restore from a backup on a new PC, and **auto-update** from GitHub Releases (see [Desktop app](#desktop-app-windows-installer))
- **Settings:** language (`Español (PY)` / `English` / `Italiano`), currency (Guaraníes Gs. / Dólares $), practice data (RUC, address, phone, no-show fee, video link), session types, app lock, backup and automatic backups (desktop), vacations and custom holidays, birthday visibility, sync button (sync is not implemented yet — see [Project status](#project-status--known-limitations))
- **Help:** built-in FAQ screen (translated per language)
- **First-run setup:** on first open the app asks for the practice name and professional's name before showing the dashboard
- **Strict validation:** DNI and account numbers accept digits only, age must be 0–120, date of birth cannot be in the future, phones must be valid, amounts must be numeric, and schedule times must follow `HH:MM` (e.g. `09:30`)
- **Dashboard counters** refresh every time the dashboard is opened
- **Navigation:** the dashboard offers action buttons to jump to any section (patients, calendar, payments, reports)
- **Theme:** warm pastel executive palette (`src/theme.ts`), aimed at non-technical users
- **i18n:** three languages — Spanish (Paraguay, voseo), English, and Italian (`src/i18n/`); the choice is remembered (web and desktop)

## Tech Stack

- **Frontend:** Expo SDK 51 (React Native + React Native Web)
- **Desktop:** Electron (`desktop/`), electron-builder (NSIS installer + AppImage), electron-updater
- **Storage:** encrypted `localStorage` (web/desktop), `expo-sqlite` (native)
- **Backend (future sync, not used by the app yet):** Express + Prisma ORM, PostgreSQL 16
- **State:** Zustand
- **Language:** TypeScript

## Project Structure

```
├── packages/
│   ├── core/            # Hexagonal core: domain entities, ports, use-cases (TypeScript, Vitest)
│   ├── app/             # Mobile/web app (Expo, React Native)
│   │   ├── app/         # Expo Router routes (drawer screens)
│   │   └── src/
│   │       ├── adapters/        # Storage adapters (localStorage / sqlite) + repository factory
│   │       ├── stores/          # Zustand stores (wire use-cases to adapters)
│   │       ├── i18n/            # es.ts / en.ts / it.ts dictionaries
│   │       ├── utils/           # date & currency formatters
│   │       └── theme.ts         # pastel palette + shared styles
│   └── api-server/      # Backend API (Express, Prisma)
├── desktop/             # Electron shell: installer, automatic backups, auto-update
├── docs/instalar.md     # Install guide for the professional (Spanish)
├── .github/workflows/   # release.yml: builds the installers on a vX.Y.Z tag
├── docker-compose.yml   # PostgreSQL + API + App containers
├── AGENTS.md            # Contributor / AI-agent guide
└── tsconfig.base.json   # Shared TS config
```

## Architecture (Hexagonal / Ports & Adapters)

The domain logic lives in `@consientemente/core` and is fully framework-agnostic.
The app and API consume it through dependency injection. Layers, from inside out:

```
        DOMAIN ENTITIES          (core/src/domain/entities)   e.g. Patient, Session, Payment, ClinicProfile
                │
        REPOSITORY PORTS         (core/src/domain/ports)      interfaces: PatientRepository, ..., ClinicProfileRepository
                │
        USE-CASES                (core/src/application/*)     RegisterPatient, GetPaymentsPeriod, SaveClinicProfile, ...
                │
        ADAPTERS                 (app/src/adapters/*)         implement the ports
```

The app implements those ports with **pluggable adapters** chosen at runtime by platform
in `src/adapters/repositoryFactory.ts`:

- **Native (iOS/Android):** `expo-sqlite` adapters (`adapters/sqlite/`)
- **Web (browser) and the Electron desktop app:** encrypted `localStorage` adapters
  (`adapters/localStorage/`), because `expo-sqlite` is a runtime stub on web

Zustand stores (`src/stores/`) instantiate the core use-cases passing the repository
returned by the factory — screens call the stores and never touch storage directly.

Adding repositories or switching storage later (e.g. a file-based store for desktop) only
requires implementing the same port — no changes to use-cases or screens. The same applies
to future mobile packaging (Expo already targets Android/iOS).

> **Data model:** one `ClinicProfile` (single practice). A `Patient` has many `Session`s
> and many `Payment`s; a `Payment` may reference an optional `Session`.
> Patients also carry `regularSchedules` (weekday + time rows) and `bankAccounts`
> (bank name + alias + account number), stored as JSON strings by the adapters.
> See the [Database Schema](#database-schema) below.

## Database Schema (ER)

Tables stored on the device (encrypted `localStorage` keys `consientemente_enc_<table>` on web/desktop,
`expo-sqlite` on native). Dates are stored as ISO strings. Every table except `sync_queue` is part of
backups (`BACKUP_TABLES` in core).

```
PATIENTS                       SESSIONS                         PAYMENTS
────────                       ────────                         ────────
id PK                ◆───┬──── id PK  ◆─────────────┐  ┌──── id PK
dni (digits)             └──── patientId FK          │  │     patientId FK ──► PATIENTS
name                           date (date + time)    └──┼──── sessionId FK (nullable; charge
phone (WhatsApp)               duration (min)           │       created on attendance)
birthDate (YYYY-MM-DD|null)    notes                    │     amount
ageCategory (MINOR|ADULT)      status                   │     date
age                              WAITING_CONFIRMATION   │     frequency (PER_SESSION|WEEKLY|MONTHLY)
parentsNames                     CONFIRMED              │     status (PAID|PENDING|OVERDUE)
regularSchedules (JSON:          SCHEDULED              │     invoiceStatus (ISSUED|PENDING)
  [{weekDay, time}])             COMPLETED (attended)   │     method (CASH|TRANSFER|CARD|QR|
bankAccounts (JSON:              NO_SHOW                │       OTHER|null)
  [{bankName, alias,             CANCELLED              │     receiptNumber (nullable)
    accountNumber}])           cancelReason (REMOVED|   │     notes
paymentFrequency                 HOLIDAY|VACATION|null) │     periodStart / periodEnd (nullable)
paymentAmount                  typeId FK ──► SESSION_TYPES    paidAt (nullable)
notes                          fee (nullable)           │     createdAt / updatedAt
isActive (soft delete)         videoLink                │
createdAt / updatedAt          reminderSentAt (nullable)│
                               createdAt / updatedAt    │
                                        ◆───────────────┘

CLINICAL_NOTES                 SESSION_TYPES
──────────────                 ─────────────
id PK                          id PK
patientId FK ──► PATIENTS      name
sessionId FK (nullable)        duration (min)
date                           fee (0 = patient's own fee)
template (FREE|FIRST_         isOnline
  INTERVIEW|PROGRESS_SOAP|     isActive
  CLOSING)
content                        createdAt / updatedAt
createdAt / updatedAt

CLINIC_PROFILE (single row)   CALENDAR_EXCEPTIONS               SYNC_QUEUE (sqlite only, reserved)
──────────────                ───────────────────               ──────────
id PK                         id PK                             id PK, entityType, entityId,
clinicName                    kind (VACATION|EXTRA_HOLIDAY|     operation (CREATE|UPDATE|DELETE),
psychologistName                    WORKING_DAY)                payload (JSON), timestamp, synced
ruc, address, phone           startDate / endDate (YYYY-MM-DD,
nextReceiptNumber               inclusive)
noShowFeePercent              note, createdAt / updatedAt
defaultVideoLink
reminderTemplate
createdAt / updatedAt
```

Relationships:
- `patients` 1 : N `sessions` (FK `patientId`)
- `patients` 1 : N `payments` (FK `patientId`)
- `sessions` 1 : 0..1 `payments` (FK `sessionId`, charges created on attendance)
- `patients` 1 : N `clinical_notes`; a note may reference a session
- `session_types` 1 : N `sessions` (FK `typeId`, optional)
- national holidays are not stored: they are computed by `getParaguayHolidays(year)` in core
  and adjusted by `calendar_exceptions`
- legacy single-value columns `bankAccount`, `regularWeekDay`, `regularTime` are still read for
  old installs and converted to the JSON lists

> Note: all practice data lives on the device. The API + PostgreSQL schema
> (`packages/api-server/prisma/schema.prisma`) is a mirror meant for future sync and is currently
> behind the core model (see below).

## Project status / known limitations

Working: first-run setup, patients CRUD (no deactivate button yet), day-plan and week calendar with
Paraguayan holidays, vacations and birthdays, session scheduling and types, attendance with automatic
charges and no-show fee, account statement, payments with method, invoice status and receipts,
clinical notes, WhatsApp reminders, app lock with encrypted data, encrypted backups (web and desktop),
financial reports, three languages (choice persisted), and a Windows desktop app with a
one-click installer, automatic daily backups and auto-update (see [Desktop app](#desktop-app-windows-installer)).

> **Tip:** if the Metro dev server keeps serving old code after an edit, restart it with
> `npx expo start --web --clear` (file changes are sometimes missed on this disk).

Not working or incomplete:
- **Native (Android/iOS) storage is not encrypted** (sqlite); web/desktop data is.
- **Developer escrow is disabled until a key pair is generated** (`npm run escrow:keygen`).
- **Sync** is a stub — nothing is queued and "Sync now" does not contact the API.
- **API/Prisma** schema is out of date (missing session statuses, cancel reasons, birth date, phone,
  payment method/receipts, calendar exceptions, clinic profile, clinical notes, session types).
- **Backup on native** (Android/iOS) is not available yet.
- **Currency**, language and other settings are persisted in `localStorage` (web and desktop), not on native.
- **Desktop installer is unsigned** (free option): Windows SmartScreen warns on the first install.
- Holiday **decrees** for years after 2026 must be added to `DECREES` in
  `packages/core/src/domain/services/paraguayHolidays.ts` (or entered in the app as extra holiday /
  working day).

See [`AGENTS.md`](AGENTS.md) for contributor conventions and the full list.

## Security model (web and desktop)

- A random data key encrypts every table (`consientemente_enc_<table>`). It is stored only wrapped by:
  the password (PBKDF2-SHA256, 310k iterations), a one-time **recovery code**, and — if configured —
  the developer's **escrow public key** (RSA-OAEP-3072).
- **Developer recovery:** run `npm run escrow:keygen` once. It writes the private key to
  `~/.consientemente-escrow/private-key.jwk` (keep it offline and backed up, never commit it) and the
  public key to `packages/app/src/config/escrowPublicKey.json` (commit it). A professional who lost both
  password and recovery code downloads a *recovery request* from the lock screen; after verifying their
  identity run `npm run escrow:recover -- --request <file>` and send back the support key.
  Trade-off: whoever holds the private key can decrypt any vault whose device they obtain.

## Desktop app (Windows installer)

`desktop/` is an Electron shell around the exported web app. It gives the professional a one-click
installer (`Consientemente-Setup-x.y.z.exe`), keeps data out of the browser's "clear browsing data", writes
**automatic backups** and **updates itself** from GitHub Releases. Everything used is free (public repo,
GitHub Actions, GitHub Releases, `electron-updater`); there is no code signing.

- **Origin & data folder never change:** the app is served from `app://consientemente` and stores data in
  `%APPDATA%\Consientemente` (`productName`). localStorage — and so the encrypted vault — belongs to that
  origin and folder; changing either makes installed copies start empty.
- **Automatic backups:** once a day, on "Hacer copia ahora", and when the window closes, the renderer writes a
  *vault snapshot* (`consientemente-YYYY-MM-DD.vault-backup`: vault metadata + every encrypted table, still
  ciphertext) to a folder chosen in Settings (default `Documents\Consientemente\Copias de seguridad`; the
  newest 30 are kept). No password is stored: a snapshot opens with the password in use when it was taken, or
  the recovery code. Restore from Settings or from the lock/setup screen ("Restaurar una copia automática",
  also how a new PC gets the data back); a `before-restore` snapshot is taken first.
- **Updates:** the installed app checks GitHub Releases at start and every 4 h, downloads in the background,
  shows "Reiniciar y actualizar" and otherwise installs when closed.

### Releasing a new version

```bash
git tag v1.0.1 && git push origin v1.0.1
```

`.github/workflows/release.yml` runs the core tests and type-check, creates a **draft** release, and builds
the Windows installer (on `windows-latest`) and a Linux AppImage into it. Download the draft's `.exe`, try it
(a Windows PC or VM), then press **Publish release** on GitHub: only then do installed copies update
(electron-updater ignores drafts). A broken release can be un-published (back to draft) before people get it;
once installed, fix forward with a higher version.

First install for the professional: see [`docs/instalar.md`](docs/instalar.md) (SmartScreen "More info → Run
anyway", once). Free code signing is possible later through the SignPath Foundation (open-source projects).

### Local commands

```bash
npm run desktop:dev     # Electron window on the Expo dev server (run npm run app:web first)
npm run desktop:start   # build and open the app as installed (serves packages/app/dist via app://)
npm run desktop:pack    # unpacked build in desktop/release/ (Linux here)
npm run desktop:dist    # installer for this OS (the Windows .exe needs Windows or Wine: use the CI)
```

## Roadmap / next steps

Done: holidays (Ley 7544/2025), vacations, birthdays, attendance + automatic charges, WhatsApp reminders,
encrypted backups, app lock + encrypted data, payment method + receipts, clinical notes, reminders screen,
week view, session types + no-show fee, financial reports, Windows desktop app with automatic backups and
auto-update.

Next steps:

1. **First desktop release:** merge this branch, push tag `v1.0.0`, try the draft's `.exe` on a Windows PC,
   publish it, then install it at the practice following [`docs/instalar.md`](docs/instalar.md) (move the
   browser data with an encrypted backup) and choose a pendrive / OneDrive folder for automatic backups.
2. **Developer recovery key:** run `npm run escrow:keygen`, keep the private key offline, commit the public key.
3. **Electronic invoicing (SIFEN)** — see below.
4. **Informed consent and intake forms.**
5. **Patient deactivation button** (the `isActive` field exists, there is no UI).
6. **Cloud sync** — see below. Then multi-professional practices. Needs the Prisma schema brought up to date.
7. **Native (Android/iOS):** encryption (SQLCipher), backups and persisted settings.
8. **Every year:** add the Executive's holiday decrees to `DECREES[year]` in
   `packages/core/src/domain/services/paraguayHolidays.ts` (2027 when published).
9. Optional: free code signing through the SignPath Foundation to remove the SmartScreen warning.

### How SIFEN e-invoicing would work (point 3)

Paraguay's tax agency (DNIT, formerly SET) runs SIFEN. Each invoice is a *Documento Electrónico*: an XML
document (per DNIT's technical manual) with the practice's RUC and electronic *timbrado*, identified by a
44-digit **CDC**, **signed with the professional's qualified digital certificate**, and sent to SIFEN's web
service, which approves or rejects it. The patient receives the **KuDE** (printable version with a QR code
to verify it). In the app: store RUC/timbrado/establishment/point of issue in Settings, add the patient's
RUC/C.I. and name for the invoice, and add a "Facturar" action on paid payments that builds and signs the
XML, sends it (through the API server, since the certificate and SIFEN calls should not live in the browser),
saves the CDC and approval status on the payment (replacing today's manual "factura emitida" flag), and
prints the KuDE. Low-volume professionals can instead use DNIT's free invoicing portal; then the app would
only record the CDC. *Confirm the current obligation dates and requirements with DNIT or your accountant.*

### How cloud sync would work (point 6)

Every change is written to a local outbox (the existing `sync_queue` idea) with the record id, updatedAt
and a version. When online, the app pushes the outbox to the API and pulls changes since the last sync.
To keep health data private, records are **encrypted on the device with the vault key before upload**, so
the server stores only ciphertext ("zero-knowledge"); a second device joins by unlocking with the same
password/recovery code. Conflicts: last-write-wins per record, except clinical notes, which keep both
versions for the professional to merge. Needs: user accounts (login), the API schema brought up to date,
hosting with backups, and a review of Paraguayan personal-data rules before storing patient data online.

## Docker (no Node.js required)

Start everything (PostgreSQL, API, and the web app):

```bash
docker-compose up -d
```

| Service     | URL                          |
|-------------|------------------------------|
| Web App     | http://localhost:8081         |
| API Server  | http://localhost:3001         |
| PostgreSQL  | localhost:5432                |

Stop with:

```bash
docker-compose down
```

Rebuild after changes:

```bash
docker-compose up -d --build
```

## Local Development (requires Node.js)

Use **Node 18–22 LTS** with npm (Expo SDK 51 does not support newer Node versions).
On Arch Linux: `sudo pacman -S nodejs-lts-jod npm` (replaces the `nodejs` package).

```bash
# Install all workspaces
npm install

# Build the shared core (required before running the app or API, and after core changes)
npm run core:build

# Run core tests
npm test -w packages/core

# Start Expo in the browser
npm run app:web

# Start Expo dev server (native)
npm run app:dev

# Start PostgreSQL, then the API with hot-reload
npm run docker:up
npm run api:dev
```

## Prisma

```bash
npm run prisma:generate -w packages/api-server  # Regenerate Prisma client
npm run prisma:migrate -w packages/api-server   # Run pending migrations
```
