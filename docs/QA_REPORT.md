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
| `qa-full.mjs` (184 cases) | 183 / 184 | 183 / 184 |
| `smoke-admin.mjs` | 42 / 42 | – |
| `smoke-cycle.mjs` | 52 / 52 | – |

The remaining failure is a business decision, not a code error (see "Open decision").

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

## Credit limit rule (decided 2026-12-22)

What the merchant owes + his orders not prepared yet + the new order must not pass his limit.
The same check runs when he edits an open order; making an order smaller is always allowed.
Two orders sent at the same moment can't share the same remaining credit. Cases LIM-01 to LIM-13.

## Open decision (the 1 failing case)

**STR-06.** A storekeeper can finish an order another storekeeper started, and the order is then recorded as theirs.

## Suggestions from the first round: done 2026-12-22

- The login lock is in the database (`login_attempts`), so all server instances share it.
- The database is in iad1 (US East) while the functions ran in fra1. `vercel.json` now runs them in iad1, next to the database. Median time per request on live went from about 580–780 ms to about 220–260 ms.
- Old notifications are deleted: read ones after 30 days, unread ones after 90.
- The message for a partly prepared order names what is missing.
- The dashboard menu is a drawer on phones.
- The pay page says when nothing is owed, and warns when the amount is more than what is left (the extra stays as credit).
- The admin can correct a prepared order: quantities and/or an extra discount, with a reason (cases COR-01 to COR-10).

## Before going live with real merchants

- Set `SEED_TEST_ACCOUNTS=false` and change the test accounts' passwords: they are in this public repo.
