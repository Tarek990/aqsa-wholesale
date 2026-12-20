// Quick end-to-end check of the admin API against a running server.
//   node scripts/smoke-admin.mjs [http://localhost:3100]
// Creates test data with a random suffix and deletes what it can at the end.

const BASE = process.argv[2] ?? "http://localhost:3100";
let pass = 0;
let fail = 0;

function client() {
  let cookie = "";
  return async (method, path, data, headers = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(data ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: data ? JSON.stringify(data) : undefined,
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0].endsWith("=") ? "" : set.split(";")[0];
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
    console.log("  ✗", name, extra === undefined ? "" : JSON.stringify(extra));
  }
}

const sfx = String(Date.now()).slice(-7);
const phone = (n) => `0109${n}${sfx}`.slice(0, 11);

const anon = client();
const admin = client();
const merchant = client();
const store = client();

console.log("Auth");
let r = await anon("GET", "/api/admin/merchants");
check("no login -> 401", r.status === 401, r);
r = await anon("POST", "/api/auth/login", { phone: "01000000001", password: "wrong" });
check("wrong password -> 401", r.status === 401, r);
r = await anon("POST", "/api/auth/login", { phone: "123", password: "x" });
check("bad phone -> 400 with field error", r.status === 400 && r.body?.error?.fields?.phone, r);
r = await admin("POST", "/api/auth/login", { phone: "01000000001", password: "Admin@123" });
check("admin login", r.status === 200 && r.body.data.role === "admin", r);
r = await merchant("POST", "/api/auth/login", { phone: "01000000002", password: "Merchant@123" });
check("merchant login", r.status === 200 && r.body.data.role === "merchant", r);
r = await store("POST", "/api/auth/login", { phone: "٠١٠٠٠٠٠٠٠٠٣", password: "Store@123" });
check("storekeeper login (Arabic digits)", r.status === 200 && r.body.data.role === "storekeeper", r);
r = await merchant("GET", "/api/admin/merchants");
check("merchant cannot use admin API -> 403", r.status === 403, r);
r = await store("GET", "/api/admin/products");
check("storekeeper cannot use admin API -> 403", r.status === 403, r);
r = await admin("GET", "/api/auth/me");
check("me", r.status === 200 && r.body.data.phone === "01000000001", r);
r = await admin("POST", "/api/admin/categories", { name: "x" }, { origin: "https://evil.example" });
check("cross-site write blocked -> 403", r.status === 403, r);

console.log("Categories & products");
r = await admin("POST", "/api/admin/categories", { name: `كشاكيل ${sfx}` });
check("create category", r.status === 201, r);
const catId = r.body?.data?.id;
r = await admin("POST", "/api/admin/categories", { name: `كشاكيل ${sfx}` });
check("duplicate category -> 409", r.status === 409, r);
const productBody = {
  name: `كشكول سلك ${sfx}`,
  categoryId: catId,
  size: "A4",
  piecePrice: 12.5,
  packPrice: 140,
  cartonPrice: 1350,
  piecesPerPack: 12,
  packsPerCarton: 10,
  minPacks: 2,
};
r = await admin("POST", "/api/admin/products", productBody);
check("create product", r.status === 201 && r.body.data.packPrice === 140 && r.body.data.categoryName, r);
const prodId = r.body?.data?.id;
r = await admin("POST", "/api/admin/products", { ...productBody, piecePrice: -1, piecesPerPack: 0 });
check("invalid product -> 400", r.status === 400 && r.body.error.fields.piecePrice && r.body.error.fields.piecesPerPack, r);
r = await admin("PATCH", `/api/admin/products/${prodId}`, { packPrice: 150.25, visible: false });
check("edit price & hide", r.status === 200 && r.body.data.packPrice === 150.25 && r.body.data.visible === false, r);
r = await admin("GET", `/api/admin/products?visible=false&categoryId=${catId}`);
check("filter products", r.status === 200 && r.body.data.some((p) => p.id === prodId), r);
r = await admin("DELETE", `/api/admin/categories/${catId}`);
check("can't delete category with products -> 409", r.status === 409, r);
r = await admin("GET", "/api/admin/products/not-a-uuid");
check("bad id -> 400", r.status === 400, r);

console.log("Merchants");
const mPhone = phone(1);
r = await admin("POST", "/api/admin/merchants", {
  name: "محمد قدري",
  phone: mPhone,
  password: "secret1",
  shopName: "مكتبة قدري",
  discountPct: 33,
  creditLimit: 20000,
});
check("create merchant", r.status === 201 && r.body.data.discountPct === 33 && r.body.data.creditLimit === 20000, r);
const mId = r.body?.data?.id;
r = await admin("POST", "/api/admin/merchants", { name: "مكرر", phone: mPhone, password: "secret1" });
check("duplicate phone -> 409", r.status === 409, r);
r = await admin("PUT", `/api/admin/merchants/${mId}/special-discounts`, { items: [{ productId: prodId, discountPct: 40 }] });
check("special discount", r.status === 200 && r.body.data.specialDiscounts[0]?.discountPct === 40, r);
r = await admin("PATCH", `/api/admin/merchants/${mId}`, { discountPct: 30, creditLimit: null });
check("edit discount, remove cap", r.status === 200 && r.body.data.discountPct === 30 && r.body.data.creditLimit === null, r);
r = await admin("GET", `/api/admin/merchants?q=${encodeURIComponent("قدري")}`);
check("search merchants", r.status === 200 && r.body.data.some((m) => m.id === mId), r);

const m2 = client();
r = await m2("POST", "/api/auth/login", { phone: mPhone, password: "secret1" });
check("new merchant can log in", r.status === 200, r);
r = await admin("POST", `/api/admin/merchants/${mId}/suspend`);
check("suspend merchant", r.status === 200 && r.body.data.merchant.active === false, r);
r = await m2("GET", "/api/auth/me");
check("suspended merchant is logged out", r.status === 401, r);
r = await m2("POST", "/api/auth/login", { phone: mPhone, password: "secret1" });
check("suspended merchant can't log in -> 403", r.status === 403, r);
r = await admin("POST", `/api/admin/merchants/${mId}/activate`);
check("activate merchant", r.status === 200 && r.body.data.active === true, r);
r = await admin("POST", `/api/admin/merchants/${mId}/password`, { password: "newpass1" });
check("reset password", r.status === 200, r);
r = await m2("POST", "/api/auth/login", { phone: mPhone, password: "newpass1" });
check("login with new password", r.status === 200, r);

console.log("Storekeepers");
const sPhone = phone(2);
r = await admin("POST", "/api/admin/staff", { name: "أحمد المخزن", phone: sPhone, password: "store11" });
check("create storekeeper", r.status === 201, r);
const sId = r.body?.data?.id;
r = await admin("PATCH", `/api/admin/staff/${sId}`, { name: "أحمد سمير" });
check("rename storekeeper", r.status === 200 && r.body.data.name === "أحمد سمير", r);
r = await admin("POST", `/api/admin/staff/${sId}/suspend`);
check("suspend storekeeper", r.status === 200, r);
r = await admin("POST", `/api/admin/staff/${sId}/activate`);
check("activate storekeeper", r.status === 200, r);
r = await admin("GET", "/api/admin/staff");
check("list storekeepers", r.status === 200 && r.body.data.some((s) => s.id === sId), r);

console.log("Settings & overview");
r = await admin("PATCH", "/api/admin/settings", { instapayNumber: "01012345678" });
check("update settings", r.status === 200 && r.body.data.instapayNumber === "01012345678", r);
r = await admin("GET", "/api/admin/overview");
check("overview", r.status === 200 && typeof r.body.data.merchants === "number", r);

console.log("Clean up");
r = await admin("DELETE", `/api/admin/merchants/${mId}`);
check("delete merchant without history", r.status === 200, r);
r = await admin("DELETE", `/api/admin/staff/${sId}`);
check("delete storekeeper", r.status === 200, r);
r = await admin("DELETE", `/api/admin/products/${prodId}`);
check("delete product never ordered", r.status === 200, r);
r = await admin("DELETE", `/api/admin/categories/${catId}`);
check("delete empty category", r.status === 200, r);
r = await admin("POST", "/api/auth/logout");
r = await admin("GET", "/api/auth/me");
check("logout", r.status === 401, r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
