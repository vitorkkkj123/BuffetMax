import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SQLITE_INIT_SQL = `
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    buffet_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS packages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    price_per_guest REAL NOT NULL CHECK (price_per_guest >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_packages_user ON packages(user_id);

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT,
    event_date TEXT NOT NULL,
    setup_time TEXT,
    start_time TEXT,
    location TEXT NOT NULL,
    guests_count INTEGER NOT NULL CHECK (guests_count > 0),
    menu_summary TEXT,
    operational_notes TEXT,
    status TEXT NOT NULL DEFAULT 'ORÇADO'
      CHECK (status IN ('ORÇADO', 'SINAL_PAGO', 'SEMANA_EVENTO', 'CONCLUIDO')),
    total_value REAL NOT NULL CHECK (total_value >= 0),
    deposit_paid REAL NOT NULL DEFAULT 0 CHECK (deposit_paid >= 0),
    slots_waiter INTEGER NOT NULL DEFAULT 0 CHECK (slots_waiter >= 0),
    slots_kitchen INTEGER NOT NULL DEFAULT 0 CHECK (slots_kitchen >= 0),
    slots_bar INTEGER NOT NULL DEFAULT 0 CHECK (slots_bar >= 0),
    public_token TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_events_user_date ON events(user_id, event_date);

  CREATE TABLE IF NOT EXISTS event_payments (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    amount REAL NOT NULL CHECK (amount > 0),
    method TEXT NOT NULL CHECK (method IN ('PIX', 'CARTAO', 'DINHEIRO', 'TRANSFERENCIA')),
    note TEXT,
    paid_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_payments_event ON event_payments(event_id);

  CREATE TABLE IF NOT EXISTS quotes (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    package_name TEXT NOT NULL,
    price_per_guest REAL NOT NULL CHECK (price_per_guest >= 0),
    extras_json TEXT NOT NULL DEFAULT '[]',
    extras_total REAL NOT NULL DEFAULT 0 CHECK (extras_total >= 0),
    deposit_percentage REAL NOT NULL DEFAULT 0.50,
    calculated_total REAL NOT NULL CHECK (calculated_total >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS staff_members (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('GARCOM', 'COZINHA', 'BARMAN')),
    phone TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_staff_assignments (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    staff_member_id TEXT NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
    assigned_role TEXT NOT NULL CHECK (assigned_role IN ('GARCOM', 'COZINHA', 'BARMAN')),
    confirmation_status TEXT NOT NULL DEFAULT 'PENDENTE'
      CHECK (confirmation_status IN ('PENDENTE', 'CONFIRMADO', 'RECUSADO')),
    invite_token TEXT NOT NULL UNIQUE,
    responded_at TEXT,
    UNIQUE (event_id, staff_member_id)
  );

  CREATE INDEX IF NOT EXISTS idx_assignments_token ON event_staff_assignments(invite_token);
`;

let pool = null;
let sqliteDb = null;

async function getSqliteDb() {
  if (sqliteDb) return sqliteDb;
  const { DatabaseSync } = await import('node:sqlite');
  const dbFile = env.sqlitePath || path.resolve(__dirname, '../../data/buffetmax.db');
  if (dbFile !== ':memory:') {
    fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  }
  sqliteDb = new DatabaseSync(dbFile);
  if (dbFile !== ':memory:') {
    sqliteDb.exec('PRAGMA journal_mode = WAL;');
  }
  sqliteDb.exec(SQLITE_INIT_SQL);
  const cols = sqliteDb.prepare('PRAGMA table_info(events)').all();
  if (!cols.some((c) => c.name === 'public_token')) {
    sqliteDb.exec('ALTER TABLE events ADD COLUMN public_token TEXT');
  }
  return sqliteDb;
}

function getPgPool() {
  if (pool) return pool;
  pool = new Pool({
    connectionString: env.databaseUrl,
    max: 5,
    ssl: env.nodeEnv === 'production' ? { rejectUnauthorized: false } : false
  });
  return pool;
}

/**
 * Converte placeholders posicionais ($1, $2...) para '?' do SQLite,
 * preservando a ordem exata em que aparecem na query.
 */
function prepareSqliteQuery(sql, params) {
  const orderedParams = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_, indexStr) => {
    const idx = Number(indexStr) - 1;
    const val = params[idx];
    orderedParams.push(typeof val === 'boolean' ? (val ? 1 : 0) : val);
    return '?';
  });
  return { convertedSql, orderedParams };
}

export async function query(sql, params = []) {
  if (env.databaseUrl) {
    return getPgPool().query(sql, params);
  }

  const db = await getSqliteDb();
  const { convertedSql, orderedParams } = prepareSqliteQuery(sql, params);
  const trimmed = convertedSql.trim().toUpperCase();
  const returnsRows =
    trimmed.startsWith('SELECT') ||
    trimmed.startsWith('WITH') ||
    /\bRETURNING\b/i.test(convertedSql);

  const stmt = db.prepare(convertedSql);
  if (returnsRows) {
    const rows = stmt.all(...orderedParams);
    return { rows, rowCount: rows.length };
  }
  const info = stmt.run(...orderedParams);
  return { rows: [], rowCount: info.changes ?? 0 };
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
}
