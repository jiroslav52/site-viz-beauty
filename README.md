# Anna Sokolova — Nail Studio

Сайт-визитка частного мастера маникюра с приёмом онлайн-заявок и админ-панелью.

- **Frontend:** статика в `public/` (HTML + CSS + vanilla JS)
- **Backend:** Node.js 18+ / Express 4
- **БД:** PostgreSQL (через `pg` — pure JS, без build tools). Подходит любой провайдер: Neon, Supabase, Render, локальный
- **Уведомления:** Nodemailer (SMTP) — клиенту и мастеру
- **Админка:** `/admin` — простой логин/пароль, список заявок, смена статусов

---

## Быстрый старт (локально)

### 1. Установить Node.js

Скачать LTS-версию (20 или новее) с [nodejs.org](https://nodejs.org/) и установить. Проверить:

```powershell
node --version
npm --version
```

### 2. Установить зависимости

```powershell
cd d:\site-viz-beauty
npm install
```

> Все зависимости — чистый JS, никакой компиляции и Visual Studio не нужно. Установка занимает 10–20 секунд.

### 3. Получить PostgreSQL (Neon.tech — бесплатно, 1 минута)

1. Зайти на [neon.tech](https://neon.tech/) → **Sign up** (через GitHub/Google).
2. **Create a project** → выбрать ближайший регион (для РФ — Frankfurt или Stockholm) → Create.
3. На странице проекта: **Connection Details** → скопировать строку из поля «Connection string» (выглядит как `postgres://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require`).

> Альтернативы — [Supabase](https://supabase.com/) (то же самое, бесплатный tier), [Render PostgreSQL](https://render.com/) или локальная установка Postgres. Любой провайдер подходит — отдаёт ту же `connection string`.

### 4. Создать `.env`

```powershell
copy .env.example .env
```

Открыть `.env` и заполнить:

- **`DATABASE_URL`** — connection string из шага 3 (вставить целиком, вместе с `?sslmode=require`).
- **`SESSION_SECRET`** — длинная случайная строка. Сгенерировать:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- **`ADMIN_USER`** — логин для входа в админку.
- **`ADMIN_PASS_HASH`** — bcrypt-хэш пароля. Получить:
  ```powershell
  npm run hash
  ```
  Скрипт спросит пароль и напечатает строку `ADMIN_PASS_HASH=...` — её надо вставить в `.env`.
- **SMTP** — данные почтового сервиса (см. ниже).
- **`NOTIFY_EMAIL`** — адрес, куда приходят заявки.

### 5. Запустить

```powershell
npm run dev      # с автоперезагрузкой
# или
npm start        # обычный запуск
```

Открыть [http://localhost:3000](http://localhost:3000).

При первом запуске сервер автоматически создаёт таблицу `bookings` в PostgreSQL (`CREATE TABLE IF NOT EXISTS`) — никаких ручных миграций.

---

## SMTP — как настроить

Для отправки писем нужен SMTP-доступ. Обычный пароль аккаунта почти всегда **не подходит** — нужны «пароли приложений».

### Yandex 360 (бизнес)
1. ID → «Управление учётной записью» → Безопасность → Пароли приложений → Создать.
2. В `.env`:
   ```env
   SMTP_HOST=smtp.yandex.ru
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=anna@example.ru
   SMTP_PASS=сгенерированный-пароль-приложения
   ```

### Gmail
1. Включить 2FA на аккаунте.
2. [App Passwords](https://myaccount.google.com/apppasswords) → создать пароль для «Mail».
3. В `.env`: `SMTP_HOST=smtp.gmail.com`, остальное аналогично.

### Тестово (Mailtrap)
[Mailtrap.io](https://mailtrap.io/) — sandbox без реальной отправки.
```env
SMTP_HOST=sandbox.smtp.mailtrap.io
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=ваш-логин-из-Mailtrap
SMTP_PASS=ваш-пароль-из-Mailtrap
```

> Если SMTP не настроен — сервер запустится, заявки будут сохраняться в БД, но письма не уйдут. В логе появится `[mailer] SMTP не настроен ...`.

---

## Структура проекта

```
d:\site-viz-beauty\
├── public/                  публичная статика
│   ├── index.html
│   ├── styles.css
│   └── script.js
├── server/
│   ├── server.js            точка входа Express
│   ├── db.js                PostgreSQL (pg pool, миграция при старте)
│   ├── mailer.js            Nodemailer
│   ├── auth.js              bcrypt + сессии
│   ├── validate.js          валидация заявки
│   ├── routes/
│   │   ├── bookings.js      POST/GET/PATCH /api/bookings
│   │   └── admin.js         /admin/login, /admin
│   └── views/
│       ├── login.html
│       └── admin.html
├── scripts/
│   └── hash.js              утилита bcrypt-хэша
├── data/                    .gitignore — файлы БД
├── .env                     .gitignore — секреты
├── .env.example             шаблон
├── package.json
└── README.md
```

---

## API

| Метод | URL | Доступ | Назначение |
|---|---|---|---|
| `GET` | `/` и `/*` | публично | статика из `public/` |
| `POST` | `/api/bookings` | публично, rate-limit 5/10мин | приём заявки |
| `GET` | `/api/bookings?status=` | админ | JSON-список + сводка |
| `PATCH` | `/api/bookings/:id` | админ, нужен `X-Requested-With: fetch` | смена статуса |
| `GET` | `/admin/login` | публично | форма логина |
| `POST` | `/admin/login` | публично, rate-limit 5/15мин | проверка пароля |
| `POST` | `/admin/logout` | админ | выход |
| `GET` | `/admin` | админ | страница со списком |

Статусы заявки: `new`, `confirmed`, `done`, `cancelled`.

---

## Безопасность

- **Honeypot** в форме (скрытое поле `website`) — боты ловятся молча.
- **Rate-limit** на отправку формы и логин админа (express-rate-limit).
- **bcrypt** (12 rounds) для пароля админа — хэш только в `.env`, не в коде.
- **Helmet** — security headers (CSP, X-Frame-Options, etc.).
- **Сессии** в httpOnly + Secure (в проде) + SameSite=Lax cookie. Хранятся в памяти (для одного админа этого достаточно — после рестарта сервера админ заходит заново).
- **CSRF** для админских PATCH — обязательный заголовок `X-Requested-With: fetch`.
- **Валидация** заявки на сервере (имя, телефон-regex, enum-услуга, ≤500 символов).

---

## Deploy

### Вариант A — VPS (Beget / Reg.ru / Timeweb / Hetzner)

1. Установить Node.js 20+, nginx, certbot.
2. Залить проект (`git clone` или `scp`), `npm ci --omit=dev`.
3. Создать `.env` на сервере (NODE_ENV=production, реальный SESSION_SECRET, SMTP).
4. Поставить **pm2** глобально и запустить:
   ```bash
   npm i -g pm2
   pm2 start server/server.js --name anna-nail
   pm2 save
   pm2 startup
   ```
5. Настроить **nginx** как reverse-proxy на `http://127.0.0.1:3000` + Let's Encrypt:
   ```nginx
   server {
     listen 443 ssl http2;
     server_name anna-sokolova.ru;
     ssl_certificate     /etc/letsencrypt/live/anna-sokolova.ru/fullchain.pem;
     ssl_certificate_key /etc/letsencrypt/live/anna-sokolova.ru/privkey.pem;

     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
6. Бэкап: использовать `pg_dump` или встроенные бэкапы провайдера (Neon делает их автоматически на платных тарифах).

### Вариант B — Render.com

1. Зарегистрироваться, подключить GitHub-репозиторий.
2. Create Web Service → Build `npm install`, Start `node server/server.js`.
3. Environment variables — все переменные из `.env`.
4. Дополнительно: создать PostgreSQL прямо в Render → скопировать Internal Connection String → положить в `DATABASE_URL`. Или продолжить использовать Neon.

---

## Полезные команды

```powershell
# Посмотреть все заявки в БД (нужен psql или GUI типа DBeaver / TablePlus)
psql "$env:DATABASE_URL" -c "SELECT id, name, phone, status, created_at FROM bookings ORDER BY id DESC LIMIT 20;"

# Сгенерировать новый bcrypt-хэш
npm run hash

# Случайная строка для SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## Что внутри НЕ сделано (на будущее)

- Календарь со свободными слотами и проверкой конфликтов
- Личный кабинет клиента
- Онлайн-оплата (ЮKassa / CloudPayments)
- Автоответ клиенту по email
- Экспорт заявок в CSV / интеграция с Google Calendar
- Несколько мастеров (multi-tenant админка)
- Аналитика (Yandex.Metrika, конверсия)
