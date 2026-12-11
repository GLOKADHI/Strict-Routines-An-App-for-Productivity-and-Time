# StrictRecords Admin / Parent Control Portal

A Vite + React + TypeScript administration frontend in the `admin/` directory. Deploy this directory as the Vercel project root.

## What is included

- Responsive forest-green admin workspace with desktop sidebar and mobile drawer.
- Overview, proof management, AI assistant, points, marketplace, locations, social/music, devices, diet/health, prebooking, attendance, statistics, notifications, audit and settings views.
- Firebase Google popup sign-in and email/password sign-in.
- Server-side Firebase ID-token verification and mandatory verified-email gate.
- Parent-child access request workflow: a verified parent requests access by the child's email; the child signs in with that same verified email and explicitly accepts; either side can revoke the link.
- Parent permissions are scoped to the specific accepted child link and approved data categories; they are not global administrator privileges.
- API client sends Firebase ID tokens as bearer credentials.
- Empty/error states are explicit; the UI never invents points, proof rows, device heartbeats or AI statuses.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the Firebase Web App variables and server-only Firebase Admin variables in Vercel. Enable Google and Email/Password providers in Firebase Authentication and add the deployed domain to Authorized domains. Create/enable Cloud Firestore in the same Firebase project; the access workflow stores consent requests, active links and audit events in server-only collections.

Required server-only variables: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`. Optional email delivery: `RESEND_API_KEY`, `ACCESS_REQUEST_FROM_EMAIL`, `ADMIN_PORTAL_URL`. Without the optional email provider, the request is still stored and appears in the child's incoming requests after the child signs in; no email is sent.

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

- `GET /api/admin/session` — verifies Firebase ID token and email, returns OWNER/ADMIN/READ_ONLY, PARENT (active link), or USER.
- `GET /api/parent-access` — returns the signed-in user's incoming/outgoing requests and active parent-child links.
- `POST /api/parent-access` actions: `request`, `accept`, `decline`, `cancel`, `revoke`. Requests expire after 30 days; child acceptance is required before the link becomes active.
- Firestore collections: `strictrecordsParentAccessRequests`, `strictrecordsParentChildLinks`, `strictrecordsParentAccessAudit`. Only server-side Firebase Admin functions should read/write these collections.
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
