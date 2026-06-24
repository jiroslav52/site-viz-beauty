'use strict';

const express = require('express');
const rateLimit = require('express-rate-limit');

const db = require('../db');
const { validateBooking } = require('../validate');
const { requireAuth } = require('../auth');
const mailer = require('../mailer');

const router = express.Router();

// 5 заявок с одного IP за 10 минут
const submitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'rate_limited', detail: 'Слишком много заявок. Попробуйте через 10 минут.' }
});

/* -------- POST /api/bookings — приём заявки (публичный) -------- */
router.post('/', submitLimiter, async (req, res, next) => {
  try {
    // honeypot: если бот заполнил скрытое поле — притворяемся, что приняли
    if (req.body && typeof req.body.website === 'string' && req.body.website.trim() !== '') {
      return res.status(200).json({ ok: true });
    }

    const { ok, errors, data } = validateBooking(req.body || {});
    if (!ok) {
      return res.status(400).json({ error: 'validation_failed', fields: errors });
    }

    const booking = await db.createBooking({
      ...data,
      ip: req.ip,
      user_agent: (req.get('user-agent') || '').slice(0, 255)
    });

    console.log(`[bookings] new #${booking.id} — ${booking.name}, ${booking.phone}${booking.email ? ', ' + booking.email : ''}`);

    // Письма отправляем НЕ блокируя ответ клиенту (оба асинхронно)
    mailer.sendNewBooking(booking).then(result => {
      if (!result.sent) console.warn(`[bookings] master email not sent: ${result.reason}`);
      else console.log(`[bookings] master notified (#${booking.id})`);
    });

    mailer.sendClientConfirmation(booking).then(result => {
      if (result.sent) console.log(`[bookings] client ack sent (#${booking.id} → ${booking.email})`);
      else if (result.reason === 'no_client_email') console.log(`[bookings] client ack skipped: no email (#${booking.id})`);
      else console.warn(`[bookings] client ack failed: ${result.reason}`);
    });

    res.status(201).json({ ok: true, id: booking.id });
  } catch (err) { next(err); }
});

/* -------- GET /api/bookings — список (только админ) -------- */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const status = req.query.status && req.query.status !== 'all' ? String(req.query.status) : null;
    const limit  = Math.min(Number(req.query.limit) || 100, 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const [items, stats] = await Promise.all([
      db.listBookings({ status, limit, offset }),
      db.getStats()
    ]);
    res.json({ items, stats });
  } catch (err) { next(err); }
});

/* -------- PATCH /api/bookings/:id — смена статуса (только админ) -------- */
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    // лёгкая защита от CSRF — наш JS добавляет этот заголовок
    if (req.get('x-requested-with') !== 'fetch') {
      return res.status(403).json({ error: 'forbidden' });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'bad_id' });
    }
    const status = req.body && req.body.status;
    if (!db.STATUSES.includes(status)) {
      return res.status(400).json({ error: 'bad_status', allowed: db.STATUSES });
    }
    const updated = await db.updateBookingStatus(id, status);
    if (!updated) return res.status(404).json({ error: 'not_found' });
    res.json({ ok: true, booking: updated });
  } catch (err) { next(err); }
});

module.exports = router;
