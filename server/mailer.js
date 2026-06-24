'use strict';

const nodemailer = require('nodemailer');

let transporter = null;
let enabled = false;

function init() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    console.warn('[mailer] SMTP не настроен (SMTP_HOST/USER/PASS пустые). Email уведомления отключены.');
    enabled = false;
    return;
  }

  transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE || 'true') === 'true',
    auth: { user, pass }
  });
  enabled = true;
  console.log(`[mailer] SMTP готов (${host})`);
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function bookingHtml(b) {
  const adminUrl = (process.env.PUBLIC_URL || '') + '/admin';
  return `
    <div style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; color:#1F1B19; max-width:560px;">
      <h2 style="font-family: Georgia, serif; font-weight:500; margin:0 0 16px;">Новая заявка №${b.id}</h2>
      <table style="border-collapse:collapse; width:100%; font-size:15px;">
        <tr><td style="padding:6px 0; color:#7A726E; width:120px;">Имя</td><td>${escapeHtml(b.name)}</td></tr>
        <tr><td style="padding:6px 0; color:#7A726E;">Телефон</td><td><a href="tel:${escapeHtml(b.phone)}">${escapeHtml(b.phone)}</a></td></tr>
        <tr><td style="padding:6px 0; color:#7A726E;">Услуга</td><td>${escapeHtml(b.service)}</td></tr>
        <tr><td style="padding:6px 0; color:#7A726E; vertical-align:top;">Комментарий</td><td>${escapeHtml(b.message || '—').replace(/\n/g, '<br>')}</td></tr>
        <tr><td style="padding:6px 0; color:#7A726E;">Получено</td><td>${escapeHtml(b.created_at)} UTC</td></tr>
      </table>
      ${adminUrl ? `<p style="margin-top:24px;"><a href="${adminUrl}" style="color:#C9A99B;">Открыть в админ-панели →</a></p>` : ''}
    </div>
  `;
}

async function sendNewBooking(booking) {
  if (!enabled) return { sent: false, reason: 'disabled' };

  const to   = process.env.NOTIFY_EMAIL;
  const from = process.env.FROM_EMAIL || process.env.SMTP_USER;
  if (!to) return { sent: false, reason: 'no_notify_email' };

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject: `Новая заявка №${booking.id} — ${booking.name}`,
      text: `Новая заявка №${booking.id}\n\n` +
            `Имя: ${booking.name}\n` +
            `Телефон: ${booking.phone}\n` +
            `Email: ${booking.email || '—'}\n` +
            `Услуга: ${booking.service}\n` +
            `Комментарий: ${booking.message || '—'}\n` +
            `Получено: ${booking.created_at} UTC`,
      html: bookingHtml(booking)
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('[mailer] sendNewBooking failed:', err.message);
    return { sent: false, reason: 'error', error: err.message };
  }
}

/* ============================================================
 * Подтверждение клиенту — отправляется на booking.email,
 * если клиент его указал.
 * ============================================================ */
function clientConfirmationHtml(b) {
  const siteUrl = process.env.PUBLIC_URL || '';
  return `
  <div style="background:#FAF7F4; padding:32px 16px; font-family:-apple-system,Segoe UI,Roboto,sans-serif; color:#1F1B19;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" width="560" style="max-width:560px; width:100%; background:#FFFFFF; border:1px solid #E8E0D9; border-radius:12px;">
      <tr>
        <td style="padding:40px 40px 16px;">
          <div style="display:inline-block; width:44px; height:44px; border-radius:50%; border:1px solid #1F1B19; text-align:center; line-height:42px; font-family:'Cormorant Garamond',Georgia,serif; font-size:15px; letter-spacing:0.05em;">A·S</div>
          <div style="font-family:'Inter',sans-serif; font-size:10px; letter-spacing:0.25em; text-transform:uppercase; color:#7A726E; margin-top:14px;">Anna Sokolova · Nail Studio</div>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 40px 0;">
          <h1 style="font-family:'Cormorant Garamond',Georgia,serif; font-weight:500; font-size:28px; line-height:1.2; color:#1F1B19; margin:0 0 16px;">
            ${escapeHtml(b.name)}, заявка принята
          </h1>
          <p style="font-size:15px; line-height:1.6; color:#3D3835; margin:0 0 24px;">
            Спасибо, что выбрали меня. Я свяжусь с&nbsp;вами по&nbsp;телефону
            <a href="tel:${escapeHtml(b.phone)}" style="color:#1F1B19; text-decoration:none; border-bottom:1px dashed #C9A99B;">${escapeHtml(b.phone)}</a>
            в&nbsp;течение часа в&nbsp;рабочее время (Пн–Сб, 10:00–20:00), чтобы подтвердить удобную дату.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:0 40px 16px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background:#F3EDE7; border-radius:8px; padding:20px 24px;">
            <tr>
              <td style="padding:6px 0;">
                <div style="font-size:11px; letter-spacing:0.18em; text-transform:uppercase; color:#7A726E; margin-bottom:4px;">Услуга</div>
                <div style="font-size:15px; color:#1F1B19;">${escapeHtml(b.service)}</div>
              </td>
            </tr>
            ${b.message ? `
            <tr>
              <td style="padding:14px 0 6px;">
                <div style="font-size:11px; letter-spacing:0.18em; text-transform:uppercase; color:#7A726E; margin-bottom:4px;">Ваш комментарий</div>
                <div style="font-size:14px; color:#3D3835; white-space:pre-wrap;">${escapeHtml(b.message)}</div>
              </td>
            </tr>` : ''}
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 40px 8px;">
          <p style="font-size:14px; line-height:1.6; color:#5A524E; margin:0 0 16px;">
            Если хотите ускорить — напишите мне напрямую:
          </p>
          <p style="font-size:14px; line-height:1.8; color:#1F1B19; margin:0;">
            📱 <a href="tel:+79110001122" style="color:#1F1B19;">+7&nbsp;(911)&nbsp;000-11-22</a><br>
            💬 WhatsApp · Telegram · Instagram
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:24px 40px 32px; border-top:1px solid #EFE7E0; margin-top:24px;">
          <div style="font-size:11px; letter-spacing:0.18em; text-transform:uppercase; color:#7A726E; margin-bottom:6px;">Адрес</div>
          <div style="font-size:14px; color:#3D3835; line-height:1.5;">Санкт-Петербург, ул.&nbsp;Большая Конюшенная, 12, кабинет&nbsp;4</div>
          ${siteUrl ? `<p style="margin:20px 0 0; font-size:13px;"><a href="${siteUrl}" style="color:#C9A99B; text-decoration:none;">${siteUrl.replace(/^https?:\/\//, '')}</a></p>` : ''}
        </td>
      </tr>
    </table>
    <p style="text-align:center; font-size:12px; color:#9A918C; margin:20px 0 0;">
      Это автоматическое подтверждение. Отвечать на&nbsp;него не&nbsp;нужно.
    </p>
  </div>
  `;
}

async function sendClientConfirmation(booking) {
  if (!enabled) return { sent: false, reason: 'disabled' };
  if (!booking.email) return { sent: false, reason: 'no_client_email' };

  const from = process.env.FROM_EMAIL || process.env.SMTP_USER;
  try {
    const info = await transporter.sendMail({
      from,
      to: booking.email,
      subject: 'Заявка принята · Anna Sokolova Nail Studio',
      text:
        `${booking.name}, спасибо за заявку!\n\n` +
        `Я свяжусь с вами по телефону ${booking.phone} в течение часа ` +
        `в рабочее время (Пн–Сб, 10:00–20:00), чтобы подтвердить удобную дату.\n\n` +
        `Услуга: ${booking.service}\n` +
        (booking.message ? `Ваш комментарий: ${booking.message}\n\n` : '\n') +
        `Если хотите ускорить — напишите напрямую в WhatsApp/Telegram.\n` +
        `Телефон: +7 (911) 000-11-22\n` +
        `Адрес: Санкт-Петербург, ул. Большая Конюшенная, 12, кабинет 4\n\n` +
        `— Анна Соколова`,
      html: clientConfirmationHtml(booking)
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('[mailer] sendClientConfirmation failed:', err.message);
    return { sent: false, reason: 'error', error: err.message };
  }
}

module.exports = { init, sendNewBooking, sendClientConfirmation, isEnabled: () => enabled };
