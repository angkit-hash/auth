# OTP Auth Starter

A full-stack username/password + email OTP authentication starter.

## Stack
- React + Vite frontend
- Node.js + Express API
- SQLite persistence (`sql.js`, WebAssembly; no native compiler required)
- bcrypt password hashing, hashed one-time OTPs, JWT sessions
- Resend Node.js SDK (`import { Resend } from 'resend'`) for email OTP delivery; no SMTP or native build tools

## Requirements
Node.js 20.19+ (or 22.12+) and npm. Node.js 24 is supported.

## Install and run

```bash
npm install
```

In PowerShell, copy the environment file:

```powershell
Copy-Item server/.env.example server/.env
```

Edit `server/.env`, add your Resend API key (below), then start:

```bash
npm run dev
```

Open http://localhost:5173. Register with a username, email and password. Sign in with username/password; the OTP is emailed when Resend is configured.

## Configure free email OTP with Resend

1. Create a free account at https://resend.com/
2. Create an API key at https://resend.com/api-keys. The backend uses the official Resend Node.js SDK.
3. Add the key to `server/.env`:

```env
RESEND_API_KEY=re_your_actual_api_key
RESEND_FROM="Your App <onboarding@resend.dev>"
```

4. Restart the backend.

### Important: Resend test-sender restriction

With `onboarding@resend.dev`, Resend only permits test messages to the email address associated with your Resend account. This lets you test the complete login flow, but it will not send OTPs to arbitrary users.

To send OTPs to users' own email addresses, add and verify a domain you own in the Resend dashboard, complete its DNS verification (SPF/DKIM), and change `RESEND_FROM` to an address on that verified domain, for example:

```env
RESEND_FROM="My App <auth@yourdomain.com>"
```

Do not use an address on a domain you do not own. Keep `RESEND_API_KEY` secret and only in the backend `.env` file; never put it in the React app or commit it to source control.

### Free-tier limits

Resend currently lists its Free plan as $0/month with up to 3,000 emails/month and 100 emails/day. Limits and provider policies can change; check https://resend.com/pricing before launch. Each OTP email counts toward your quota.

## Local development without a Resend key

If `RESEND_API_KEY` is empty and `NODE_ENV=development`, the generated OTP is printed in the backend terminal. This is only a local fallback; no email is sent. In production, the server refuses to silently fall back to terminal OTPs.

## Production notes
- Set strong random `JWT_SECRET` and `OTP_PEPPER` values.
- Set `NODE_ENV=production` and `CLIENT_ORIGIN` to your deployed frontend origin.
- Configure a verified Resend sending domain and `RESEND_API_KEY`.
- Serve over HTTPS. Put the API behind a reverse proxy with TLS.
- Use a managed database, backups, monitoring and a persistent secret manager for production.
- This starter uses bearer tokens in browser session storage for simplicity. Consider secure, HttpOnly, SameSite cookies and CSRF protection for a production deployment.
- Add email verification, stronger abuse controls and operational alerting before exposing publicly.

## API
- `POST /api/auth/register` `{ username, email, password }`
- `POST /api/auth/login` `{ username, password }` -> `{ challengeId, message }`
- `POST /api/auth/verify-otp` `{ challengeId, otp }` -> `{ token, user }`
- `POST /api/auth/forgot-password` `{ email }` -> sends a password-reset code (generic response)
- `POST /api/auth/reset-password` `{ challengeId, otp, newPassword }` -> updates the password after code verification
- `GET /api/auth/me` (Bearer token)
- `GET /api/health`
