'use strict';

const bcrypt = require('bcryptjs');

function checkCredentials(user, pass) {
  const adminUser = process.env.ADMIN_USER;
  const adminHash = process.env.ADMIN_PASS_HASH;

  if (!adminUser || !adminHash) {
    console.warn('[auth] ADMIN_USER / ADMIN_PASS_HASH не заданы — вход в админку невозможен.');
    return false;
  }
  if (typeof user !== 'string' || typeof pass !== 'string') return false;
  if (user !== adminUser) return false;
  try {
    return bcrypt.compareSync(pass, adminHash);
  } catch (err) {
    console.error('[auth] bcrypt compare failed:', err.message);
    return false;
  }
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (req.accepts('html') && !req.xhr) {
    return res.redirect('/admin/login');
  }
  return res.status(401).json({ error: 'unauthorized' });
}

module.exports = { checkCredentials, requireAuth };
