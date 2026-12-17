const { Pool } = require('pg');
require('dotenv').config();

const isSupabaseUrl =
  typeof process.env.DATABASE_URL === 'string' &&
  (process.env.DATABASE_URL.includes('supabase.com') ||
    process.env.DATABASE_URL.includes('supabase.co'));

const isSupabaseHost =
  typeof process.env.PGHOST === 'string' &&
  (process.env.PGHOST.includes('supabase.com') ||
    process.env.PGHOST.includes('supabase.co'));

const useSsl = isSupabaseUrl || isSupabaseHost;

const poolConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    }
  : {
      user: process.env.PGUSER,
      host: process.env.PGHOST,
      database: process.env.PGDATABASE,
      password: process.env.PGPASSWORD,
      port: Number(process.env.PGPORT) || 5432,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    };

const pool = new Pool(poolConfig);

module.exports = pool;