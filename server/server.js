'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const session = require('express-session');
const MemoryStore = require('memorystore')(session);

const mailer = require('./mailer');
const db = require('./db');
const bookingsRoute = require('./routes/bookings');
const adminRoute = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// За nginx/proxy — чтобы rate-limit видел реальный IP
app.set('trust proxy', 1);

// --- Security headers ---
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src':  ["'self'", "'unsafe-inline'"],     // inline-скрипты в admin.html / login.html
      'style-src':   ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src':    ["'self'", 'https://fonts.gstatic.com', 'data:'],
      'img-src':     ["'self'", 'data:', 'https://images.unsplash.com'],
      'connect-src': ["'self'"]
    }
  }
}));

app.use(compression());
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));

// --- Sessions (in-memory, очистка просроченных раз в сутки) ---
// Для одного админа этого достаточно. После рестарта сервера сессия
// «забывается» — мастер заходит заново.
app.use(session({
  store: new MemoryStore({ checkPeriod: 1000 * 60 * 60 * 24 }),
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: 'lax',
    maxAge: 1000 * 60 * 60 * 24 * 7  // 7 дней
  }
}));

// --- Routes ---
app.use('/api/bookings', bookingsRoute);
app.use('/admin', adminRoute);

// --- Static frontend (после маршрутов, чтобы не перехватить /admin) ---
app.use(express.static(path.join(__dirname, '..', 'public'), {
  index: 'index.html',
  maxAge: IS_PROD ? '1h' : 0
}));

// --- Error handler ---
app.use((err, req, res, next) => {
  console.error('[error]', err.stack || err.message);
  if (res.headersSent) return next(err);
  if (req.accepts('html') && !req.xhr) {
    return res.status(500).send('<h1>500 — Внутренняя ошибка</h1>');
  }
  res.status(500).json({ error: 'internal_error' });
});

// --- Boot ---
(async () => {
  try {
    await db.init();
  } catch (err) {
    console.error('[server] не удалось подключиться к БД:', err.message);
    console.error('[server] проверьте DATABASE_URL в .env');
    process.exit(1);
  }

  mailer.init();

  app.listen(PORT, () => {
    console.log(`[server] http://localhost:${PORT}  (NODE_ENV=${process.env.NODE_ENV || 'development'})`);
    console.log(`[server] mailer ${mailer.isEnabled() ? 'enabled' : 'DISABLED'}`);
  });
})();
