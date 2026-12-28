# سيستم الأقصى لتجار الجملة

Next.js app: admin dashboard + API (merchant and storekeeper apps come next).

## Run it on your laptop

```
npm install
npm run dev -- -p 3100
```

Open http://localhost:3100. The local database (PGlite) is created by itself in `.data/` on the first request, with the test accounts below. To start over with an empty database, stop the server and delete the `.data` folder.

## Test accounts (testing phase only)

| Role | Phone | Password |
|---|---|---|
| Admin | 01000000001 | Admin@123 |
| Merchant | 01000000002 | Merchant@123 |
| Storekeeper | 01000000003 | Store@123 |

They are defined in `src/db/seed.ts`. Before going live: set `SEED_TEST_ACCOUNTS=false`, and delete or suspend these accounts from the dashboard.

## Checks

```
npm run typecheck
npm run lint
node scripts/smoke-admin.mjs http://localhost:3100   # admin API (dev server running)
node scripts/smoke-cycle.mjs http://localhost:3100   # full cycle: order -> prepare -> pay -> approve
```

## Structure

- `src/db/schema.ts`: all tables. Money is stored in piasters (integers); the API uses pounds.
- `src/db/index.ts`: database connection (Neon when `DATABASE_URL` is set, otherwise local PGlite).
- `src/lib/auth.ts`: login sessions (signed http-only cookie, checked against the database on every request), roles, login throttling.
- `src/lib/http.ts`: one error format for every endpoint, input validation, cross-site write protection.
- `src/server/*`: business logic (accounts, catalogue, settings). Every admin change is written to `audit_log`.
- `src/app/api/*`: the endpoints. `src/app/admin/*`: the dashboard.

## API

All need the admin session cookie (`POST /api/auth/login`). Errors look like `{ "error": { "code", "message", "fields"? } }`.

| Method | Path | |
|---|---|---|
| POST | /api/auth/login | `{ phone, password }` |
| POST | /api/auth/logout | |
| GET | /api/auth/me | |
| GET | /api/admin/overview | dashboard numbers |
| GET | /api/admin/dashboard | last 7 days, who owes most, latest orders |
| GET, POST | /api/admin/merchants | list (`?q=&status=active\|suspended`), create |
| GET, PATCH, DELETE | /api/admin/merchants/:id | delete removes him with ALL his orders and payments |
| POST | /api/admin/merchants/:id/suspend | blocks login, cancels unprepared orders |
| POST | /api/admin/merchants/:id/activate | |
| POST | /api/admin/merchants/:id/password | `{ password }`, logs him out everywhere |
| PUT | /api/admin/merchants/:id/special-discounts | `{ items: [{ productId, discountPct }] }` |
| GET, POST | /api/admin/staff | storekeepers |
| PATCH, DELETE | /api/admin/staff/:id | |
| POST | /api/admin/staff/:id/suspend, /activate, /password | |
| GET, POST | /api/admin/categories | |
| PATCH, DELETE | /api/admin/categories/:id | delete only if empty |
| GET, POST | /api/admin/products | `?q=&categoryId=&visible=` |
| GET, PATCH, DELETE | /api/admin/products/:id | delete only if never ordered |
| GET, POST, PUT | /api/admin/products/excel | GET downloads the list (.xlsx); POST checks an edited file and says what would change; PUT saves it (same file + `token` from POST) |
| GET | /api/admin/reports | `?days=7\|30\|90\|365\|0&quiet=7\|14\|30\|60`: best products, top merchants, who stopped ordering or paying |
| GET | /api/admin/orders/:id/pdf, /api/admin/merchants/:id/statement/pdf | invoice of a prepared order, account statement |
| GET | /api/admin/orders | `?status=new\|preparing\|prepared\|cancelled&q=` |
| GET | /api/admin/orders/:id | lines with prices, paid, remaining |
| POST | /api/admin/orders/:id/cancel | `{ reason? }`, only before it is prepared |
| POST | /api/admin/orders/:id/correct | `{ lines: [{ lineId, qtyPrepared }], extraDiscount, reason }`, only after it is prepared |
| GET, POST | /api/admin/payments | list `?status=pending\|approved\|rejected`; POST records cash `{ merchantId, amount, method, reference? }` |
| POST | /api/admin/payments/:id/approve, /reject | reject takes `{ reason? }` |

Merchant (`/merchant` app):

| Method | Path | |
|---|---|---|
| GET | /api/merchant/home | name, discount, balance, can he order (never the credit limit itself), where to pay, unread count |
| GET | /api/merchant/catalog | visible products with his prices per unit and minimums |
| GET, POST | /api/merchant/orders | POST `{ items: [{ productId, unit: piece\|pack\|carton, qty }], notes? }` |
| GET, PUT | /api/merchant/orders/:id | PUT replaces the items, only while status = new |
| POST | /api/merchant/orders/:id/cancel | only while status = new |
| GET | /api/merchant/orders/last | newest order that was not cancelled, for "order again" on the home page |
| GET | /api/merchant/orders/:id/reorder | what can be ordered again today; nothing is ordered |
| GET | /api/merchant/orders/:id/pdf, /api/merchant/statement/pdf | invoice, account statement |
| GET | /api/merchant/statement | totals + every order and payment |
| POST | /api/merchant/payments | `{ amount, method, reference?, receiptImageId }` |

Storekeeper (`/store` app, never sees prices):

| Method | Path | |
|---|---|---|
| GET | /api/store/orders | `?status=new\|preparing\|prepared` |
| GET | /api/store/orders/:id | |
| POST | /api/store/orders/:id/start | after this the merchant can't edit or cancel |
| POST | /api/store/orders/:id/finish | `{ lines: [{ lineId, qtyPrepared }], invoiceImageId? }` |

Everyone:

| Method | Path | |
|---|---|---|
| POST | /api/uploads | multipart `file` (JPG/PNG/WEBP, 5 MB). Merchant = receipt, storekeeper = invoice photo. Returns `{ id, url }` |
| GET | /api/files/:id | the image, only for people allowed to see it |
| GET, POST | /api/notifications | list (+ unread count); POST marks all read |
| GET, POST, DELETE | /api/push | phone notifications for this device; POST /api/push/test sends a trial one |
| GET, PATCH | /api/admin/settings | company name, InstaPay, wallet, phone |

## Phone notifications

Web Push (`src/server/push.ts`, `public/sw.js`). No setup: the signing key is derived from `SESSION_SECRET`. On iPhone the site must first be added to the home screen.

## Deploy (Vercel + Neon)

1. Create a Neon database and copy its connection string.
2. In Vercel set `DATABASE_URL`, `SESSION_SECRET` (32+ random characters) and `SEED_TEST_ACCOUNTS`.
3. Migrations and the test accounts run automatically on every Vercel build (`vercel-build` script). To run them by hand: `DATABASE_URL=... npm run db:migrate`.
4. After changing `src/db/schema.ts`: `npm run db:generate`, then migrate again.
