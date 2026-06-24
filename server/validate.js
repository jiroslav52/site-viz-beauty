'use strict';

const SERVICES = [
  'Классический маникюр',
  'Маникюр + покрытие гель-лаком',
  'Наращивание',
  'Дизайн / роспись',
  'Не уверена — подскажите'
];

const PHONE_RE = /^\+?\d[\d\s\-()]{8,18}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizePhone(raw) {
  if (typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8') && digits.length === 11) digits = '7' + digits.slice(1);
  if (digits.length === 10) digits = '7' + digits;
  return '+' + digits;
}

function validateBooking(body) {
  const errors = {};
  const out = {};

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length < 1 || name.length > 80) {
    errors.name = 'Укажите имя (до 80 символов).';
  } else {
    out.name = name;
  }

  const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!phoneRaw || !PHONE_RE.test(phoneRaw)) {
    errors.phone = 'Укажите корректный телефон.';
  } else {
    out.phone = normalizePhone(phoneRaw);
  }

  const service = typeof body.service === 'string' ? body.service.trim() : '';
  if (!SERVICES.includes(service)) {
    errors.service = 'Выберите услугу из списка.';
  } else {
    out.service = service;
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (message.length > 500) {
    errors.message = 'Комментарий слишком длинный (макс. 500 символов).';
  } else {
    out.message = message || null;
  }

  // email — опциональный, но если задан, должен быть валидным
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email) {
    out.email = null;
  } else if (email.length > 120 || !EMAIL_RE.test(email)) {
    errors.email = 'Проверьте email-адрес.';
  } else {
    out.email = email.toLowerCase();
  }

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: out
  };
}

module.exports = { validateBooking, normalizePhone, SERVICES };
