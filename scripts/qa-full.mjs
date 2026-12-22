// Full QA run against a running server: happy paths, negative paths, permissions,
// edge cases and race conditions for the three apps (admin, merchant, storekeeper).
//   node scripts/qa-full.mjs [http://localhost:3100]
// Creates its own data (random suffix) and removes what it can at the end.
// Each case has an id (e.g. AUTH-03) so a failure can be reported by id.

const BASE = process.argv[2] ?? "http://localhost:3100";
const results = [];
let section = "";

/* ───────────── helpers ───────────── */

// One browser user: cookies kept like a browser, and the app header our pages send.
function client(app) {
  const jar = new Map();
  const call = async (method, path, data, opts = {}) => {
    const isForm = data instanceof FormData;
    const headers = {
      ...(data !== undefined && !isForm ? { "content-type": "application/json" } : {}),
      ...(jar.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      ...(app ? { "x-aqsa-app": app } : {}),
      ...(opts.headers ?? {}),
    };
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: data === undefined ? undefined : isForm ? data : typeof data === "string" ? data : JSON.stringify(data),
      redirect: "manual",
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv, ...attrs] = c.split(";");
      const i = kv.indexOf("=");
      const k = kv.slice(0, i).trim();
      const v = kv.slice(i + 1).trim();
      const expired = !v || attrs.some((a) => /max-age=0/i.test(a) || /expires=thu, 01 jan 1970/i.test(a));
      if (expired) jar.delete(k);
      else jar.set(k, v);
    }
    if (opts.raw) return res;
    let body = null;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status, body, data: body?.data, err: body?.error, headers: res.headers };
  };
  call.jar = jar;
  return call;
}

function check(id, name, cond, extra) {
  results.push({ id, section, name, ok: !!cond, extra: cond ? undefined : JSON.stringify(extra ?? null).slice(0, 300) });
  console.log(`  ${cond ? "✓" : "✗"} ${id} ${name}${cond ? "" : "  -> " + JSON.stringify(extra ?? null).slice(0, 300)}`);
}
const S = (name) => {
  section = name;
  console.log(`\n${name}`);
};

const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const form = (bytes = PNG, type = "image/png", name = "x.png") => {
  const f = new FormData();
  f.append("file", new Blob([bytes], { type }), name);
  return f;
};
const sfx = String(Date.now()).slice(-7);
const phoneOf = (n) => `010${sfx}${String(n).padStart(1, "0")}`.slice(0, 11);
const deepKeys = (o, acc = new Set()) => {
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) (acc.add(k), deepKeys(v, acc));
  return acc;
};

/* ───────────── actors ───────────── */

const admin = client("admin");
const anon = client(null);
await admin("POST", "/api/auth/login", { phone: "01000000001", password: "Admin@123" });

/* ═════════════ 1. AUTH ═════════════ */
S("1. Login, logout, sessions");

let r = await anon("POST", "/api/auth/login", { phone: "01000000001", password: "wrong-pass" });
check("AUTH-01", "wrong password -> 401 with Arabic message", r.status === 401 && /غلط/.test(r.err?.message), r.body);
r = await anon("POST", "/api/auth/login", { phone: "01099999999", password: "whatever1" });
check("AUTH-02", "unknown phone -> same 401 (no hint the phone exists)", r.status === 401 && r.err?.code === "bad_credentials", r.body);
r = await anon("POST", "/api/auth/login", { phone: "", password: "" });
check("AUTH-03", "empty fields -> 400 with field errors", r.status === 400 && r.err?.fields, r.body);
r = await anon("POST", "/api/auth/login", "{not json");
check("AUTH-04", "broken JSON body -> 400, not 500", r.status === 400, r.body);
r = await anon("GET", "/api/admin/merchants");
check("AUTH-05", "admin API without login -> 401", r.status === 401, r.body);
r = await anon("GET", "/admin", undefined, { raw: true });
check("AUTH-06", "admin page without login -> redirect to /login", [307, 308].includes(r.status) && r.headers.get("location")?.includes("/login"), r.status);
const fake = client("admin");
fake.jar.set("aqsa_admin", "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYWRtaW4ifQ.forged");
r = await fake("GET", "/api/admin/merchants");
check("AUTH-07", "forged/tampered cookie -> 401", r.status === 401, r.body);
r = await admin("POST", "/api/admin/categories", { name: "x" }, { headers: { origin: "https://evil.example" } });
check("AUTH-08", "write from another website (CSRF) -> 403", r.status === 403, r.body);

/* ═════════════ 2. ADMIN: staff & merchants ═════════════ */
S("2. Admin: storekeepers and merchants");

r = await admin("POST", "/api/admin/staff", { name: "أمين اختبار ١", phone: phoneOf(1), password: "Store#1234" });
check("STAFF-01", "create storekeeper", r.status === 201, r.body);
const sk1Id = r.data?.id;
r = await admin("POST", "/api/admin/staff", { name: "أمين اختبار ٢", phone: phoneOf(2), password: "Store#1234" });
const sk2Id = r.data?.id;
r = await admin("POST", "/api/admin/staff", { name: "مكرر", phone: phoneOf(1), password: "Store#1234" });
check("STAFF-02", "duplicate phone -> refused (409) with message", r.status === 409 || (r.status === 400 && r.err?.fields?.phone), r.body);
r = await admin("POST", "/api/admin/staff", { name: "ق", phone: "0123", password: "1" });
check("STAFF-03", "bad name/phone/password -> 400 with 3 field errors", r.status === 400 && Object.keys(r.err?.fields ?? {}).length >= 3, r.body);

r = await admin("POST", "/api/admin/merchants", { name: "تاجر اختبار أ", phone: phoneOf(3), password: "Merch#1234", shopName: "محل أ", discountPct: 10, creditLimit: 2000 });
check("MER-01", "create merchant (10% discount, limit 2000)", r.status === 201 && r.data?.discountPct === 10, r.body);
const mAId = r.data?.id;
r = await admin("POST", "/api/admin/merchants", { name: "تاجر اختبار ب", phone: phoneOf(4), password: "Merch#1234", discountPct: 0 });
const mBId = r.data?.id;
r = await admin("POST", "/api/admin/merchants", { name: "تاجر مكرر", phone: phoneOf(1), password: "Merch#1234" });
check("MER-02", "merchant with a storekeeper's phone -> refused", r.status === 409 || r.status === 400, r.body);
r = await admin("POST", "/api/admin/merchants", { name: "تاجر", phone: phoneOf(5), password: "Merch#1234", discountPct: 150 });
check("MER-03", "discount 150% -> 400", r.status === 400 && r.err?.fields?.discountPct, r.body);
r = await admin("POST", "/api/admin/merchants", { name: "تاجر", phone: phoneOf(5), password: "Merch#1234", creditLimit: -5 });
check("MER-04", "negative credit limit -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/merchants", { name: "تاجر", phone: "٠١٠ " + phoneOf(6).slice(3), password: "Merch#1234" });
check("MER-05", "phone typed with Arabic digits and spaces -> saved as Latin", r.status === 201 && r.data?.phone === phoneOf(6), r.body);
const mCId = r.data?.id;
r = await admin("GET", `/api/admin/merchants?q=${encodeURIComponent("تاجر اختبار")}`);
check("MER-06", "search merchants by name", r.status === 200 && r.data?.length >= 2, r.data?.length);
r = await admin("PATCH", `/api/admin/merchants/${mBId}`, { shopName: "محل ب", address: "شارع ١" });
check("MER-07", "edit merchant shop and address", r.status === 200 && r.data?.shopName === "محل ب", r.body);
r = await admin("GET", `/api/admin/merchants/00000000-0000-4000-8000-000000000000`);
check("MER-08", "unknown merchant id -> 404", r.status === 404, r.body);
r = await admin("GET", `/api/admin/merchants/not-a-uuid`);
check("MER-09", "malformed id -> 400, not 500", r.status === 400, r.body);

/* ═════════════ 3. ADMIN: catalogue ═════════════ */
S("3. Admin: categories and products");

r = await admin("POST", "/api/admin/categories", { name: `قسم QA ${sfx}` });
check("CAT-01", "create category", r.status === 201, r.body);
const catId = r.data?.id;
r = await admin("POST", "/api/admin/categories", { name: "   " });
check("CAT-02", "blank category name -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/categories", { name: `قسم QA ${sfx}` });
check("CAT-03", "duplicate category name -> refused", r.status === 409 || r.status === 400, r.body);

const prod = (o) => ({ categoryId: catId, piecePrice: 10, packPrice: 100, cartonPrice: 950, piecesPerPack: 12, packsPerCarton: 10, minPacks: 2, ...o });
r = await admin("POST", "/api/admin/products", prod({ name: `كشكول QA ${sfx}` }));
check("PRD-01", "create product (min 2 packs)", r.status === 201, r.body);
const p1 = r.data?.id;
r = await admin("POST", "/api/admin/products", prod({ name: `قلم QA ${sfx}`, piecePrice: 2.5, packPrice: 25, cartonPrice: 240, minPacks: 1, maxPacks: 20 }));
check("PRD-02", "create product with max 20 packs", r.status === 201 && r.data?.maxPacks === 20, r.body);
const p2 = r.data?.id;
r = await admin("POST", "/api/admin/products", prod({ name: `مخفي QA ${sfx}`, visible: false }));
const pHidden = r.data?.id;
r = await admin("POST", "/api/admin/products", prod({ name: "سعر سالب", packPrice: -1 }));
check("PRD-03", "negative price -> 400", r.status === 400 && r.err?.fields?.packPrice, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "ثلاث كسور", packPrice: 10.555 }));
check("PRD-04", "price with 3 decimals -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "صفر", piecesPerPack: 0 }));
check("PRD-05", "0 pieces per pack -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "قسم مش موجود", categoryId: "00000000-0000-4000-8000-000000000000" }));
check("PRD-06", "unknown category -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "حد غلط", minPacks: 5, maxPacks: 3 }));
check("PRD-07", "max below min -> 400", r.status === 400 && r.err?.fields?.maxPacks, r.body);
r = await admin("PATCH", `/api/admin/products/${p2}`, { minPacks: 30 });
check("PRD-08", "raising min above existing max -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "صورة غلط", imageUrl: "javascript:alert(1)" }));
check("PRD-09", "javascript: image link -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/admin/products", prod({ name: "صورة مش موجودة", imageUrl: "/api/files/00000000-0000-4000-8000-000000000000" }));
check("PRD-10", "image id that was never uploaded -> 400", r.status === 400, r.body);
r = await admin("POST", "/api/uploads", form());
const prodImg = r.data?.url;
check("PRD-11", "admin uploads product photo", r.status === 201 && prodImg, r.body);
r = await admin("PATCH", `/api/admin/products/${p1}`, { imageUrl: prodImg });
check("PRD-12", "attach photo to product", r.status === 200 && r.data?.imageUrl === prodImg, r.body);
r = await admin("GET", `/api/admin/products?categoryId=${catId}`);
check("PRD-13", "filter products by category", r.status === 200 && r.data?.length === 3, r.data?.length);
r = await admin("DELETE", `/api/admin/categories/${catId}`);
check("CAT-04", "delete category that has products -> refused", r.status === 409, r.body);

r = await admin("PUT", `/api/admin/merchants/${mAId}/special-discounts`, { items: [{ productId: p2, discountPct: 50 }] });
check("MER-10", "special 50% on product 2 for merchant A", r.status === 200, r.body);
r = await admin("PUT", `/api/admin/merchants/${mAId}/special-discounts`, {
  items: [
    { productId: p2, discountPct: 50 },
    { productId: p2, discountPct: 20 },
  ],
});
check("MER-11", "same product twice in special discounts -> 400", r.status === 400, r.body);

/* ═════════════ 4. MERCHANT: catalogue & cart ═════════════ */
S("4. Merchant: catalogue, quote and placing orders");

const mA = client("merchant");
const mB = client("merchant");
r = await mA("POST", "/api/auth/login", { phone: ` ${phoneOf(3)} `, password: " Merch#1234 " });
check("AUTH-09", "merchant login with spaces around phone and password", r.status === 200, r.body);
await mB("POST", "/api/auth/login", { phone: phoneOf(4), password: "Merch#1234" });
const sk1 = client("store");
const sk2 = client("store");
await sk1("POST", "/api/auth/login", { phone: phoneOf(1), password: "Store#1234" });
await sk2("POST", "/api/auth/login", { phone: phoneOf(2), password: "Store#1234" });

r = await mA("GET", "/api/merchant/catalog");
const cp1 = r.data?.products?.find((p) => p.id === p1);
const cp2 = r.data?.products?.find((p) => p.id === p2);
check("CAT-M01", "catalog: 100 pack -> 90 after his 10%", cp1?.units.pack.net === 90, cp1?.units);
check("CAT-M02", "catalog: special 50% overrides 10% (25 -> 12.5)", cp2?.units.pack.net === 12.5 && cp2?.specialDiscount, cp2?.units);
check("CAT-M03", "catalog: hidden product not shown", !r.data?.products?.some((p) => p.id === pHidden));
check("CAT-M04", "catalog: min 2 packs = 24 pieces, 1 carton", cp1?.units.piece.min === 24 && cp1?.units.carton.min === 1, cp1?.units);
check("CAT-M05", "catalog: max 20 packs = 2 cartons / 240 pieces", cp2?.units.carton.max === 2 && cp2?.units.piece.max === 240, cp2?.units);
check("CAT-M06", "catalog has no cost/admin-only fields", !deepKeys(r.data).has("visible"), [...deepKeys(r.data)].slice(0, 40));
r = await mA("GET", `/api/files/${prodImg.split("/").pop()}`);
check("CAT-M07", "merchant can see the product photo", r.status === 200);

r = await mA("POST", "/api/merchant/quote", { items: [{ productId: p1, unit: "pack", qty: 3 }, { productId: p2, unit: "carton", qty: 1 }] });
check("QTE-01", "quote: 3x90 + 1 carton at 50% (120) = 390", r.data?.total === 390, r.data);
r = await mA("POST", "/api/merchant/quote", { items: [{ productId: p1, unit: "pack", qty: 1 }] });
check("QTE-02", "quote flags below minimum", r.data?.lines?.[0]?.belowMin === true, r.data);
r = await mA("POST", "/api/merchant/quote", { items: [{ productId: pHidden, unit: "pack", qty: 5 }] });
check("QTE-03", "quote marks hidden product unavailable", r.data?.lines?.[0]?.available === false, r.data);

const order = (items, notes) => ({ items, notes });
r = await mA("POST", "/api/merchant/orders", order([]));
check("ORD-01", "empty cart -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 1 }]));
check("ORD-02", "below minimum -> 400 with product name", r.status === 400 && r.err?.message?.includes("كشكول"), r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p2, unit: "pack", qty: 21 }]));
check("ORD-03", "above max -> 400 'أقصى كمية'", r.status === 400 && /أقصى كمية/.test(r.err?.message), r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p2, unit: "carton", qty: 2 }, { productId: p2, unit: "pack", qty: 1 }]));
check("ORD-04", "max counted across units (2 cartons + 1 pack = 21) -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: pHidden, unit: "pack", qty: 5 }]));
check("ORD-05", "hidden product -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2.5 }]));
check("ORD-06", "fractional quantity -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: -3 }]));
check("ORD-07", "negative quantity -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "box", qty: 3 }]));
check("ORD-08", "unknown unit -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 3 }], "x".repeat(501)));
check("ORD-09", "notes longer than 500 -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/orders", order([{ productId: "00000000-0000-4000-8000-000000000000", unit: "pack", qty: 3 }]));
check("ORD-10", "unknown product -> 400", r.status === 400, r.body);

r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 3 }, { productId: p1, unit: "pack", qty: 2 }, { productId: p2, unit: "carton", qty: 1 }], "عاجل"));
check("ORD-11", "place order (duplicate lines merged)", r.status === 201 && r.data?.number, r.body);
const o1 = r.data?.id;
r = await mA("GET", `/api/merchant/orders/${o1}`);
check("ORD-12", "order has 2 lines, 5 packs merged, estimate 5x90+120 = 570", r.data?.lines?.length === 2 && r.data?.estimatedTotal === 570, r.data);
check("ORD-13", "new order can be edited", r.data?.canEdit === true);

r = await mA("PUT", `/api/merchant/orders/${o1}`, order([{ productId: p1, unit: "pack", qty: 10 }, { productId: p2, unit: "carton", qty: 1 }]));
check("ORD-14", "edit while new", r.status === 200, r.body);
r = await mA("GET", `/api/merchant/orders/${o1}`);
check("ORD-15", "edited estimate = 10x90 + 120 = 1020", r.data?.estimatedTotal === 1020, r.data?.estimatedTotal);

r = await mB("GET", `/api/merchant/orders/${o1}`);
check("SEC-01", "another merchant can't open the order -> 404", r.status === 404, r.status);
r = await mB("PUT", `/api/merchant/orders/${o1}`, order([{ productId: p1, unit: "pack", qty: 2 }]));
check("SEC-02", "another merchant can't edit it -> 404", r.status === 404, r.status);
r = await mB("POST", `/api/merchant/orders/${o1}/cancel`, {});
check("SEC-03", "another merchant can't cancel it -> 404", r.status === 404, r.status);
r = await mA("GET", "/api/admin/orders");
check("SEC-04", "merchant page calling admin API -> 403", r.status === 403, r.status);
r = await mA("GET", "/api/store/orders?status=new");
check("SEC-05", "merchant calling storekeeper API -> 403", r.status === 403, r.status);

r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
const o2 = r.data?.id;
r = await mA("POST", `/api/merchant/orders/${o2}/cancel`, {});
check("ORD-16", "merchant cancels a new order", r.status === 200, r.body);
r = await mA("POST", `/api/merchant/orders/${o2}/cancel`, {});
check("ORD-17", "cancel twice is harmless", r.status === 200, r.body);
r = await mA("PUT", `/api/merchant/orders/${o2}`, order([{ productId: p1, unit: "pack", qty: 2 }]));
check("ORD-18", "edit a cancelled order -> 409", r.status === 409, r.body);

/* ═════════════ 5. STOREKEEPER ═════════════ */
S("5. Storekeeper: preparing");

r = await sk1("GET", "/api/store/orders?status=new");
check("STR-01", "order appears in storekeeper 'new' list", r.data?.orders?.some((o) => o.id === o1), r.data?.counts);
// Latest action first in every list.
const desc = (a) => a.every((x, i) => !i || a[i - 1] >= x);
const extra = [];
for (let i = 0; i < 2; i++) extra.push((await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]))).data?.id);
let nums = (await sk1("GET", "/api/store/orders?status=new")).data.orders.map((o) => o.number);
check("SRT-01", "storekeeper: newest order on top", nums.length > 1 && desc(nums), nums);
r = await mA("PUT", `/api/merchant/orders/${extra[0]}`, order([{ productId: p1, unit: "pack", qty: 3 }]));
const tops = [
  (await sk1("GET", "/api/store/orders?status=new")).data.orders[0]?.id,
  (await mA("GET", "/api/merchant/orders")).data[0]?.id,
  (await admin("GET", "/api/admin/orders")).data[0]?.id,
  (await admin("GET", "/api/admin/dashboard")).data.latest[0]?.id,
];
check("SRT-04", "editing an older order moves it to the top for everyone", r.status === 200 && tops.every((id) => id === extra[0]), { edited: extra[0], tops });
for (const id of extra) await mA("POST", `/api/merchant/orders/${id}/cancel`, {});
const adminNews = (await admin("GET", "/api/notifications")).data.items;
check("NOT-05", "admin is told when a merchant cancels", adminNews.some((n) => n.title.includes("اتلغى")), adminNews.slice(0, 3));
const acts = (await admin("GET", "/api/admin/orders")).data.map((o) => o.updatedAt);
check("SRT-02", "admin: latest action on top", acts.length > 1 && desc(acts), acts);
const topMerchant = async () => (await admin("GET", "/api/admin/merchants")).data[0]?.id;
const topBefore = await topMerchant();
await client("merchant")("POST", "/api/auth/login", { phone: phoneOf(4), password: "Merch#1234" });
check("SRT-05", "the merchant with the latest order is on top, and logging in moves nobody", topBefore === mAId && (await topMerchant()) === mAId, { topBefore, mAId });
await admin("PATCH", `/api/admin/products/${p1}`, { visible: true });
const adminIds = (await admin("GET", "/api/admin/products")).data.filter((p) => p.visible).map((p) => p.id);
const shopIds = (await mA("GET", "/api/merchant/catalog")).data.products.map((p) => p.id);
check("SRT-03", "merchant: last edited product on top, same order as the dashboard", shopIds.length > 1 && shopIds[0] === p1 && adminIds.join() === shopIds.join(), { adminIds, shopIds });
r = await sk1("GET", `/api/store/orders/${o1}`);
const keys = deepKeys(r.data);
check("STR-02", "storekeeper sees NO prices or totals", !["unitPrice", "price", "net", "total", "estimatedTotal", "finalTotal", "discountBp"].some((k) => keys.has(k)), [...keys]);
const lines1 = r.data?.lines ?? [];
r = await sk1("GET", `/api/store/orders/${o2}`);
r = await sk1("POST", `/api/store/orders/${o2}/start`, {});
check("STR-03", "start a cancelled order -> 409", r.status === 409, r.body);
r = await sk1("POST", `/api/store/orders/${o1}/finish`, { lines: lines1.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered })) });
check("STR-04", "finish before start -> 409", r.status === 409, r.body);

// Race: two storekeepers press "start" at the same moment.
const [ra, rb] = await Promise.all([sk1("POST", `/api/store/orders/${o1}/start`, {}), sk2("POST", `/api/store/orders/${o1}/start`, {})]);
check("STR-05", "two storekeepers start together -> exactly one wins", [ra.status, rb.status].sort().join() === "200,409", [ra.status, rb.status]);
const winner = ra.status === 200 ? sk1 : sk2;
const loser = ra.status === 200 ? sk2 : sk1;

r = await mA("PUT", `/api/merchant/orders/${o1}`, order([{ productId: p1, unit: "pack", qty: 2 }]));
check("ORD-19", "merchant edit after start -> 409", r.status === 409, r.body);
r = await mA("POST", `/api/merchant/orders/${o1}/cancel`, {});
check("ORD-20", "merchant cancel after start -> 409", r.status === 409, r.body);

// STR-06 on a separate order (merchant C), so the main order isn't touched.
const mC = client("merchant");
await mC("POST", "/api/auth/login", { phone: phoneOf(6), password: "Merch#1234" });
r = await mC("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
const oC = r.data?.id;
await winner("POST", `/api/store/orders/${oC}/start`, {});
const linesC = (await winner("GET", `/api/store/orders/${oC}`)).data?.lines ?? [];
r = await loser("POST", `/api/store/orders/${oC}/finish`, { lines: linesC.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered })) });
const doneC = (await winner("GET", `/api/store/orders/${oC}`)).data;
const loserId = (await loser("GET", "/api/auth/me")).data?.id;
check("STR-06", "a storekeeper can finish a colleague's order, recorded under who finished it", r.status === 200 && !!loserId && doneC?.preparedBy === loserId, { status: r.status, preparedBy: doneC?.preparedBy });

r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: [{ lineId: lines1[0].id, qtyPrepared: 1 }] });
check("STR-07", "finish with a line missing -> 400", r.status === 400, r.body);
r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: lines1.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered + 1 })) });
check("STR-08", "prepared more than ordered -> 400", r.status === 400, r.body);
r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: lines1.map((l) => ({ lineId: l.id, qtyPrepared: -1 })) });
check("STR-09", "negative prepared quantity -> 400", r.status === 400, r.body);

r = await mA("POST", "/api/uploads", form());
const receiptOfA = r.data?.id;
r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: lines1.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered })), invoiceImageId: receiptOfA });
check("STR-10", "using the merchant's upload as invoice photo -> 400", r.status === 400, r.body);

r = await winner("POST", "/api/uploads", form());
const invoiceImg = r.data?.id;
check("UPL-01", "storekeeper uploads invoice photo", r.status === 201, r.body);
// Partial: product 1 gets 8 of 10 packs, product 2 full.
const prepLines = lines1.map((l) => ({ lineId: l.id, qtyPrepared: l.unit === "pack" ? 8 : l.qtyOrdered }));
r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: prepLines, invoiceImageId: invoiceImg });
check("STR-11", "finish partial: 8x90 + 120 = 840", r.status === 200 && r.data?.finalTotal === 840, r.body);
r = await winner("POST", `/api/store/orders/${o1}/finish`, { lines: prepLines });
check("STR-12", "finish twice -> 409", r.status === 409, r.body);
r = await winner("GET", "/api/store/orders?status=prepared");
check("STR-13", "order in 'prepared' list", r.data?.orders?.some((o) => o.id === o1));

/* ═════════════ 6. MERCHANT: after preparing ═════════════ */
S("6. Merchant: prepared order, wallet, payments");

r = await mA("GET", `/api/merchant/orders/${o1}`);
check("PAY-01", "merchant sees final 840, remaining 840, 'prepared_partial'", r.data?.finalTotal === 840 && r.data?.remaining === 840 && r.data?.displayStatus === "prepared_partial", r.data);
r = await mA(`GET`, `/api/files/${invoiceImg}`);
check("PAY-02", "merchant can see the invoice photo of his order", r.status === 200, r.status);
r = await mB(`GET`, `/api/files/${invoiceImg}`);
check("SEC-06", "another merchant can't see that invoice photo", r.status === 404, r.status);
r = await mA("GET", "/api/merchant/home");
check("PAY-03", "home balance 840, can still order (limit 2000)", r.data?.balance === 840 && r.data?.canOrder === true, r.data);

r = await mA("POST", "/api/uploads", form(new TextEncoder().encode("hello"), "text/plain", "a.txt"));
check("UPL-02", "text file upload -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/uploads", form(new Uint8Array(5 * 1024 * 1024 + 10), "image/jpeg", "big.jpg"));
check("UPL-03", "image over 5 MB -> 400 (or 413)", r.status === 400 || r.status === 413, r.status);
r = await mA("POST", "/api/uploads", form(new TextEncoder().encode("<script>alert(1)</script>"), "image/png", "fake.png"));
check("UPL-04", "HTML disguised as PNG -> refused", r.status === 400, r.status);

r = await mA("POST", "/api/merchant/payments", { amount: 0, method: "instapay", receiptImageId: receiptOfA });
check("PAY-04", "payment amount 0 -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/payments", { amount: 300, method: "bitcoin", receiptImageId: receiptOfA });
check("PAY-05", "unknown method -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/payments", { amount: 300, method: "instapay" });
check("PAY-06", "payment without receipt -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/payments", { amount: 300, method: "instapay", receiptImageId: invoiceImg });
check("PAY-07", "using someone else's image as receipt -> 400", r.status === 400, r.body);
r = await mA("POST", "/api/merchant/payments", { amount: 300, method: "instapay", reference: "TX-1", receiptImageId: receiptOfA });
check("PAY-08", "submit 300 payment -> pending", r.status === 201 && r.data?.status === "pending", r.body);
const pay1 = r.data?.id;
r = await mA("POST", "/api/merchant/payments", { amount: 300, method: "instapay", receiptImageId: receiptOfA });
check("PAY-09", "same receipt twice -> 409", r.status === 409, r.body);
r = await mB(`GET`, `/api/files/${receiptOfA}`);
check("SEC-07", "another merchant can't see the receipt", r.status === 404, r.status);
r = await winner(`GET`, `/api/files/${receiptOfA}`);
check("SEC-08", "storekeeper can't see merchant receipts", r.status === 404, r.status);

r = await mA("GET", "/api/merchant/statement");
check("PAY-10", "statement: due 840, paid 0, pending 300", r.data?.due === 840 && r.data?.paid === 0 && r.data?.pending === 300, r.data);

/* ═════════════ 7. ADMIN: payments & orders ═════════════ */
S("7. Admin: reviewing payments and orders");

r = await admin("GET", "/api/admin/payments?status=pending");
check("ADP-01", "payment shows in admin pending list", r.data?.some((p) => p.id === pay1), r.data?.length);
r = await mA("POST", `/api/admin/payments/${pay1}/approve`, {});
check("SEC-09", "merchant can't approve his own payment", r.status === 403, r.status);
r = await admin("POST", `/api/admin/payments/${pay1}/approve`, {});
check("ADP-02", "admin approves", r.status === 200, r.body);
r = await admin("POST", `/api/admin/payments/${pay1}/approve`, {});
check("ADP-03", "approve twice -> 409", r.status === 409, r.body);
r = await admin("POST", `/api/admin/payments/${pay1}/reject`, { reason: "x" });
check("ADP-04", "reject an approved payment -> 409", r.status === 409, r.body);
r = await mA("GET", `/api/merchant/orders/${o1}`);
check("ADP-05", "order now part_paid, remaining 540", r.data?.displayStatus === "part_paid" && r.data?.remaining === 540, r.data);

r = await mA("POST", "/api/uploads", form());
r = await mA("POST", "/api/merchant/payments", { amount: 100, method: "wallet", receiptImageId: r.data?.id });
const pay2 = r.data?.id;
r = await admin("POST", `/api/admin/payments/${pay2}/reject`, { reason: "الوصل مش واضح" });
check("ADP-06", "admin rejects with reason", r.status === 200, r.body);
r = await mA("GET", "/api/merchant/statement");
check("ADP-07", "rejected payment doesn't reduce balance (540)", r.data?.balance === 540 && r.data?.moves?.some((m) => m.rejectReason === "الوصل مش واضح"), r.data);

r = await admin("POST", "/api/admin/payments", { merchantId: mAId, amount: 540, method: "cash" });
check("ADP-08", "admin records 540 cash -> approved at once", r.status === 201, r.body);
r = await mA("GET", `/api/merchant/orders/${o1}`);
check("ADP-09", "order becomes 'paid', remaining 0", r.data?.displayStatus === "paid" && r.data?.remaining === 0, r.data);
r = await admin("POST", "/api/admin/payments", { merchantId: sk1Id, amount: 10, method: "cash" });
check("ADP-10", "recording a payment for a storekeeper id -> 404", r.status === 404, r.body);
r = await admin("POST", "/api/admin/payments", { merchantId: mAId, amount: -10, method: "cash" });
check("ADP-11", "negative cash payment -> 400", r.status === 400, r.body);

r = await admin("GET", `/api/admin/orders/${o1}`);
check("ADO-01", "admin order details: final 840, paid 840", r.status === 200 && (r.data?.finalTotal === 840 || r.data?.total === 840), r.data);
r = await admin("POST", `/api/admin/orders/${o1}/cancel`, { reason: "x" });
check("ADO-02", "admin can't cancel a prepared order -> 409", r.status === 409, r.body);
r = await admin("GET", `/api/admin/orders?q=${encodeURIComponent("#")}`);
check("ADO-03", "search with just '#' doesn't crash", r.status === 200, r.status);

r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
const o3 = r.data?.id;
r = await admin("POST", `/api/admin/orders/${o3}/cancel`, { reason: "المنتج خلص" });
check("ADO-04", "admin cancels a new order with reason", r.status === 200, r.body);
r = await mA("GET", `/api/merchant/orders/${o3}`);
check("ADO-05", "merchant sees cancelled + reason", r.data?.status === "cancelled" && r.data?.cancelReason === "المنتج خلص", r.data);

/* ═════════════ 8. CREDIT LIMIT ═════════════ */
S("8. Credit limit");

r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
const o4 = r.data?.id;
await winner("POST", `/api/store/orders/${o4}/start`, {});
let st = await winner("GET", `/api/store/orders/${o4}`);
await winner("POST", `/api/store/orders/${o4}/finish`, { lines: st.data.lines.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered })) });
r = await admin("PATCH", `/api/admin/merchants/${mAId}`, { creditLimit: 100 });
r = await mA("GET", "/api/merchant/home");
check("LIM-01", "balance 180 >= limit 100 -> canOrder false", r.data?.balance === 180 && r.data?.canOrder === false, r.data);
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
check("LIM-02", "new order over the limit -> 409 with message", r.status === 409 && /أقصى مبلغ/.test(r.err?.message), r.body);
r = await admin("PATCH", `/api/admin/merchants/${mAId}`, { creditLimit: null });
r = await mA("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
check("LIM-03", "limit removed -> can order again", r.status === 201, r.body);
const o5 = r.data?.id;
r = await admin("PATCH", `/api/admin/merchants/${mAId}`, { creditLimit: 100 });
r = await mA("PUT", `/api/merchant/orders/${o5}`, order([{ productId: p1, unit: "pack", qty: 50 }]));
check("LIM-04", "while over the limit, editing a new order to a bigger one is refused", r.status === 409, r.status);

r = await mA("PUT", `/api/merchant/orders/${o5}`, order([{ productId: p1, unit: "pack", qty: 2 }]));
check("LIM-05", "while over the limit, an edit that doesn't grow the order is still allowed", r.status === 200, r.body);

// Open orders count. Merchant D: no discount, limit 500, product 1 pack = 100.
r = await admin("POST", "/api/admin/merchants", { name: "تاجر اختبار حد", phone: phoneOf(8), password: "Merch#1234", creditLimit: 500 });
const mDId = r.data?.id;
const mD = client("merchant");
await mD("POST", "/api/auth/login", { phone: phoneOf(8), password: "Merch#1234" });
const packs = (qty) => order([{ productId: p1, unit: "pack", qty }]);
r = await mD("POST", "/api/merchant/orders", packs(6));
check("LIM-06", "a single order bigger than the limit (600 > 500) -> 409", r.status === 409, r.body);
r = await mD("POST", "/api/merchant/orders", packs(3));
const oD = r.data?.id;
r = await mD("GET", "/api/merchant/home");
check("LIM-07", "open order of 300 is counted: available 200, balance 0", r.data?.available === 200 && r.data?.openOrders === 300 && r.data?.balance === 0, r.data);
r = await mD("POST", "/api/merchant/quote", packs(3));
check("LIM-08", "cart quote warns before ordering", /أقصى مبلغ/.test(r.data?.limitMessage ?? ""), r.data);
r = await mD("POST", "/api/merchant/quote", { ...packs(5), editingOrderId: oD });
check("LIM-09", "when editing, the order itself isn't counted twice", r.data?.limitMessage === null, r.data);
const race = await Promise.all([mD("POST", "/api/merchant/orders", packs(2)), mD("POST", "/api/merchant/orders", packs(2))]);
check("LIM-10", "two orders at the same moment with room for one -> exactly one accepted", race.map((x) => x.status).sort().join() === "201,409", race.map((x) => x.status));
r = await mD("GET", "/api/merchant/home");
check("LIM-11", "exactly at the limit is allowed, then canOrder false", r.data?.available === 0 && r.data?.canOrder === false, r.data);
r = await mD("PUT", `/api/merchant/orders/${oD}`, packs(4));
check("LIM-12", "growing an open order past the limit -> 409", r.status === 409, r.body);
await mD("POST", `/api/merchant/orders/${oD}/cancel`, {});
r = await mD("GET", "/api/merchant/home");
check("LIM-13", "cancelling an order frees its amount (300)", r.data?.available === 300 && r.data?.canOrder === true, r.data);
await admin("DELETE", `/api/admin/merchants/${mDId}`);

/* ═════════════ 9. PRICE CHANGES & HISTORY ═════════════ */
S("9. Price changes keep old orders");

const est5 = (await mA("GET", `/api/merchant/orders/${o5}`)).data?.estimatedTotal;
r = await admin("PATCH", `/api/admin/products/${p1}`, { packPrice: 200 });
r = await mA("GET", `/api/merchant/orders/${o1}`);
check("HIS-01", "old prepared order keeps old price (840)", r.data?.finalTotal === 840, r.data?.finalTotal);
r = await mA("GET", `/api/merchant/orders/${o5}`);
check("HIS-02", "new (not prepared) order keeps the price it was placed with", r.data?.estimatedTotal === est5, { before: est5, after: r.data?.estimatedTotal });
r = await admin("DELETE", `/api/admin/products/${p1}`);
check("HIS-03", "delete an ordered product -> 409 (hide instead)", r.status === 409, r.body);
r = await admin("PATCH", `/api/admin/products/${p1}`, { visible: false });
r = await mA("POST", "/api/merchant/quote", { items: [{ productId: p1, unit: "pack", qty: 2 }] });
check("HIS-04", "hidden product -> unavailable in cart", r.data?.lines?.[0]?.available === false, r.data);
r = await admin("PATCH", `/api/admin/products/${p1}`, { visible: true });

/* ═════════════ 10. NOTIFICATIONS ═════════════ */
S("10. Notifications");

r = await winner("GET", "/api/notifications");
check("NOT-01", "storekeeper got 'new order' notifications", r.data?.items?.some((n) => /أوردر جديد/.test(n.title)) ?? r.data?.notifications?.some?.((n) => /أوردر جديد/.test(n.title)), Object.keys(r.data ?? {}));
r = await mA("GET", "/api/notifications");
const mUnread = r.data?.unread;
check("NOT-02", "merchant got prepared/approved/rejected notifications", mUnread >= 3, r.data?.unread);
r = await mA("POST", "/api/notifications", {});
r = await mA("GET", "/api/notifications");
check("NOT-03", "mark all read -> unread 0", r.data?.unread === 0, r.data?.unread);

/* ═════════════ 11. SUSPEND / PASSWORD / SESSIONS ═════════════ */
S("11. Suspend, password reset, sessions");

r = await mB("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 2 }]));
const oB = r.data?.id;
r = await admin("POST", `/api/admin/merchants/${mBId}/suspend`, {});
check("SUS-01", "suspend merchant B", r.status === 200, r.body);
r = await mB("GET", "/api/merchant/home");
check("SUS-02", "suspended merchant is logged out at once", r.status === 401, r.status);
r = await client("merchant")("POST", "/api/auth/login", { phone: phoneOf(4), password: "Merch#1234" });
check("SUS-03", "suspended merchant can't log in (clear message)", r.status === 401 || r.status === 403, r.body);
r = await admin("GET", `/api/admin/orders/${oB}`);
check("SUS-04", "his unprepared order got cancelled", r.data?.status === "cancelled", r.data?.status);
r = await admin("POST", `/api/admin/merchants/${mBId}/suspend`, {});
check("SUS-05", "suspend twice -> 409", r.status === 409, r.body);
r = await admin("POST", `/api/admin/merchants/${mBId}/activate`, {});
r = await mB("POST", "/api/auth/login", { phone: phoneOf(4), password: "Merch#1234" });
check("SUS-06", "re-activated merchant logs in", r.status === 200, r.body);

r = await admin("POST", `/api/admin/merchants/${mBId}/password`, { password: "New#Pass99" });
check("PWD-01", "admin resets merchant password", r.status === 200, r.body);
r = await mB("GET", "/api/merchant/home");
check("PWD-02", "old session ends after password reset", r.status === 401, r.status);
r = await mB("POST", "/api/auth/login", { phone: phoneOf(4), password: "Merch#1234" });
check("PWD-03", "old password no longer works", r.status === 401, r.status);
r = await mB("POST", "/api/auth/login", { phone: phoneOf(4), password: "New#Pass99" });
check("PWD-04", "new password works", r.status === 200, r.status);
r = await admin("POST", `/api/admin/merchants/${mBId}/password`, { password: "123" });
check("PWD-05", "short new password -> 400", r.status === 400, r.body);

// Storekeeper suspended while preparing
r = await mA("POST", "/api/merchant/orders", order([{ productId: p2, unit: "pack", qty: 2 }]));
const o6 = r.data?.id;
await admin("PATCH", `/api/admin/merchants/${mAId}`, { creditLimit: null });
r = await mA("POST", "/api/merchant/orders", order([{ productId: p2, unit: "pack", qty: 2 }]));
const o7 = r.data?.id;
await sk2("POST", `/api/store/orders/${o7}/start`, {});
const sk2Name = sk2 === winner ? "winner" : "other";
r = await admin("POST", `/api/admin/staff/${sk2Id}/suspend`, {});
check("SUS-07", "suspend a storekeeper", r.status === 200, r.body);
r = await sk2("GET", "/api/store/orders?status=new");
check("SUS-08", "suspended storekeeper logged out", r.status === 401, r.status);
r = await sk1("POST", `/api/store/orders/${o7}/start`, {});
check("SUS-09", "order the suspended storekeeper was preparing is not stuck (someone can take it)", r.status === 200, { status: r.status, msg: r.err?.message, sk2Name });
r = await admin("POST", `/api/admin/staff/${sk2Id}/activate`, {});

// Logging out of one app keeps the others
const browser = client(null);
await browser("POST", "/api/auth/login", { phone: "01000000001", password: "Admin@123" });
await browser("POST", "/api/auth/login", { phone: phoneOf(3), password: "Merch#1234" });
await browser("POST", "/api/auth/login", { phone: phoneOf(1), password: "Store#1234" });
check("SES-01", "one browser holds three logins", ["aqsa_admin", "aqsa_merchant", "aqsa_store"].every((k) => browser.jar.has(k)), [...browser.jar.keys()]);
r = await browser("POST", "/api/auth/logout", undefined, { headers: { "x-aqsa-app": "merchant" } });
check("SES-02", "logout of merchant app keeps admin and store", !browser.jar.has("aqsa_merchant") && browser.jar.has("aqsa_admin") && browser.jar.has("aqsa_store"), [...browser.jar.keys()]);
r = await browser("GET", "/api/auth/me", undefined, { headers: { "x-aqsa-app": "admin" } });
check("SES-03", "admin still logged in", r.data?.role === "admin", r.body);

/* ═════════════ 12. THROTTLING ═════════════ */
S("12. Brute-force protection");

const bf = client(null);
const codes = [];
for (let i = 0; i < 7; i++) codes.push((await bf("POST", "/api/auth/login", { phone: phoneOf(6), password: "wrong" + i })).status);
check("THR-01", "after 5 wrong passwords -> 429 'wait'", codes.slice(5).every((c) => c === 429), codes);

r = await bf("POST", "/api/auth/login", { phone: phoneOf(1), password: "Store#1234" });
check("THR-02", "the lock is per phone: another account still logs in", r.status === 200, r.status);

/* ═════════════ 12b. CORRECTING A PREPARED ORDER ═════════════ */
S("12b. Correcting a prepared order");

r = await admin("POST", "/api/admin/merchants", { name: "تاجر اختبار تعديل", phone: phoneOf(9), password: "Merch#1234" });
const mEId = r.data?.id;
const mE = client("merchant");
await mE("POST", "/api/auth/login", { phone: phoneOf(9), password: "Merch#1234" });
r = await mE("POST", "/api/merchant/orders", order([{ productId: p1, unit: "pack", qty: 5 }]));
const oE = r.data?.id;
const fix = (qtyPrepared, extraDiscount, reason = "مرتجع اختبار") => ({ lines: [{ lineId: eLine, qtyPrepared }], extraDiscount, reason });
r = await admin("GET", `/api/admin/orders/${oE}`);
const eLine = r.data?.lines?.[0]?.id;
r = await admin("POST", `/api/admin/orders/${oE}/correct`, fix(3, 0));
check("COR-01", "can't correct an order that isn't prepared -> 409", r.status === 409, r.body);
// sk1, not "winner": sk2 was suspended above, so his login may be the one that ended.
await sk1("POST", `/api/store/orders/${oE}/start`, {});
await sk1("POST", `/api/store/orders/${oE}/finish`, { lines: [{ lineId: eLine, qtyPrepared: 4 }] });
r = await mE("GET", "/api/notifications");
check("NOT-04", "partial order: message names what is missing", r.data?.items?.some((n) => /جزء منه/.test(n.title) && /اتجهز 4 من 5 باكو/.test(n.body)), r.data?.items?.[0]);
const unit = (await mE("GET", `/api/merchant/orders/${oE}`)).data?.finalTotal / 4;
r = await admin("POST", `/api/admin/orders/${oE}/correct`, fix(3, 20));
check("COR-02", "one pack returned + 20 discount -> new total", r.status === 200 && r.data.finalTotal === unit * 3 - 20, r.body);
r = await mE("GET", "/api/merchant/home");
check("COR-03", "merchant balance follows the correction", r.data?.balance === unit * 3 - 20, r.data);
r = await mE("GET", `/api/merchant/orders/${oE}`);
check("COR-04", "merchant sees the discount and the reason", r.data?.extraDiscount === 20 && r.data?.correctionReason === "مرتجع اختبار" && r.data?.lines[0].qtyPrepared === 3, r.data);
r = await mE("GET", "/api/notifications");
check("COR-05", "merchant is notified", r.data?.items?.some((n) => /اتعدّل/.test(n.title)), r.data?.items?.[0]);
r = await admin("POST", `/api/admin/orders/${oE}/correct`, fix(6, 0));
check("COR-06", "more than ordered -> 400", r.status === 400, r.body);
r = await admin("POST", `/api/admin/orders/${oE}/correct`, fix(1, unit + 1));
check("COR-07", "discount bigger than the order -> 400", r.status === 400, r.body);
r = await admin("POST", `/api/admin/orders/${oE}/correct`, fix(2, 0, ""));
check("COR-08", "reason is required -> 400", r.status === 400, r.body);
r = await mE("POST", `/api/admin/orders/${oE}/correct`, fix(0, 0));
check("COR-09", "merchant can't correct his own order -> 403", r.status === 403, r.status);
r = await sk1("GET", `/api/store/orders/${oE}`);
check("COR-10", "storekeeper still sees no prices or discount", r.data && !/extraDiscount|finalTotal|correction/.test(JSON.stringify(r.data)), r.data);
await admin("DELETE", `/api/admin/merchants/${mEId}`);

/* ═════════════ 13. SETTINGS & OVERVIEW ═════════════ */
S("13. Settings and overview");

r = await admin("GET", "/api/admin/settings");
const oldSettings = r.data;
r = await admin("PATCH", "/api/admin/settings", { companyName: "" });
check("SET-01", "empty company name -> 400", r.status === 400, r.body);
r = await admin("PATCH", "/api/admin/settings", { supportPhone: oldSettings?.supportPhone ?? "01000000000" });
check("SET-02", "save settings", r.status === 200, r.body);
r = await admin("GET", "/api/admin/overview");
check("SET-03", "overview loads", r.status === 200, r.body);
r = await mA("GET", "/api/admin/settings");
check("SET-04", "merchant can't read admin settings", r.status === 403, r.status);

/* ═════════════ 14. MONEY ROUNDING ═════════════ */
S("14. Money rounding");

r = await admin("POST", "/api/admin/merchants", { name: "تاجر تقريب", phone: phoneOf(7), password: "Merch#1234", discountPct: 33.33 });
const mRId = r.data?.id;
const mR = client("merchant");
await mR("POST", "/api/auth/login", { phone: phoneOf(7), password: "Merch#1234" });
r = await admin("POST", "/api/admin/products", prod({ name: `تقريب QA ${sfx}`, piecePrice: 0.35, packPrice: 3.35, cartonPrice: 33.35, minPacks: 1 }));
const pR = r.data?.id;
r = await mR("POST", "/api/merchant/quote", { items: [{ productId: pR, unit: "piece", qty: 13 }, { productId: pR, unit: "pack", qty: 3 }] });
const q = r.data;
const sum = q?.lines?.reduce((a, l) => a + l.total, 0);
check("RND-01", "quote total equals the sum of its lines (no lost piasters)", q && Math.abs(sum - q.total) < 0.001, { sum, total: q?.total });
check("RND-02", "every amount has at most 2 decimals", q && [q.total, q.discount, ...q.lines.map((l) => l.total)].every((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6), q);
r = await mR("POST", "/api/merchant/orders", order([{ productId: pR, unit: "piece", qty: 13 }, { productId: pR, unit: "pack", qty: 3 }]));
const oR = r.data?.id;
r = await mR("GET", `/api/merchant/orders/${oR}`);
check("RND-03", "placed order estimate == quote total", r.data?.estimatedTotal === q?.total, { est: r.data?.estimatedTotal, q: q?.total });

/* ═════════════ 15. CLEAN UP & CASCADE DELETE ═════════════ */
S("15. Delete with history");
const payActs = (await admin("GET", "/api/admin/payments")).data.map((p) => p.reviewedAt ?? p.createdAt);
check("SRT-06", "admin payments: latest action on top", payActs.length > 1 && desc(payActs), payActs);

r = await admin("DELETE", `/api/admin/merchants/${mAId}`);
check("DEL-01", "delete merchant A removes him with orders and payments", r.status === 200, r.body);
r = await admin("GET", `/api/admin/orders/${o1}`);
check("DEL-02", "his orders are gone", r.status === 404, r.status);
r = await mA("GET", "/api/merchant/home");
check("DEL-03", "deleted merchant's session no longer works", r.status === 401, r.status);
r = await admin("DELETE", `/api/admin/staff/${sk1Id}`);
check("DEL-04", "storekeeper who prepared orders: delete allowed now his orders are gone, or refused with message", r.status === 200 || r.status === 409, r.body);
for (const id of [mBId, mCId, mRId]) await admin("DELETE", `/api/admin/merchants/${id}`);
for (const id of [sk1Id, sk2Id]) await admin("DELETE", `/api/admin/staff/${id}`);
for (const id of [p1, p2, pHidden, pR]) await admin("DELETE", `/api/admin/products/${id}`);
r = await admin("DELETE", `/api/admin/categories/${catId}`);
check("DEL-05", "test category removed after its products", r.status === 200, r.body);

/* ───────────── summary ───────────── */
const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length) {
  console.log("\nFailed:");
  for (const f of failed) console.log(`  ${f.id} ${f.name}  ${f.extra ?? ""}`);
}
if (process.argv.includes("--json")) console.log("\nJSON:" + JSON.stringify(results));
