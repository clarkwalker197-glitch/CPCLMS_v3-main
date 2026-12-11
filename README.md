# CPCLMS v3

Cordova Public College Library Management System. The project contains an Express/Prisma backend and a Next.js frontend for catalog management, borrowing, reservations, QR approvals, notifications, reports, and authentication.

## Requirements

- Node.js 20 or newer
- PostgreSQL, or the configured Neon PostgreSQL database
- A modern browser for camera-based QR scanning
- Gmail App Password if real password-reset email is enabled

## Project Layout

- `backend/` Express API, Prisma schema, migrations, uploads, and seed data
- `frontend/` Next.js application

## Backend Setup

```powershell
cd backend
npm install
```

### Persistent Media Storage

Create a **public Vercel Blob** store. Configure `BLOB_READ_WRITE_TOKEN` in the backend environment for production deployments, including Railway. In Railway, create a Vercel Blob read/write token and add the complete token value directly as the `BLOB_READ_WRITE_TOKEN` service variable; do not include quotes, line breaks, or spaces around the value. Redeploy after changing it. Vercel-hosted backends may instead use Vercel OIDC when `VERCEL_OIDC_TOKEN` and `BLOB_STORE_ID` are available. Never expose Blob credentials through frontend or `NEXT_PUBLIC_*` variables.

Production image uploads do not fall back to local disk: missing Blob credentials return a configuration error, and a failed Blob upload returns an actionable error rather than saving an image to an ephemeral filesystem. Local disk storage is used only for development when no Blob credentials are configured. Local uploads are not suitable for production because they may disappear on restart and are not shared across instances.

Profile pictures and physical-book/e-book covers are held in memory only long enough to validate and send them to Blob. Image upload fields are `profilePicture` and `coverImage`; the size limit is 5 MB. The database stores the returned public HTTPS URL. Pasted external image URLs continue to be stored as supplied. The existing `avatar` and `coverImage` database fields are reused; no schema migration is needed. Replacing an image cleans up its old Blob object only when it is no longer referenced. Archiving retains covers for restore; expired archives clean up unreferenced Blob objects after the database row is deleted.

E-book files can be added or replaced by uploading a PDF, EPUB, or MOBI (maximum 50 MB), or by pasting an existing HTTP(S) link. Uploads use the same public Blob store and `BLOB_READ_WRITE_TOKEN`; the e-book record stores the resulting file URL. Upload data is validated in memory, and the Blob object is removed on a failed save or after an old file is no longer referenced. Local disk storage is used only for development when Blob credentials are absent; production requires Blob credentials. Existing external URLs and legacy `/uploads/ebooks/...` files are preserved unless replaced.

### Web Push Notifications

Web Push is an additional delivery channel for in-app notifications. VAPID keys can
be provided in the backend environment:

```powershell
npx web-push generate-vapid-keys
```

Set the generated values in the backend environment only:

```env
VAPID_PUBLIC_KEY=your_generated_public_key
VAPID_PRIVATE_KEY=your_generated_private_key
VAPID_SUBJECT=https://cpc-library.online
```

`VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are optional. If omitted, the backend
generates a key pair once and stores it in the database. Keep any explicitly configured
`VAPID_PRIVATE_KEY` secret, use the same pair across backend instances, and keep it
stable after users subscribe. Apply the `20261010000000_add_web_push_subscriptions` and
`20261020000000_add_web_push_config` Prisma migrations before starting the updated
backend. On a secure origin (HTTPS, or localhost for development), users can opt in per
browser from **Profile → Account Settings**. The service worker is registered when
setting up the device, and browser permission is requested only after a user action.
If permission is blocked, users must allow notifications in browser settings and retry.
On iPhone/iPad, Web Push requires iOS/iPadOS 16.4+ and the site to be installed on the
Home Screen. In-app notifications remain available when browser push is unsupported or
permission is denied.

Archived users, books, and e-books are automatically purged after 15 days. The backend checks on startup and every 24 hours, so the actual purge can occur up to a day after the retention period. Completed borrowing and audit history is kept with its user/book references detached; expired e-book uploads and unreferenced cover images are also cleaned up. Purging waits while an archived user or book has an active loan, reservation, or pending borrow request.

### Render API and scheduled jobs

For a Render deployment, set the API web service health check path to `/healthz`. The health check verifies both the process and its database connection.

In Vercel, set `NEXT_PUBLIC_API_URL` to the Render API's HTTPS origin followed by `/api` (for example, `https://<your-api-service>.onrender.com/api`) and redeploy the frontend. Set the API's `FRONTEND_URL` to the production frontend origin.

The API keeps its in-process scheduler enabled by default for existing deployments. For a scaled or production Render setup, use two Render Cron Jobs instead:

| Job | Schedule (UTC) | Command |
| --- | --- | --- |
| Hourly reminders and overdue checks | `0 * * * *` | `npm run jobs:hourly` |
| Daily retention and cleanup | `0 18 * * *` | `npm run jobs:daily` |

Set each Cron Job's root directory to `backend`, build command to `npm ci && npm run build`, and share the API service's environment group so the jobs use the same database and required secrets. Once both Cron Jobs are deployed, set `BACKGROUND_JOBS_ENABLED=false` on the API web service before triggering the jobs manually; do not run the in-process scheduler and Cron Jobs together. Verify each job's logs in Render. Render schedules use UTC; `18:00 UTC` is `02:00` the next day in the Philippines.

Existing `/uploads/...` cover paths are not rewritten or assigned invented URLs. External URLs continue to work. Any local-upload cover whose file is missing must be re-uploaded by a librarian; the old row remains unchanged until replaced. The `uploads/` static route remains for existing e-book documents and profile images, but book cover uploads no longer write there.

Apply the database schema and generate Prisma Client:

```powershell
npx prisma migrate status
npx prisma migrate deploy
npx prisma generate
```

Before starting the backend after pulling schema changes, always run `npx prisma migrate status` and fix any pending migrations before launching the app. This catches schema drift like the missing `users.archived_at` column before it reaches runtime.

For a fresh development database, seed demo users and Dewey categories:

```powershell
npm run prisma:seed
```

Start the API:

```powershell
npm run dev
```

The API runs at `http://localhost:4000` by default.

## Frontend Setup

```powershell
cd frontend
npm install
```

Optional frontend environment file:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

Start the frontend:

```powershell
npm run dev
```

Open `http://localhost:3000`.

## Demo Accounts

The seed script creates demo users. Use the credentials documented in `backend/prisma/seed.ts` and change them before using the system outside development.

## Main Features

- Librarian book and e-book catalog management
- Dewey Decimal main and subcategory selection with classification auto-detection
- Borrow requests, reservations, due dates, fines, and archive/restore workflows
- Role-based access for librarians, faculty, and students
- QR approval flow with signed, short-lived, single-use tokens
- Manual transaction ID fallback for QR approval
- Gmail SMTP password-reset verification codes
- In-app notification badge, dropdown, read state, and deep-link navigation
- Offline-capable catalog, personal records, notifications, and pending borrow/reservation requests
- Reports, analytics, activity logs, and profile management

## Offline-First Behavior

The frontend uses Dexie over IndexedDB for the cached physical/e-book catalog,
categories, a minimal profile, dashboard snapshots, and account-scoped personal
requests, transactions, reservations, and notifications. The service worker caches
the application shell and static assets only; it does not cache API responses or
authentication data. Unavailable navigations use `public/offline.html`.

Borrow requests and reservation intents created offline are explicitly shown as
**Pending synchronization** and do not change cached availability, queue position,
or transaction status. On reconnect, the centralized queue submits them to Express.
The backend validates current state and role/priority rules, and idempotency keys
deduplicate retries. Queued borrow requests retry when connectivity returns, when
the app becomes visible, and every 30 seconds while visible, so a browser that
reports online before the API is reachable does not leave requests stuck indefinitely.
Transient network/server failures are retried;
permanent validation/authentication failures and conflicts remain visible as failed
items and are not silently retried. Faculty reservation priority remains enforced by
the backend transaction service.

Notification read actions may be queued. Borrow approval, reservation pickup/cancel,
returns, QR transaction confirmation, librarian mutations, and analytics are
online-only. E-book metadata may be cached; file downloads still need a connection.
The persistent connection indicator labels offline and cached state. Logging out
clears private IndexedDB records, queued mutations, and legacy API/page caches while
preserving the public catalog cache.

Deployments must apply the new `20261005000000_add_mutation_idempotency` Prisma
migration before enabling the updated frontend/backend together. Do not reset or
recreate the production database.

Offline limitations:

- A user must have logged in successfully at least once on that device.
- New authentication, QR confirmation, librarian mutations, returns, and ebook file
	downloads still require a live connection.
- IndexedDB can be disabled or cleared by browser policy; the app then falls back to
	its normal online API behavior.

To test it, run the frontend and backend, apply the idempotency migration to a
non-production test database, then log in while online and open the catalog,
dashboard, and reservations. Switch browser DevTools to Offline, reload cached
pages, search the catalog, and create a borrow request and reservation. Confirm both
show pending synchronization without appearing approved/confirmed. Restore the
connection and verify that the server response replaces each local intent and that
repeated queue delivery with the same key does not create duplicates.

## QR Approval Flow

1. A borrower submits a borrow request.
2. A librarian generates an approval QR code.
3. The QR contains a signed link tied to the request and issuing librarian.
4. The borrower opens the link or scans it with the QR scanner.
5. The backend verifies the signature, expiry, stored hash, issuer role, and single-use state.
6. Approval is attributed to the issuing librarian, never to the borrower.

QR approval tokens expire after ten minutes. The public approval endpoint is rate limited and accepts only validated request payloads.

## Email Troubleshooting

Forgot Password sends through Resend when `RESEND_API_KEY` (or the compatibility setting `RESET_API_KEY`) is configured. Otherwise, it uses SMTP when `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, and `EMAIL_FROM` are all present in `backend/.env`. For Gmail, enable two-step verification and use an App Password.

## Validation Commands

```powershell
cd backend
npm run build

test for cubic

cd ..\frontend
npx tsc --noEmit
```

Do not commit `.env`, database credentials, Gmail App Passwords, uploaded files, or generated build output.
