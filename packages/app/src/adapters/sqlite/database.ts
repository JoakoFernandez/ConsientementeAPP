import * as SQLite from "expo-sqlite";

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync("consientemente.db");
    await initializeDatabase(db);
    await migrateDatabase(db);
  }
  return db;
}

async function ensureColumn(database: SQLite.SQLiteDatabase, table: string, column: string, definition: string): Promise<void> {
  try {
    const rows: any[] = await database.getAllAsync(`PRAGMA table_info(${table})`);
    if (rows.some((r) => r.name === column)) return;
    await database.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  } catch {
    // column already exists or table not present; ignore
  }
}

async function migrateDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  // Bring older installations in line with the current schema.
  await ensureColumn(database, "patients", "bankAccounts", "TEXT");
  await ensureColumn(database, "patients", "regularSchedules", "TEXT");
  await ensureColumn(database, "patients", "regularWeekDay", "TEXT");
  await ensureColumn(database, "patients", "regularTime", "TEXT");
  await ensureColumn(database, "payments", "invoiceStatus", "TEXT DEFAULT 'PENDING'");
  await ensureColumn(database, "sessions", "cancelReason", "TEXT");
  await ensureColumn(database, "patients", "birthDate", "TEXT");
  await ensureColumn(database, "payments", "sessionId", "TEXT");
  await ensureColumn(database, "patients", "phone", "TEXT DEFAULT ''");
  await ensureColumn(database, "payments", "method", "TEXT");
  await ensureColumn(database, "sessions", "typeId", "TEXT");
  await ensureColumn(database, "sessions", "fee", "REAL");
  await ensureColumn(database, "sessions", "videoLink", "TEXT DEFAULT ''");
  await ensureColumn(database, "sessions", "reminderSentAt", "TEXT");
  await ensureColumn(database, "payments", "receiptNumber", "INTEGER");
  for (const [column, definition] of [
    ["ruc", "TEXT DEFAULT ''"], ["address", "TEXT DEFAULT ''"], ["phone", "TEXT DEFAULT ''"],
    ["nextReceiptNumber", "INTEGER DEFAULT 1"], ["noShowFeePercent", "REAL DEFAULT 0"],
    ["defaultVideoLink", "TEXT DEFAULT ''"], ["reminderTemplate", "TEXT DEFAULT ''"],
  ]) {
    await ensureColumn(database, "clinic_profile", column, definition);
  }
}

async function initializeDatabase(database: SQLite.SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      dni TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      bankAccount TEXT,
      bankAccounts TEXT,
      ageCategory TEXT NOT NULL,
      age INTEGER NOT NULL,
      birthDate TEXT,
      parentsNames TEXT NOT NULL,
      regularWeekDay TEXT,
      regularTime TEXT,
      regularSchedules TEXT,
      paymentFrequency TEXT NOT NULL,
      paymentAmount REAL NOT NULL,
      notes TEXT DEFAULT '',
      isActive INTEGER DEFAULT 1,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      patientId TEXT NOT NULL,
      date TEXT NOT NULL,
      duration INTEGER NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT DEFAULT 'SCHEDULED',
      cancelReason TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (patientId) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      patientId TEXT NOT NULL,
      sessionId TEXT,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      frequency TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      invoiceStatus TEXT DEFAULT 'PENDING',
      notes TEXT DEFAULT '',
      periodStart TEXT,
      periodEnd TEXT,
      paidAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (patientId) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      entityType TEXT NOT NULL,
      entityId TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      synced INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS calendar_exceptions (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      startDate TEXT NOT NULL,
      endDate TEXT NOT NULL,
      note TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clinical_notes (
      id TEXT PRIMARY KEY,
      patientId TEXT NOT NULL,
      sessionId TEXT,
      date TEXT NOT NULL,
      template TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (patientId) REFERENCES patients(id)
    );

    CREATE TABLE IF NOT EXISTS session_types (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      duration INTEGER NOT NULL,
      fee REAL NOT NULL DEFAULT 0,
      isOnline INTEGER NOT NULL DEFAULT 0,
      isActive INTEGER NOT NULL DEFAULT 1,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clinic_profile (
      id TEXT PRIMARY KEY,
      clinicName TEXT NOT NULL,
      psychologistName TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
  `);
}
