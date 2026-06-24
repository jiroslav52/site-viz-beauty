'use strict';

/**
 * PostgreSQL слой через `pg` (pure JS, без native-зависимостей).
 *
 * Подключение по строке DATABASE_URL вида:
 *   postgres://user:password@host:port/dbname
 *
 * Работает с любым Postgres-провайдером — Neon.tech, Supabase,
 * Render PG, локальный сервер.  Для облачных провайдеров с TLS
 * автоматически включается ssl: { rejectUnauthorized: false }.
 *
 * Таблица bookings создаётся при первом запуске (см. init()).
 */

const { Pool } = require('pg');

const STATUSES = ['new', 'confirmed', 'done', 'cancelled'];

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[db] DATABASE_URL не задан в .env — приложение не сможет работать с БД.');
}

// Для облачных провайдеров (Neon / Supabase / Render) URL содержит ?sslmode=require
// — node-postgres сам это распознаёт, но иногда нужен rejectUnauthorized: false.
const needSsl = /sslmode=require|neon\.tech|supabase\.co|render\.com/i.test(databaseUrl || '');

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: needSsl ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000
});

pool.on('error', err => {
  console.error('[db] неожиданная ошибка пула:', err.message);
});

/* ------------------------------------------------------------------ */
/*  Миграция                                                          */
/* ------------------------------------------------------------------ */

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bookings (
      id          SERIAL PRIMARY KEY,
      name        TEXT        NOT NULL,
      phone       TEXT        NOT NULL,
      email       TEXT,
      service     TEXT        NOT NULL,
      message     TEXT,
      status      TEXT        NOT NULL DEFAULT 'new',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      ip          TEXT,
      user_agent  TEXT
    );
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_status  ON bookings(status);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);`);
  console.log('[db] PostgreSQL подключён, таблица bookings готова.');
}

/* ------------------------------------------------------------------ */
/*  CRUD                                                              */
/* ------------------------------------------------------------------ */

async function createBooking(data) {
  const { rows } = await pool.query(
    `INSERT INTO bookings (name, phone, email, service, message, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.name,
      data.phone,
      data.email || null,
      data.service,
      data.message || null,
      data.ip || null,
      data.user_agent || null
    ]
  );
  return rows[0];
}

async function listBookings({ status = null, limit = 100, offset = 0 } = {}) {
  const { rows } = await pool.query(
    `SELECT * FROM bookings
     WHERE ($1::TEXT IS NULL OR status = $1)
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [status, limit, offset]
  );
  return rows;
}

async function getBookingById(id) {
  const { rows } = await pool.query(`SELECT * FROM bookings WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function updateBookingStatus(id, status) {
  if (!STATUSES.includes(status)) return null;
  const { rows } = await pool.query(
    `UPDATE bookings
     SET status = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );
  return rows[0] || null;
}

async function getStats() {
  const { rows } = await pool.query(`
    SELECT
      COUNT(*)                              ::INT AS total,
      COUNT(*) FILTER (WHERE status='new')      ::INT AS "new",
      COUNT(*) FILTER (WHERE status='confirmed')::INT AS confirmed,
      COUNT(*) FILTER (WHERE status='done')     ::INT AS done,
      COUNT(*) FILTER (WHERE status='cancelled')::INT AS cancelled
    FROM bookings;
  `);
  return rows[0];
}

module.exports = {
  pool,
  STATUSES,
  init,
  createBooking,
  listBookings,
  getBookingById,
  updateBookingStatus,
  getStats
};
