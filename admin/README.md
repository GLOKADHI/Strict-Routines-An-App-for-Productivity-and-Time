# StrictRecords Admin / Parent Control Portal

A Vite + React + TypeScript administration frontend in the `admin/` directory. Deploy this directory as the Vercel project root.

## What is included

- Responsive forest-green admin workspace with desktop sidebar and mobile drawer.
- Overview, proof management, AI assistant, points, marketplace, locations, social/music, devices, diet/health, prebooking, attendance, statistics, notifications, audit and settings views.
- Firebase Google popup sign-in and email/password sign-in.
- Server-side authorization gate: a Firebase-authenticated account is not an administrator until the StrictRecords API verifies its role.
- API client sends Firebase ID tokens as bearer credentials.
- Empty/error states are explicit; the UI never invents points, proof rows, device heartbeats or AI statuses.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

The Firebase Web App config is loaded from `src/firebase_client_config.json`; optional `VITE_FIREBASE_*` variables can override those values in Vercel or `.env.local`. Configure the deployed domain in Firebase Authentication → Authorized domains. Enable Google and Email/Password sign-in providers. The config contains public client identifiers only; it does not grant admin access. The HTTPS API base URL must still be configured for the portal to unlock management features.

Firebase web configuration is browser-visible client configuration. It is not an authorization secret. Never place Firebase Admin service-account credentials, private API keys, PINs, device tokens or signing keys in this frontend.

## Important backend integration status

The repository's documented local application server is `python core/server.py --host 127.0.0.1 --port 8765`, backed by local SQLite. A Vercel-hosted browser cannot reach a user's localhost server. The cloud-points documentation currently describes that coordinator as **prepared, not deployed**.

The portal therefore does not enable management access unless:
1. Firebase authenticates the account.
2. A public HTTPS StrictRecords API verifies the Firebase ID token.
3. The API returns an explicit trusted `OWNER`, `ADMIN`, or `PARENT` role and permissions.

Do not treat email sign-in or client-side role flags as administrator authorization. Do not point Vercel at localhost or expose the local PC server directly to the internet.

## Required production API contract

The frontend expects the following authenticated routes:

- `GET /api/admin/session` — validates Firebase ID token and returns `{ uid, email, role, permissions }`.
- `GET /api/admin/overview`
- `GET /api/admin/proofs`
- `GET /api/admin/assistant`
- `GET /api/admin/points`
- `GET /api/admin/marketplace`
- `GET /api/admin/locations`
- `GET /api/admin/policies/platform-access`
- `GET /api/admin/devices`
- `GET /api/admin/health`
- `GET /api/admin/bookings`
- `GET /api/admin/attendance`
- `GET /api/admin/statistics`
- `GET /api/admin/notifications`
- `GET /api/admin/audit`
- `GET /api/admin/settings`

Add mutation routes only after server-side role checks, input validation, ownership checks, idempotency and immutable audit events are implemented. Proof approval and points changes must call the existing authoritative proof/ledger services, never edit balances directly.

## Deploy to Vercel

Create a Vercel project linked to this repository with:
- Root Directory: `admin`
- Framework: Vite
- Install: `npm install`
- Build: `npm run build`
- Output: `dist`

Add the environment variables from `.env.example` for Preview and Production. Add the deployed domain to Firebase Authorized Domains. Add the production HTTPS backend URL only after the secure API is deployed and tested.
