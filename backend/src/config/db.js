const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL?.trim();

const isSupabaseUrl =
  typeof connectionString === 'string' &&
  (connectionString.includes('supabase.com') ||
    connectionString.includes('supabase.co') ||
    connectionString.includes('pooler.supabase'));

const isSupabaseHost =
  typeof process.env.PGHOST === 'string' &&
  (process.env.PGHOST.includes('supabase.com') ||
    process.env.PGHOST.includes('supabase.co') ||
    process.env.PGHOST.includes('pooler.supabase'));

const useSsl =
  isSupabaseUrl || isSupabaseHost || process.env.PGSSLMODE === 'require';

let poolConfig;

if (connectionString) {
  poolConfig = {
    connectionString,
    max: 3,
    connectionTimeoutMillis: 10000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
} else {
  if (!process.env.PGHOST || !process.env.PGUSER || !process.env.PGDATABASE) {
    throw new Error(
      'Konfigurasi database belum lengkap: set DATABASE_URL atau PGHOST, PGUSER, PGDATABASE, PGPASSWORD.'
    );
  }

  poolConfig = {
    user: process.env.PGUSER,
    host: process.env.PGHOST,
    database: process.env.PGDATABASE,
    password: process.env.PGPASSWORD,
    port: Number(process.env.PGPORT) || 6543,
    max: 3,
    connectionTimeoutMillis: 10000,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

const pool = new Pool(poolConfig);

module.exports = pool;