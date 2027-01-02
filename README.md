# Al Qiyamah Gold — Old Gold Purchase Billing System

அல்கியாமா கோல்டு பிரைவேட் லிமிடெட் — *Trust is our treasure*

A multi-branch billing system for a business that **buys** old/pledged gold jewellery
from customers (money out, gold in — not a jewellery sales POS). Covers customer
management, the purchase/billing form with live gold-weight calculation, printable
invoices (A4 / A5 / thermal), reports, role-based access per branch, offline-capable
billing (PWA + IndexedDB queue with idempotent sync), and a small public marketing
website with a gold-rate enquiry form.

## Cloudflare version (current, since 31 Dec 2026)

The app now runs on Cloudflare's free plan. The backend was rewritten from PHP to
JavaScript; the React screens stay almost the same. The sections below this one
describe the **old PHP + MySQL version** and are kept for reference.

### Addresses

| Site | Address | Purpose |
|---|---|---|
| Billing (live) | https://billing.alqiyamah.com | Real billing |
| Billing (test) | https://billing-dev.alqiyamah.com | Testing only, never real customers |
| Main website (live) | https://alqiyamah.com | Public website |
| Main website (test) | https://dev.alqiyamah.com | Testing only |

### Old and new technology: billing app

| Part | Old | New |
|---|---|---|
| Frontend | React + Vite, Tailwind CSS | Same |
| Backend | PHP 8 | JavaScript (Cloudflare Workers + a Durable Object) |
| Database | MySQL 8 | Cloudflare D1 (SQL, SQLite type) |
| Customer and jewellery photos | `backend/uploads/` folder | Cloudflare Workers KV |
| Password protection | bcrypt | PBKDF2-SHA256 |
| Hosting | cPanel / XAMPP | Cloudflare (free plan) |

### Old and new technology: main website (alqiyamah.com)

This site is in a separate project, `al-qiyamah-web`.

| Part | Old | New |
|---|---|---|
| Pages | WordPress (PHP) | HTML, CSS, JavaScript |
| Backend and admin | PHP | JavaScript (Cloudflare Workers) |
| Database | MySQL | Cloudflare D1 (SQL, SQLite type) |
| Images and video | WordPress theme files | Website files (Workers static assets) |

### Where the data is stored

| Data | Live | Test |
|---|---|---|
| Billing app (Worker) | `alqiyamah-billing` | `alqiyamah-billing-dev` |
| Bills, customers, users, settings (D1) | `alqiyamah-billing` | `alqiyamah-billing-dev` |
| Billing photos (KV) | `alqiyamah-billing-photos` | `alqiyamah-billing-dev-photos` |
| Main website (Worker) | `alqiyamah-web` | `alqiyamah-web-dev` |
| Gold rates, branches, inquiries (D1) | `alqiyamah-production` | `alqiyamah-dev` |

- The database keeps only the photo's file name. The photo is in KV and opens only after login.
- Photos are made smaller in the browser before saving: about 200 KB for a photo,
  about 400 KB for an ID card scan (`frontend/src/utils/compressImage.js`).
- Live and test data are completely separate.

### Free plan limits (checked 31 Dec 2026)

All sites in the Cloudflare account share these limits.

| Item | Free maximum |
|---|---|
| All databases together | 5 GB |
| One database | 500 MB |
| Number of databases | 10 (4 used) |
| Billing photos (KV) | 1 GB |
| New photos | 1,000 a day |
| Photo views | 100,000 a day |
| Backend requests | 100,000 a day |
| Database rows read | 5 million a day |
| Database rows saved | 100,000 a day |
| Database restore (Time Travel) | Last 7 days, database only, not photos |

- Cloudflare does not move the account to a paid plan by itself. At a limit, that part shows an error.
- Daily limits reset at 5:30 AM India time.
- Photos fill up first: about 2,500 bills with 2 photos each (estimate).
- The paid plan starts at $5 a month. Extra photo storage is about $0.50 per GB a month.

References: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[D1 limits](https://developers.cloudflare.com/d1/platform/limits/),
[KV limits](https://developers.cloudflare.com/kv/platform/limits/)

### Login and passwords

- The first admin password is the secret `ADMIN_PASSWORD` on the billing Worker, in the
  Cloudflare dashboard. It must have 12 or more characters. The app uses it only for the
  first `admin` login; after that, change it in Settings → Change Password.
- The admin creates the branch managers in Settings → Users.
- The demo users listed further down belong to the old version. They do not exist on Cloudflare.
- Never write a password in this file or in the code.

### How to update

The deploy files are in `frontend/cloudflare/`. The PC must be signed in to Cloudflare.

1. Run `UPDATE-DEV.bat`. It builds the screens and updates the test app.
2. Test on https://billing-dev.alqiyamah.com.
3. Make a backup, then run `DEPLOY-LIVE.bat`. It puts the same build on the live app.

If the PC is signed out, run `node login.mjs` in that folder first.

### Changes from the PHP version

- Editing a bill works, and photos added while editing are saved.
- The final amount follows the weight and rate unless someone typed a different amount.
- Managers can change only their own branch's bills. Cancelled bills cannot be edited.
- The customer export is no longer cut off at 100 customers.
- Bills made offline upload about 20 at a time. The rest stay in the queue for the next sync.

---

## Stack (old PHP version)

- **Frontend**: React 19 + Vite, React Router, Tailwind CSS v4, installable PWA (vite-plugin-pwa)
- **Backend**: PHP 8 (no framework — a small custom router + PDO), REST JSON API
- **Database**: MySQL 8, utf8mb4 (Tamil text)
- Designed to run on plain shared/cPanel hosting (no Composer dependency required)

## Folder structure

```
al-qiyamah-gold/
  backend/
    config/config.php        # .env loader
    database/schema.sql       # full schema
    database/seed.sql         # branches, demo users, default settings
    src/
      Controllers/            # one class per resource (Auth, Branch, Customer, Bill, Report, Settings, Public, Sync, File)
      Middleware/Auth.php     # bearer-token auth + branch-scope enforcement
      Helpers/                # Response, Security, Upload, Audit, IndianNumber
    public/
      index.php                # front controller / router
      router.php                # dev-only router for `php -S` (mirrors .htaccess)
      .htaccess
    uploads/                   # customer photos & proof scans — OUTSIDE webroot, denied by .htaccess
  frontend/
    src/
      api/                     # fetch client, bills/customers helpers
      offline/                 # IndexedDB cache (idb) + sync queue
      context/                 # Auth, Branch-filter
      pages/                   # dashboard, customers, bills, reports, settings, public site
```

## Auth model (read this before touching auth code)

The spec asks for "secure sessions" — this app uses an **opaque bearer token**
(random 32 bytes, SHA-256-hashed before storage, in the `sessions` table) sent as
`Authorization: Bearer <token>`, **not a cookie**. This is a deliberate choice, not
a shortcut:

- The app is an offline-capable SPA. An offline-queued bill must be able to replay
  its create-request later, possibly in a different tab/session lifetime than the
  one that created it. A token the client already holds (and mirrors into
  IndexedDB) survives that; a cookie-bound server session does not.
- Bearer tokens in a header are never attached by the browser to a cross-site
  request on their own, so this sidesteps CSRF by construction instead of needing
  CSRF tokens bolted onto a cookie session.
- Branch access is still enforced **only from the authenticated user's own record**
  server-side (`Auth::resolveBranchId`) — a manager's `branch_id` in a request is
  always ignored in favour of their session's branch. Admins may pass `branch_id`
  to filter; omitting it means "all branches".

Login throttling (5 failed attempts / 15 min, by username+IP), `password_hash`
(bcrypt), masked ID-proof numbers in list views (full value only on the single
bill view, admin-only), and an `audit_log` table for cancels/edits/settings
changes are all implemented per the spec.

## Getting started (local / XAMPP)

**Backend**
```bash
cd backend
cp .env.example .env     # edit DB_* if needed (this machine's MySQL needs root/root, not blank)
# apply schema + seed (mysqli, not the `mysql` CLI — see note below)
php -r '$m=new mysqli("127.0.0.1","root","root");$m->set_charset("utf8mb4");
  foreach(["database/schema.sql","database/seed.sql"] as $f){$m->multi_query(file_get_contents($f));
  while($m->more_results()&&$m->next_result()){} } echo "done\n";'
php -S 127.0.0.1:8899 -t public public/router.php
```

**Frontend**
```bash
cd frontend
cp .env.example .env.development   # VITE_API_URL -> wherever the backend is running
npm install
npm run dev
```

Seed users (**change these passwords immediately in production**):
| Username   | Password     | Role    | Branch         |
|------------|--------------|---------|-----------------|
| `admin`    | `admin123`   | admin   | Head Office (all branches) |
| `mgr_kdn`  | `manager123` | manager | Kadaiyanallur (main) |
| `mgr_skv`  | `manager123` | manager | Sankarankovil |
| `mgr_alg`  | `manager123` | manager | Alangulam |
| `mgr_srd`  | `manager123` | manager | Surandai |

Public website: `/site` (company info, branches, rate enquiry).
Rate-admin screen: `/site/admin` (sign in with the `admin` account to publish today's buying rate per purity).

## Offline billing

- First login on a device **must** be online (per spec). After that, the last
  synced customers/bills/branches are cached in IndexedDB (`src/offline/db.js`)
  and billing, printing and viewing cached data keep working offline.
- A bill created offline gets a client-generated UUID immediately and is written
  to an `outbox` store; the UI shows a "Saved offline" confirmation right away.
- `src/offline/sync.js` retries the outbox automatically on the browser's
  `online` event and opportunistically after each queue write. The server's
  `/api/sync/push` endpoint is idempotent **by UUID** — replaying the same
  queued bill (e.g. after a dropped connection mid-sync) returns the
  already-saved bill instead of creating a duplicate, and never overwrites one.
- The PWA service worker (vite-plugin-pwa, Workbox) only caches the app shell —
  API calls are always `NetworkOnly`; offline data comes from the app's own
  IndexedDB cache, not from SW response caching.

## Reports & exports

Daily/monthly/date-range summaries, by-purity weight/amount breakdown,
month-wise chart, branch comparison (admin), cancelled & edited-amount reports,
and a customer purchase history view are all implemented. **Export** is CSV
(opens directly in Excel, UTF-8 BOM for correct Tamil rendering) — there is no
PDF export API, since that would need a PDF-generation dependency on shared
hosting; use the browser's own "Print → Save as PDF" on the Reports/Invoice
pages instead, which the print stylesheet already supports.

## Print templates

The invoice view (`frontend/src/pages/bills/BillView.jsx`) supports A4, A5,
Thermal 80mm and Thermal 58mm, matching the printed form's layout, Tamil labels,
and the "உறுதி ஆவணம்" declaration box with a stamp placeholder and signature
line. Page 2 (நகை விற்க நிபந்தனைகள் — the 10 sale terms) is pulled from
**Settings → Sale Terms**, which was transcribed from the printed reference
form and is flagged there for the client to proofread. Each branch has a
`default_print_size`, editable under Settings → Branches (admin).

## Known limitations / what's simplified vs. the original spec

- **Logo**: no actual logo image file was available to the build (only pasted
  inline in chat, not saved to disk) — branding uses text + the brand colors
  from the logo instead of the image itself. Drop a real `logo.png` into
  `frontend/public/` and reference it in `Login.jsx` / `BillView.jsx` /
  `PublicHome.jsx` to swap it in.
- **WhatsApp Cloud API / email** notification for public enquiries is wired up
  (`PublicController::notify`) but untested — it needs a real
  `WHATSAPP_ACCESS_TOKEN`/`MAIL_TO` in `.env` to actually send anything; with
  those blank it silently no-ops.
- Editing an existing customer's photo isn't supported yet (upload works on
  **create** only) — see the comment in `CustomerForm.jsx` for why (PHP doesn't
  populate `$_FILES` for multipart `PUT` bodies).
- The "Separate admin login" for the public rate-update screen
  (`/site/admin`) reuses the same `admin` role/login as the main app rather
  than a parallel auth system, scoped to its own `sessionStorage` token so it
  doesn't interfere with a staff member's main-app session in another tab.

## cPanel deployment

1. Create a MySQL database + user in cPanel, import `backend/database/schema.sql`
   then `backend/database/seed.sql` (via phpMyAdmin, or `mysql -u ... < file.sql`
   if your host's CLI client doesn't have the caching_sha2_password issue this
   dev machine has).
2. Upload `backend/` to e.g. `~/al-qiyamah-gold-backend/` (**outside** `public_html`
   if your host allows it, or anywhere **except** making `public_html` point at
   the backend's own root). Point an "Addon Domain" / subdomain's document root
   at `backend/public` specifically — never at `backend/` itself (its own
   `.htaccess` denies all direct access as a backstop).
3. Copy `.env.example` to `.env` next to `config/` and fill in the real DB
   credentials, `APP_URL`, and `FRONTEND_URL` (for CORS).
4. `chmod 755` (not `777`) the `uploads/` directory; confirm PHP can write to it.
5. Build the frontend: `cd frontend && cp .env.example .env.production` (set
   `VITE_API_URL` to the backend's real public URL), then `npm run build`.
   Upload the contents of `frontend/dist/` to the main domain/subdomain's
   `public_html`.
6. Visit the site once while online to log in (required for the offline cache
   to have anything to work from), then test billing with the network
   disabled to confirm offline queueing before handing off to the client.
