import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrate() {
  if (!env.databaseUrl) {
    console.log('[migrate] DATABASE_URL não definido — usando SQLite local (auto-inicializado).');
    return;
  }

  const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const pool = new Pool({
    connectionString: env.databaseUrl,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await pool.query(sql);
    console.log('[migrate] Schema PostgreSQL aplicado com sucesso!');
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('[migrate] Erro ao aplicar schema:', err);
  process.exit(1);
});
