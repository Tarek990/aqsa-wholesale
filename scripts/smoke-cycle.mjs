// End-to-end check of the full cycle against a running server:
// merchant orders -> storekeeper prepares -> merchant pays -> admin approves.
//   node scripts/smoke-cycle.mjs [http://localhost:3100]
// Creates its own category, product and merchant (random suffix) and deletes them at the end.

const BASE = process.argv[2] ?? "http://localhost:3100";
let pass = 0;
let fail = 0;

function client() {
  let cookie = "";
  return async (method, path, data, opts = {}) => {
    const isForm = data instanceof FormData;
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(data && !isForm ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
      body: data ? (isForm ? data : JSON.stringify(data)) : undefined,
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0].endsWith("=") ? "" : set.split(";")[0];
    if (opts.raw) return res;
    let body = null;
    try {
      body = await res.json();
    } catch {}
    return { status: res.status, body };
  };
}

function check(name, cond, extra) {
  if (cond) {
    pass++;
    console.log("  ✓", name);
  } else {
    fail++;
    console.log("  ✗", name, extra === undefined ? "" : JSON.stringify(extra).slice(0, 400));
  }
}

// 1x1 PNG
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const imageForm = () => {
  const f = new FormData();
  f.append("file", new Blob([PNG], { type: "image/png" }), "x.png");
  return f;
};

const sfx = String(Date.now()).slice(-6);
const admin = client();
const m = client();
const other = client();
const store = client();

console.log("Setup");
await admin("POST", "/api/auth/login", { phone: "01000000001", password: "Admin@123" });
await store("POST", "/api/auth/login", { phone: "01000000003", password: "Store@123" });
await other("POST", "/api/auth/login", { phone: "01000000002", password: "Merchant@123" });
let r = await admin("POST", "/api/admin/categories", { name: `قسم تجربة ${sfx}` });
const catId = r.body?.data?.id;
r = await admin("POST", "/api/admin/products", {
  name: `منتج تجربة ${sfx}`, categoryId: catId, size: "A4",
  piecePrice: 10, packPrice: 100, cartonPrice: 900, piecesPerPack: 12, packsPerCarton: 10, minPacks: 2, visible: true,
});
const p1 = r.body?.data?.id;
r = await admin("POST", "/api/admin/products", {
  name: `منتج خاص ${sfx}`, categoryId: catId, piecePrice: 5, packPrice: 50, cartonPrice: 450, piecesPerPack: 10, packsPerCarton: 10, minPacks: 1, visible: true,
});
const p2 = r.body?.data?.id;
const mPhone = `0105${sfx}99`.slice(0, 11);
r = await admin("POST", "/api/admin/merchants", { name: `تاجر دورة ${sfx}`, phone: mPhone, password: "cycle123", discountPct: 30, creditLimit: 1000 });
const mid = r.body?.data?.id;
await admin("PUT", `/api/admin/merchants/${mid}/special-discounts`, { items: [{ productId: p2, discountPct: 50 }] });
check("setup created category, 2 products, merchant", catId && p1 && p2 && mid, r);
r = await m("POST", "/api/auth/login", { phone: mPhone, password: "cycle123" });
check("merchant login", r.status === 200, r);

console.log("Merchant: catalog & ordering");
r = await m("GET", "/api/merchant/home");
check("home: 30% discount, balance 0, can order", r.body?.data?.discountPct === 30 && r.body.data.balance === 0 && r.body.data.canOrder, r);
r = await m("GET", "/api/merchant/catalog");
const cp1 = r.body?.data?.products?.find((p) => p.id === p1);
const cp2 = r.body?.data?.products?.find((p) => p.id === p2);
check("catalog: pack 100 -> 70 after 30%", cp1?.units.pack.price === 100 && cp1.units.pack.net === 70, cp1);
check("catalog: special 50% on product 2", cp2?.specialDiscount && cp2.units.pack.net === 25, cp2);
check("catalog: min 2 packs = 24 pieces", cp1?.units.pack.min === 2 && cp1.units.piece.min === 24 && cp1.units.carton.min === 1, cp1?.units);
r = await m("POST", "/api/merchant/orders", { items: [{ productId: p1, unit: "pack", qty: 1 }] });
check("below minimum -> 400", r.status === 400, r);
r = await store("POST", "/api/merchant/orders", { items: [{ productId: p1, unit: "pack", qty: 5 }] });
check("storekeeper can't order -> 403", r.status === 403, r);
r = await m("POST", "/api/merchant/orders", {
  items: [{ productId: p1, unit: "pack", qty: 3 }, { productId: p1, unit: "pack", qty: 2 }, { productId: p2, unit: "carton", qty: 1 }],
});
const o1 = r.body?.data?.id;
check("place order -> 201 with number", r.status === 201 && r.body.data.number > 1000, r);
r = await m("GET", `/api/merchant/orders/${o1}`);
check("duplicate lines merged (5 packs)", r.body?.data?.lines?.find((l) => l.productId === p1)?.qtyOrdered === 5, r.body?.data?.lines);
check("estimated total = 5*70 + 225 = 575", r.body?.data?.estimatedTotal === 575, r.body?.data);
r = await m("PUT", `/api/merchant/orders/${o1}`, { items: [{ productId: p1, unit: "pack", qty: 10 }, { productId: p2, unit: "carton", qty: 1 }], notes: "بسرعة" });
check("edit while new -> ok", r.status === 200, r);
r = await m("GET", `/api/merchant/orders/${o1}`);
check("edited total = 10*70 + 225 = 925", r.body?.data?.estimatedTotal === 925 && r.body.data.canEdit, r.body?.data);
r = await m("POST", "/api/merchant/orders", { items: [{ productId: p2, unit: "pack", qty: 1 }] });
const o2 = r.body?.data?.id;
r = await m("POST", `/api/merchant/orders/${o2}/cancel`);
check("merchant cancels new order", r.status === 200, r);
r = await other("GET", `/api/merchant/orders/${o1}`);
check("another merchant can't see the order -> 404", r.status === 404, r);

console.log("Storekeeper");
r = await store("GET", "/api/store/orders?status=new");
const so = r.body?.data?.orders?.find((o) => o.id === o1);
check("order shows in storekeeper 'new' list", !!so, r.body?.data);
check("cancelled order not in list", !r.body?.data?.orders?.some((o) => o.id === o2));
r = await store("GET", `/api/store/orders/${o1}`);
const sd = r.body?.data;
check("storekeeper sees no prices", sd && !JSON.stringify(sd).match(/price|total|net|discount/i), sd);
r = await store("POST", `/api/store/orders/${o1}/finish`, { lines: sd.lines.map((l) => ({ lineId: l.id, qtyPrepared: l.qtyOrdered })) });
check("finish before start -> 409", r.status === 409, r);
r = await store("POST", `/api/store/orders/${o1}/start`);
check("start preparing", r.status === 200, r);
r = await m("PUT", `/api/merchant/orders/${o1}`, { items: [{ productId: p1, unit: "pack", qty: 2 }] });
check("merchant edit after start -> 409", r.status === 409, r);
r = await m("POST", `/api/merchant/orders/${o1}/cancel`);
check("merchant cancel after start -> 409", r.status === 409, r);
r = await store("POST", "/api/uploads", imageForm());
const inv = r.body?.data?.id;
check("upload invoice photo", r.status === 201 && inv, r);
const l1 = sd.lines.find((l) => l.productName.startsWith("منتج تجربة"));
const l2 = sd.lines.find((l) => l.productName.startsWith("منتج خاص"));
r = await store("POST", `/api/store/orders/${o1}/finish`, { lines: [{ lineId: l1.id, qtyPrepared: 11 }, { lineId: l2.id, qtyPrepared: 0 }] });
check("prepared more than ordered -> 400", r.status === 400, r);
r = await store("POST", `/api/store/orders/${o1}/finish`, { lines: [{ lineId: l1.id, qtyPrepared: 8 }, { lineId: l2.id, qtyPrepared: 0 }], invoiceImageId: inv });
check("finish: 8 of 10 packs, product 2 not available -> 560", r.status === 200 && r.body.data.finalTotal === 560, r);

console.log("Merchant: after preparation");
r = await m("GET", `/api/merchant/orders/${o1}`);
check("order prepared_partial, remaining 560", r.body?.data?.displayStatus === "prepared_partial" && r.body.data.remaining === 560, r.body?.data);
const invUrl = r.body?.data?.invoiceImageUrl;
let raw = await m("GET", invUrl, undefined, { raw: true });
check("merchant can open his invoice photo", raw.status === 200 && raw.headers.get("content-type") === "image/png", raw.status);
raw = await other("GET", invUrl, undefined, { raw: true });
check("another merchant can't open it -> 404", raw.status === 404, raw.status);
r = await m("GET", "/api/notifications");
check("merchant got notifications (start + prepared)", r.body?.data?.items?.some((n) => n.title.includes("اتجهز")) && r.body.data.unread >= 2, r.body?.data);
r = await m("POST", "/api/notifications");
r = await m("GET", "/api/merchant/home");
check("balance 560, unread 0", r.body?.data?.balance === 560 && r.body.data.unread === 0, r.body?.data);

console.log("Credit limit");
r = await admin("PATCH", `/api/admin/merchants/${mid}`, { creditLimit: 500 });
r = await m("POST", "/api/merchant/orders", { items: [{ productId: p1, unit: "pack", qty: 2 }] });
check("over credit limit -> 409", r.status === 409, r);
r = await m("GET", "/api/merchant/home");
check("home says canOrder = false", r.body?.data?.canOrder === false, r.body?.data);

console.log("Payments");
r = await m("POST", "/api/uploads", imageForm());
const rec = r.body?.data?.id;
r = await m("POST", "/api/merchant/payments", { amount: 300, method: "instapay", reference: "IP-1", receiptImageId: inv });
check("can't use someone else's photo -> 400", r.status === 400, r);
r = await m("POST", "/api/merchant/payments", { amount: 300, method: "instapay", reference: "IP-1", receiptImageId: rec });
const pay1 = r.body?.data?.id;
check("submit payment -> pending", r.status === 201 && r.body.data.status === "pending", r);
r = await m("POST", "/api/merchant/payments", { amount: 300, method: "instapay", receiptImageId: rec });
check("same receipt twice -> 409", r.status === 409, r);
r = await m("GET", "/api/merchant/statement");
check("statement: due 560, paid 0, pending 300", r.body?.data?.due === 560 && r.body.data.paid === 0 && r.body.data.pending === 300, r.body?.data);
r = await admin("GET", "/api/admin/payments?status=pending");
check("admin sees pending payment", r.body?.data?.some((p) => p.id === pay1), r.body?.data?.length);
r = await m("POST", `/api/admin/payments/${pay1}/approve`);
check("merchant can't approve -> 403", r.status === 403, r);
r = await admin("POST", `/api/admin/payments/${pay1}/approve`);
check("admin approves", r.status === 200, r);
r = await admin("POST", `/api/admin/payments/${pay1}/approve`);
check("approve twice -> 409", r.status === 409, r);
r = await m("GET", `/api/merchant/orders/${o1}`);
check("order part_paid, remaining 260", r.body?.data?.displayStatus === "part_paid" && r.body.data.remaining === 260, r.body?.data);
r = await admin("POST", "/api/admin/payments", { merchantId: mid, amount: 260, method: "cash" });
check("admin records cash payment", r.status === 201, r);
r = await m("GET", "/api/merchant/orders");
check("order now paid", r.body?.data?.find((o) => o.id === o1)?.displayStatus === "paid", r.body?.data);
r = await m("POST", "/api/uploads", imageForm());
const rec2 = r.body?.data?.id;
r = await m("POST", "/api/merchant/payments", { amount: 50, method: "wallet", receiptImageId: rec2 });
r = await admin("POST", `/api/admin/payments/${r.body?.data?.id}/reject`, { reason: "الوصل مش واضح" });
check("admin rejects a payment", r.status === 200, r);
r = await m("GET", "/api/merchant/statement");
check("statement: balance 0, rejected shown", r.body?.data?.balance === 0 && r.body.data.moves.some((x) => x.status === "rejected"), r.body?.data);

console.log("Admin orders");
r = await admin("GET", "/api/admin/orders?status=prepared");
check("admin orders list", r.body?.data?.some((o) => o.id === o1), r.status);
r = await admin("GET", `/api/admin/orders/${o1}`);
check("admin order detail with prices + storekeeper name", r.body?.data?.finalTotal === 560 && r.body.data.preparedByName, r.body?.data);
r = await admin("POST", `/api/admin/orders/${o1}/cancel`, { reason: "x" });
check("admin can't cancel a prepared order -> 409", r.status === 409, r);
r = await admin("PATCH", `/api/admin/merchants/${mid}`, { creditLimit: null });
r = await m("POST", "/api/merchant/orders", { items: [{ productId: p1, unit: "carton", qty: 1 }] });
const o3 = r.body?.data?.id;
r = await admin("POST", `/api/admin/orders/${o3}/cancel`, { reason: "مفيش بضاعة" });
check("admin cancels a new order", r.status === 200, r);
r = await m("GET", `/api/merchant/orders/${o3}`);
check("merchant sees it cancelled with reason", r.body?.data?.status === "cancelled" && r.body.data.cancelReason === "مفيش بضاعة", r.body?.data);

console.log("Clean up");
r = await admin("DELETE", `/api/admin/merchants/${mid}`);
check("delete merchant with all his orders/payments", r.status === 200 && r.body.data.deletedOrders === 3 && r.body.data.deletedPayments === 3, r);
r = await admin("DELETE", `/api/admin/products/${p1}`);
const r2 = await admin("DELETE", `/api/admin/products/${p2}`);
const r3 = await admin("DELETE", `/api/admin/categories/${catId}`);
check("delete test products and category", r.status === 200 && r2.status === 200 && r3.status === 200, [r, r2, r3]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
