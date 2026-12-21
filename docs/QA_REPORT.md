# QA report — 2026-12-22

Scope: the three apps (admin dashboard, merchant app, storekeeper app) and every API route.
Run locally (PGlite) and on the live test site (Vercel + Neon).

How to run again:

```
node scripts/qa-full.mjs http://localhost:3100
node scripts/qa-full.mjs https://aqsa-wholesale-tarek990s-projects.vercel.app
```

The script creates its own accounts, products and orders (random suffix) and deletes them at the end.

## Result

| Suite | Local | Live |
|---|---|---|
| `qa-full.mjs` (163 cases) | 161 / 163 | 161 / 163 |
| `smoke-admin.mjs` | 42 / 42 | – |
| `smoke-cycle.mjs` | 52 / 52 | – |

The 2 remaining failures are business decisions, not code errors (see "Open decisions").

## Areas covered

| Area | Ids | What |
|---|---|---|
| Login & sessions | AUTH, SES, PWD, THR | wrong/unknown/empty credentials, broken JSON, forged cookie, CSRF, spaces, 3 apps in one browser, logout per app, password reset ends old session, brute-force lock |
| Accounts | STAFF, MER, SUS, DEL | create/edit/search, duplicate phone across roles, bad input, suspend (logs out at once, cancels unprepared orders), activate, delete with all history |
| Catalogue | CAT, PRD, CAT-M | categories, prices, decimals, units, min/max per order, photos (upload, bad link, unknown id), hidden products, special discounts |
| Ordering | QTE, ORD, LIM, HIS | quote, min, max across units, hidden/unknown product, bad quantities, notes length, merge duplicates, edit/cancel rules, credit limit, price changes keep old orders |
| Preparing | STR | no prices for storekeepers, start/finish rules, partial prepare, two storekeepers at the same moment (race), invoice photo ownership |
| Payments | PAY, ADP, ADO, UPL | receipt rules, reuse, other people's images, approve/reject/record cash, double review, paid/part-paid status, wallet totals, file type by content |
| Permissions | SEC | merchant ↔ merchant, merchant ↔ admin/store APIs, file visibility |
| Money | RND | 33.33% discount on prices with piasters: totals equal the sum of lines, 2 decimals, quote = placed order |
| Screens | (browser, mobile 375px) | all merchant and storekeeper pages, admin home |

## Bugs found and fixed

1. **Edits reset fields they didn't send (serious).** Zod applies `.default()` inside `.partial()`. So hiding or showing a product, or changing its photo, reset its minimum order to 1 pack. Editing a merchant without sending the discount reset it to 0%. Fixed: defaults apply on create only (`src/server/catalog.ts`, `src/server/accounts.ts`).
2. **Any file could be uploaded as an "image"** if it claimed to be PNG/JPEG. Fixed: the first bytes are checked (`src/server/uploads.ts`).

## Open decisions (the 2 failing cases + 1 more)

1. **Credit limit ignores orders that aren't prepared yet.** Only prepared orders count. A merchant with a 100 EGP limit placed three orders of 1,000 each, and all were accepted.
2. **LIM-04.** While over the limit, a merchant can't place a new order, but can edit an open one to make it bigger.
3. **STR-06.** A storekeeper can finish an order another storekeeper started, and the order is then recorded as theirs.

## Suggestions

See the Arabic summary sent to the owner; technical notes:

- The brute-force lock is kept in server memory. On Vercel each server instance has its own memory, so the lock should move to the database.
- On live, each request takes 300–600 ms (about 60–250 ms locally). Check that the Neon region is close to the Vercel region (fra1).
- Notifications are never cleaned up. The storekeeper had 99+ unread in testing.
- The admin dashboard isn't usable on a phone: the sidebar covers two-thirds of the screen.
- The prepared-order notification text is confusing ("prepared 0 of 1 items fully").
