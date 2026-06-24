# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Команды

```powershell
npm install              # установка зависимостей (pure-JS, без build tools)
npm start                # node server/server.js
npm run dev              # node --watch server/server.js (auto-reload на изменения)
npm run hash             # сгенерировать bcrypt-хэш пароля для ADMIN_PASS_HASH
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"  # SESSION_SECRET
```

**Чтобы запустить локально:** `copy .env.example .env` → отредактировать `SESSION_SECRET` + `ADMIN_PASS_HASH` → `node server\server.js` → http://localhost:3000 (сайт) и /admin (логин из .env).

**Тестов нет.** Проверка — ручная через `curl` / `Invoke-WebRequest` на эндпоинты, плюс открыть в браузере. См. секцию Verification в `README.md` для типичных smoke-сценариев.

## Архитектура

**Назначение проекта:** одностраничный сайт-визитка для частного мастера маникюра + минимальное Node.js-приложение для приёма заявок и админ-панель. Полное описание API/безопасности/деплоя — в `README.md`.

### Принципы стека (важно соблюдать)

- **No build step, no frameworks.** Vanilla JS на фронте, CommonJS на бэке. Никаких TS, Vite, React, Webpack. Если задача требует фреймворка — сначала обсудить с пользователем.
- **БД — PostgreSQL** через `pg` (pure JS, без native-сборки). Подключение по строке `DATABASE_URL` из `.env`; провайдер любой (Neon / Supabase / Render / локальный). Миграция создаётся автоматически в `db.init()` при старте сервера.
- **No native build dependencies.** `pg` устанавливается без `node-gyp`. Для сессий используем `memorystore` (не `connect-sqlite3`). Если нужны новые зависимости — проверять, что pure JS, иначе `npm install` сломается на свежем Node без Visual Studio Build Tools.
- **Single SMTP transport** в `server/mailer.js`. Если нужны новые email-сценарии — добавлять функции в этот же модуль, переиспользуя `transporter` и `escapeHtml`.

### Pipeline заявки `POST /api/bookings`

Все этапы выполняются в `server/routes/bookings.js`. Порядок и роль каждого слоя:

1. `submitLimiter` (express-rate-limit) — 5 req/10мин с IP, иначе 429
2. Honeypot — если в body есть непустой `website`, возвращаем 200 OK **без** записи в БД (молча отбрасываем ботов)
3. `validateBooking()` из `server/validate.js` — нормализация телефона в `+7XXXXXXXXXX`, regex email (опционально), enum-проверка услуги. На 400 возвращается `{ error: 'validation_failed', fields: { поле: 'текст' } }` — фронт показывает первое поле в toast'е
4. `await db.createBooking()` — INSERT в PostgreSQL через `pg.Pool`, возвращает строку с `id` (SERIAL)
5. **Два email** отправляются параллельно и НЕ блокируют ответ клиенту (.then без await): `sendNewBooking` (мастеру всегда) и `sendClientConfirmation` (клиенту только если `booking.email`)
6. 201 с `{ ok: true, id }` → фронт показывает toast «Спасибо!»

### Дизайн-система

Все стили сайта **и** админки в `public/styles.css` — он подключается обоими (`/styles.css` обслуживается Express как статика, `server/views/admin.html` и `login.html` тоже на него ссылаются).

Файл разделён на 9 пронумерованных секций (Tokens / Reset / Layout / Typography / Components / Sections / Footer / Motion / Form Submit). При добавлении компонента — использовать переменные из `:root` (`--color-*`, `--space-*`, `--fs-*`, `--radius-*`, `--ease-*`), не вводить новые цвета вне токенов.

Палитра: 60/30/10 (`#FAF7F4` фон → `#F3EDE7` акцентные секции → `#C9A99B` акцент). Типография: Cormorant Garamond serif для заголовков, Inter sans для текста.

### Reveal-анимации

`public/script.js` навешивает классы `.reveal` / `.stagger` через `IntersectionObserver` на блоки по селекторам. Сами анимации описаны в `styles.css` секция 8, обёрнутая в `@media (prefers-reduced-motion: no-preference)` — пользователи с reduce motion получают статику. Если добавляешь секцию с reveal — добавь её селектор в массивы `revealSelectors` / `staggerSelectors` в `script.js`.

### Аутентификация админки

Один админ-пользователь, без БД пользователей. `ADMIN_USER` (plaintext) и `ADMIN_PASS_HASH` (bcrypt 12 rounds) живут только в `.env`. `server/auth.js` экспортирует `checkCredentials()` и `requireAuth` middleware — последний редиректит HTML-запросы на `/admin/login`, а XHR/JSON отдаёт 401.

Сессии **in-memory** через `memorystore` — после рестарта сервера админ заходит заново. Это осознанный выбор для одного админа.

CSRF-защита для админских PATCH — обязательный заголовок `X-Requested-With: fetch`. Браузеры не отправляют его cross-origin без CORS-preflight, что и нужно. Любой новый mutating admin-эндпоинт должен проверять этот заголовок.

### Структура /admin

`server/views/admin.html` — один standalone HTML с inline JS (без модулей и сборки). При загрузке:
1. `fetch('/api/bookings')` (с куки) → если 401 → редирект на /login
2. Рендер stats + таблицы строками HTML через шаблонные строки + `esc()` для экранирования
3. PATCH `/api/bookings/:id` на смену статуса через `<select onchange>` с заголовком `X-Requested-With: fetch`

На мобиле таблица превращается в карточки через CSS `display: block` + `data-label` атрибуты у `<td>`.

## Windows / PowerShell нюансы

- Проект разрабатывается и запускается на Windows; пути в плане и README — `d:\site-viz-beauty\...`.
- Если PowerShell ругается на `npm` ошибкой `UnauthorizedAccess`, причина — execution policy блокирует `npm.ps1`. Решение: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` (одна команда, безопасно). Альтернатива — всегда вызывать `node` напрямую (`node server\server.js`, `node scripts\hash.js`), минуя npm-обёртки.
- При запуске сервера на занятом порту 3000 (типично — пользователь оставил окно) — использовать `$env:PORT='3001'; node server/server.js` для smoke-тестов, не убивая чужой процесс.

## Что обновлять при изменении функционала

При добавлении новых полей в заявку нужно тронуть **семь** файлов в этом порядке (см. предыдущий план в `~\.claude\plans\` как образец):

1. `server/validate.js` — валидация поля
2. `server/db.js` — добавить колонку в `CREATE TABLE` (init), в INSERT createBooking, ничего не нужно для существующих строк (`ALTER TABLE` руками или через миграцию — `CREATE TABLE IF NOT EXISTS` не сработает на уже существующей таблице)
3. `server/mailer.js` — добавить в HTML/text шаблоны писем
4. `server/routes/bookings.js` — обычно изменений не требует
5. `public/index.html` — поле в форме `#bookingForm`
6. `public/script.js` — пробросить в `data` объект перед `fetch`
7. `server/views/admin.html` — колонка в таблице и в шапке `<thead>`

## Не делать

- Не использовать `better-sqlite3`, `sqlite3`, `bcrypt` (native) — на свежем Node без build tools `npm install` упадёт. Используем `pg` (pure JS) и `bcryptjs`.
- Не вводить ORM (Prisma / Sequelize / Drizzle) без явной просьбы — все запросы plain SQL через `pool.query()`, это даёт читаемые миграции и не тянет лишнего веса.
- Не вводить новый CSS-фреймворк (Tailwind, Bootstrap) — дизайн-система уже на токенах.
- Не коммитить `.env` (там DATABASE_URL с паролем) — уже в `.gitignore`.
