'use strict';

const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');

const { checkCredentials, requireAuth } = require('../auth');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: 'Слишком много попыток. Попробуйте через 15 минут.'
});

/* -------- GET /admin/login -------- */
router.get('/login', (req, res) => {
  if (req.session && req.session.user) return res.redirect('/admin');
  res.sendFile(path.join(__dirname, '..', 'views', 'login.html'));
});

/* -------- POST /admin/login -------- */
router.post('/login', loginLimiter, (req, res) => {
  const user = req.body && req.body.user;
  const pass = req.body && req.body.pass;

  if (!checkCredentials(user, pass)) {
    return res.redirect('/admin/login?error=1');
  }

  req.session.regenerate(err => {
    if (err) return res.status(500).send('Ошибка сессии');
    req.session.user = user;
    res.redirect('/admin');
  });
});

/* -------- POST /admin/logout -------- */
router.post('/logout', requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.redirect('/admin/login');
  });
});

/* -------- GET /admin -------- */
router.get('/', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'views', 'admin.html'));
});

module.exports = router;
