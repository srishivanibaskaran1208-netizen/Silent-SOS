# Silent SOS

A web app for sending discreet, one-tap emergency alerts with live location sharing to
trusted contacts. Press and hold to trigger — no sound, no visible confirmation on the
device. Contacts get a link (no account needed) showing live status and location, and can
acknowledge the alert. Alerts move through `sent → acknowledged → resolved`, with automatic
escalation if nobody acknowledges in time.

> This is a prototype / reference implementation. It is **not** a replacement for calling
> local emergency services.

## Features

- **Silent trigger** — press-and-hold SOS button, nothing plays or flashes on-device
- **Discreet mode** — disguises the app as a plain notes page; holding the title sends the alert
- **Live location** — shares GPS location continuously until the alert is resolved
- **Trusted contacts** — notified by SMS and email (stubbed for development)
- **No-account tracking link** — contacts open a token-based link to view status/location and acknowledge
- **Status tracking** — sent / acknowledged / resolved, with a time-stamped activity log
- **Auto-escalation** — re-notifies all contacts if an alert isn't acknowledged within a configurable window
- **Dashboard** — delivery time, acknowledgment rate, and other KPIs, computed live

## Tech stack

| Layer          | Choice                                  |
|----------------|------------------------------------------|
| Frontend       | Vanilla HTML/CSS/JS (no build step)      |
| Backend        | Python, FastAPI                          |
| Database       | PostgreSQL (via SQLAlchemy ORM)          |
| Auth           | JWT bearer tokens, bcrypt password hashing |
| Location       | Browser Geolocation API                  |
| Notifications  | SMS / email — stubbed to console logs; swap in a real provider |

## Project structure

```
.
├── main.py              # API routes: auth, contacts, alerts, location, stats, tracking link
├── models.py             # SQLAlchemy models: User, EmergencyContact, Alert, LocationPoint, AlertLog
├── schemas.py             # Pydantic request/response schemas
├── auth.py                # Password hashing + JWT issuing/verification
├── database.py            # DB engine/session setup
├── notifications.py       # SMS/email sending (stubbed — replace with a real provider)
├── seed.py                 # Creates a demo user with sample contacts and one resolved alert
├── sos_app.html             # User-facing app: sign in, trigger alerts, contacts, dashboard
├── track.html                # Page opened by a contact's link — no account required
├── requirements.txt
└── .env.example
```

## Getting started

### 1. Install PostgreSQL (if you don't have it)

- macOS: `brew install postgresql@16 && brew services start postgresql@16`
- Ubuntu/Debian: `sudo apt install postgresql && sudo service postgresql start`
- Windows: use the installer from [postgresql.org](https://www.postgresql.org/download/)

### 2. Create the database

```bash
psql -U postgres -c "CREATE DATABASE silentsos;"
```

### 3. Set up the Python environment

```bash
python -m venv venv
source venv/bin/activate       # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

### 4. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env`:

- `DATABASE_URL` — update username/password/port if different from the default
- `JWT_SECRET` — generate a real one:
  ```bash
  python -c "import secrets; print(secrets.token_hex(32))"
  ```
- `PUBLIC_BASE_URL` — where `track.html` is served from (used to build the link sent to contacts)
- `ALLOWED_ORIGINS` — comma-separated frontend origins allowed to call the API
- `ESCALATION_SECONDS` — how long to wait for an acknowledgment before escalating (default 60)

The `.env` file loads automatically via `python-dotenv`.

### 5. Run the server

```bash
uvicorn main:app --reload --port 8000
```

Tables are created automatically on first run (`Base.metadata.create_all`). For a real
deployment, replace this with proper migrations (e.g. Alembic).

### 6. Seed demo data (optional)

```bash
python seed.py
```

Creates `demo@silentsos.app` / `demo12345`, three sample contacts, and one resolved alert
so the dashboard isn't empty on first login.

### 7. Serve the frontend

Both `sos_app.html` and `track.html` call `http://localhost:8000` by default — see the
`API_BASE` constant near the top of each file's `<script>` block. Serve them with any
static file server:

```bash
python -m http.server 5500
```

Then visit `http://localhost:5500/sos_app.html`.

### 8. Check it's alive

Visit `http://localhost:8000/docs` for FastAPI's interactive Swagger UI, where you can try
each endpoint directly.

## API overview

| Method | Endpoint                          | Description                                  |
|--------|------------------------------------|-----------------------------------------------|
| POST   | `/api/signup`                     | Create an account                             |
| POST   | `/api/login`                      | Sign in, get a JWT                            |
| GET    | `/api/me`                         | Current user                                  |
| GET    | `/api/contacts`                   | List trusted contacts                         |
| POST   | `/api/contacts`                   | Add a contact                                 |
| DELETE | `/api/contacts/{id}`              | Remove a contact                              |
| POST   | `/api/alerts`                     | Trigger a silent SOS alert                    |
| GET    | `/api/alerts`                     | List your alerts                              |
| GET    | `/api/alerts/{id}`                | Get one alert                                 |
| POST   | `/api/alerts/{id}/location`       | Post a new GPS reading for an active alert    |
| POST   | `/api/alerts/{id}/resolve`        | Mark an alert resolved                        |
| GET    | `/api/stats`                      | Delivery time / acknowledgment KPIs           |
| GET    | `/api/track/{token}`              | Public: contact's view of an alert (no auth)  |
| POST   | `/api/track/{token}/acknowledge`  | Public: contact acknowledges an alert         |

All routes except signup, login, and the `/api/track/*` pair require a
`Authorization: Bearer <token>` header.

## Notifications

`notifications.py` currently logs SMS/email sends to the console so you can develop without
a paid provider. To go live, replace `send_sms` / `send_email` with a real integration
(e.g. [Twilio](https://www.twilio.com/) for SMS, [SendGrid](https://sendgrid.com/) or
[Amazon SES](https://aws.amazon.com/ses/) for email). Each function should return `True` on
success and `False` on failure.

## Known limitations

- **Background location:** browsers throttle or suspend GPS updates once a tab is
  backgrounded or the screen locks, especially on iOS Safari. The app sends the first
  location immediately on trigger and shows contacts the last-known position with its age,
  but continuous background tracking needs a native app.
- **Data storage:** the frontend prototype (a separate single-file demo) stores data in the
  browser only; this backend version persists everything in PostgreSQL.
- **No automated emergency-service integration** in this phase.

## Before deploying anywhere public

- Lock `ALLOWED_ORIGINS` down to your real frontend domain
- Move the JWT secret out of `.env` and into a proper secret manager
- Put the DB behind a connection pooler (e.g. PgBouncer) if traffic grows
- Add rate limiting on the trigger endpoint to prevent abuse
- Get a legal/privacy review for each region you deploy in — this handles sensitive location data

## License

Add a license of your choice (e.g. MIT) before publishing.
