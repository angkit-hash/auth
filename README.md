<div align="center">

# Northstar Identity

### A practical, security-conscious authentication and authorization starter built with React, Node.js, Express, and SQLite.

**Email OTP · Password Reset · JWT Sessions · Role-Based Access Control · Admin Tooling**

<br />

![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=111827)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?logo=sqlite&logoColor=white)
![Resend](https://img.shields.io/badge/Email-Resend-000000?logo=resend&logoColor=white)

</div>

---

## Why Northstar?

Authentication is more than a login form. A dependable identity layer needs account verification, secure recovery, session control, authorization, and operational visibility.

Northstar brings those concerns together in a compact full-stack reference project. It is designed to be readable, runnable locally, and extensible: the React client communicates with an Express API, SQLite stores identity and access-control data, Resend delivers email verification codes, and optional Redis can share rate-limit state across API instances.

> **Project status:** A development-ready starter/reference implementation. Review the deployment checklist and perform a security assessment before using it with production users or sensitive data.

## Highlights

| Capability | What it provides |
|---|---|
| Email verification | Six-digit email OTP for new account verification |
| OTP sign-in | Password check followed by an email verification challenge |
| Password recovery | Forgot-password and reset-password flow |
| JWT authentication | Signed access tokens with issuer, audience, expiry, and token-version checks |
| RBAC | Users, roles, permissions, and many-to-many assignments stored in SQLite |
| Admin bootstrap | CLI scripts to promote an existing account to admin or super-admin |
| Database inspection | Admin-only endpoint exposing safe database metadata and selected records |
| Request protection | Helmet, CORS allowlisting, input validation, rate limits, and request IDs |
| Operational checks | Health, liveness, readiness, JSON logs, and graceful shutdown |
| Automated checks | Node test runner, client production build, and server tests |

## Architecture

```mermaid
flowchart TD
    U[User] --> C[React + Vite Client]
    C -->|HTTP / Bearer token| A[Express API]
    A --> V[Validation + Security Middleware]
    V --> S[Authentication Services]
    V --> R[RBAC Authorization]
    S --> D[(SQLite)]
    R --> D
    S --> E[Resend Email API]
    V -. optional shared limits .-> Redis[(Redis)]
```

### Stack

- **Frontend:** React 18, Vite, Lucide React
- **Backend:** Node.js (ES modules), Express 4
- **Database:** SQLite through `sql.js`
- **Email:** Resend Node.js SDK
- **Authentication:** bcryptjs, JSON Web Tokens, one-time email codes
- **Validation and hardening:** Zod, Helmet, CORS, express-rate-limit
- **Optional infrastructure:** Redis for shared rate-limit storage

## Getting started

### Prerequisites

- Node.js **20.19.0 or newer** (Node 22 LTS is a good choice)
- npm
- A Resend account and verified sender domain for real email delivery
- Redis is optional; it is not required for local development

### 1. Install

Run from the repository root:

```bash
npm install
```

### 2. Configure environment variables

**Windows PowerShell**

```powershell
Copy-Item server/.env.example server/.env
```

**macOS / Linux**

```bash
cp server/.env.example server/.env
```

Generate two different cryptographically random secrets. Run this command twice:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Set the generated values in `server/.env`:

```dotenv
JWT_SECRET=<first-generated-secret>
OTP_PEPPER=<second-generated-secret>
```

Configure email delivery:

```dotenv
RESEND_API_KEY=re_xxxxxxxxx
RESEND_FROM="Northstar <auth@your-verified-domain.com>"
```

For local development only, `RESEND_API_KEY` may be left empty. In that mode, OTP codes are written to the API terminal rather than emailed. Never use terminal OTP logging as a production delivery strategy.

### 3. Run the application

```bash
npm run dev
```

Open the client at **http://localhost:5173**. The API listens at **http://localhost:4000** by default.

### 4. Useful commands

```bash
npm run build       # Build the React client
npm test            # Run server tests
npm start           # Start the API in production mode
```

The SQLite database is created automatically at `server/data/northstar.sqlite` by default. Override this with `SQLITE_PATH` in `server/.env`. Database files and environment files are excluded from Git.

## Authentication flows

### Registration and email verification

1. The client submits registration details.
2. The API creates an unverified account and issues a short-lived email OTP challenge.
3. The user submits the challenge ID and code.
4. The API verifies the code and marks the email address as verified.

### Sign-in

1. Submit email/username and password to the login endpoint.
2. The API validates the password and sends a sign-in OTP.
3. Submit the challenge ID and OTP to verify the sign-in.
4. The API returns a signed access token for authenticated requests.

### Password reset

The forgot-password endpoint returns a generic response to avoid unnecessarily disclosing whether an account exists. A valid reset challenge is verified before the password is changed. Password reset increments the user's token version, invalidating previously issued access tokens.

## Role-based access control

Northstar separates **identity** (who signed in) from **authorization** (what that identity may do). Roles group permissions; users receive one or more roles.

```mermaid
flowchart TD
    User --> UserRoles[user_roles]
    UserRoles --> Role[roles]
    Role --> RolePermissions[role_permissions]
    RolePermissions --> Permission[permissions]
```

### Built-in roles

| Role | Intended access |
|---|---|
| `super-admin` | All seeded permissions and protected role/user administration |
| `admin` | Broad operational administration, without the `roles.manage` permission |
| `manager` | Read users and roles, plus own-profile access |
| `user` | Own-profile read and update |

### Seeded permissions

| Permission | Purpose |
|---|---|
| `users.read` | View users |
| `users.manage` | Create, update, and disable users (permission definition) |
| `roles.read` | View roles and permissions |
| `roles.manage` | Create and manage roles |
| `users.assign_roles` | Assign roles to users |
| `database.inspect` | Inspect safe database metadata |
| `profile.read` | View own profile |
| `profile.update` | Update own profile |

The role/permission seed is initialized by the API. Built-in system roles are protected from deletion and permission modification; create a custom role when you need a different permission set. Route-level authorization is enforced by backend middleware—hiding a button in the client is not an access-control boundary.

### Bootstrap the first Super Admin

Do not make a public registration form grant elevated privileges. Instead:

1. Register the intended administrator account normally.
2. Stop the API process.
3. From the repository root, run:

   ```bash
   npm run make-super-admin -w server -- admin@example.com
   ```

4. Restart the API and sign in again to obtain a fresh token.

The script promotes an **existing** account. It does not create an account or expose an unauthenticated promotion endpoint. Keep this operation restricted to trusted operators.

To grant the regular admin role instead:

```bash
npm run make-admin -w server -- admin@example.com
```

## API reference

Base URL: `http://localhost:4000`

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/register` | Register an account |
| `POST` | `/api/auth/resend-registration-otp` | Resend registration verification code |
| `POST` | `/api/auth/verify-registration-otp` | Verify registration code |
| `POST` | `/api/auth/login` | Validate credentials and start OTP sign-in |
| `POST` | `/api/auth/verify-otp` | Verify sign-in code and issue access token |
| `POST` | `/api/auth/forgot-password` | Start password recovery |
| `POST` | `/api/auth/reset-password` | Verify recovery code and change password |
| `GET` | `/api/auth/me` | Get the authenticated user |

### RBAC and administration

All listed endpoints require a valid Bearer access token. Additional permissions/role requirements are enforced by the API.

| Method | Endpoint | Access requirement |
|---|---|---|
| `GET` | `/api/rbac/me` | Any authenticated user; inspect own roles and permissions |
| `GET` | `/api/rbac/roles` | `roles.read` |
| `POST` | `/api/rbac/roles` | `roles.manage` and `super-admin` |
| `PATCH` | `/api/rbac/roles/:roleId` | `roles.manage` and `super-admin` |
| `DELETE` | `/api/rbac/roles/:roleId` | `roles.manage` and `super-admin` |
| `GET` | `/api/rbac/users` | `users.read` |
| `PUT` | `/api/rbac/users/:userId/roles` | `users.assign_roles` and `super-admin` |
| `GET` | `/api/admin/database` | `database.inspect` |

### Health checks

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health/live` | Process liveness |
| `GET` | `/api/health/ready` | Dependency readiness |
| `GET` | `/api/health` | Readiness alias |

### Example: call a protected endpoint

```bash
curl http://localhost:4000/api/rbac/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

A `401` generally means the request is unauthenticated or the token is invalid/expired. A `403 PERMISSION_DENIED` means the authenticated identity lacks the required permission or role. Check `/api/rbac/me` to inspect the current account's effective access.

## Database model

| Table | Responsibility |
|---|---|
| `users` | Account identity and password/session metadata |
| `otp_challenges` | OTP challenge state and expiry/attempt metadata |
| `roles` | Built-in and custom roles |
| `permissions` | Permission catalog |
| `user_roles` | Many-to-many user-to-role assignments |
| `role_permissions` | Many-to-many role-to-permission assignments |

For a visual database browser, open `server/data/northstar.sqlite` with [DB Browser for SQLite](https://sqlitebrowser.org/). Stop the API before making manual database changes, and back up the database first.

The admin inspection endpoint is deliberately restricted. It returns safe metadata and selected records; it is not intended to expose password hashes, OTP secrets, access tokens, or environment credentials.

## Security notes

The project includes several useful safeguards:

- Password hashing with bcryptjs.
- OTP digests protected with a separate pepper, expiry, bounded attempts, and one-time consumption.
- JWT issuer, audience, and expiry validation, plus token-version checks.
- Zod request validation and a request-body size limit.
- Helmet security headers and explicit CORS origin configuration.
- Endpoint-specific rate limiting, with optional Redis-backed shared state.
- Request IDs, structured JSON logs, health checks, and graceful shutdown.
- Admin-only database inspection with sensitive fields excluded.

**Know the deployment boundaries:** the client currently stores the short-lived bearer token in `sessionStorage`. For higher-assurance deployments, evaluate Secure, HttpOnly, SameSite cookies with CSRF protection. In-memory rate limiting is not shared between processes. SQLite is a good fit for local development and modest single-writer deployments; evaluate a server database for high write concurrency or horizontally scaled application instances.

## Project structure

```text
northstar-auth/
├── client/
│   └── src/
│       ├── features/auth/       # Auth and RBAC API modules
│       ├── lib/                 # Shared API client
│       ├── App.jsx
│       └── styles.css
├── server/
│   ├── src/
│   │   ├── config/              # Environment, SQLite, Redis
│   │   ├── constants/           # Auth constants
│   │   ├── controllers/         # HTTP handlers
│   │   ├── middlewares/         # Authentication, authorization, errors
│   │   ├── routes/              # Auth, RBAC, admin, health routes
│   │   ├── scripts/             # Admin bootstrap commands
│   │   ├── services/             # Auth, email, RBAC, database inspection
│   │   ├── validators/           # Request schemas
│   │   └── server.js
│   ├── test/
│   └── .env.example
├── package.json
└── README.md
```

## Before production

- [ ] Generate unique production secrets; never reuse example values.
- [ ] Configure a verified Resend sender domain and test delivery end to end.
- [ ] Set the correct client origin and proxy trust configuration.
- [ ] Use HTTPS and review token storage/session strategy.
- [ ] Configure shared rate limiting if running multiple API instances.
- [ ] Back up SQLite and test restoration; plan a database migration if write volume grows.
- [ ] Restrict and audit Super Admin assignment and database inspection.
- [ ] Add monitoring, dependency/vulnerability scanning, and security testing.
- [ ] Run the test suite and production build in CI.

## Contributing

Issues and pull requests are welcome. For meaningful changes, please include a concise description, the motivation, reproduction or test steps, and any security implications. Avoid committing `.env` files, database files, credentials, OTPs, or personal data.

## License

No license file is included in this project archive. Add a `LICENSE` file before describing the repository as open source or selecting a license for reuse.

---

<div align="center">

**Northstar Identity** · A foundation for building safer application access.

</div>
