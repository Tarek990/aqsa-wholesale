"use client";

import { useState } from "react";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, PageHead, PasswordInput, Select } from "@/components/ui";
import { api, ApiClientError, egp } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { PasswordDialog } from "@/components/password-dialog";

type Merchant = {
  id: string;
  name: string;
  phone: string;
  active: boolean;
  shopName: string | null;
  address: string | null;
  notes: string | null;
  discountPct: number;
  creditLimit: number | null;
  balance: number;
  specialDiscountCount: number;
  openOrders: number;
  totalOrders: number;
  totalPayments: number;
};
type MerchantDetail = Merchant & {
  specialDiscounts: { productId: string; productName: string; discountPct: number }[];
  openOrderList: { id: string; number: number; status: string }[];
};
type Product = { id: string; name: string; size: string | null };

export default function MerchantsPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error, reload } = useData<Merchant[]>(`/api/admin/merchants${qs ? `?${qs}` : ""}`);

  const [editing, setEditing] = useState<MerchantDetail | "new" | null>(null);
  const [action, setAction] = useState<{ kind: "suspend" | "delete" | "password"; m: MerchantDetail } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function open(m: Merchant, then: (d: MerchantDetail) => void) {
    setBusyId(m.id);
    try {
      then(await api<MerchantDetail>("GET", `/api/admin/merchants/${m.id}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusyId(null);
  }
  async function activate(m: Merchant) {
    setBusyId(m.id);
    try {
      await api("POST", `/api/admin/merchants/${m.id}/activate`);
      toast.ok(`اتفعّل حساب ${m.name}.`);
      reload();
    } catch {} // api() already showed the error
    setBusyId(null);
  }

  return (
    <>
      <PageHead
        title="التجار"
        sub="الحسابات ونسب الخصم والحد الأقصى"
        action={<Button onClick={() => setEditing("new")}>+ إضافة تاجر</Button>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="بحث بالاسم أو الموبايل أو المحل" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-40">
          <option value="">كل الحالات</option>
          <option value="active">مفعّل</option>
          <option value="suspended">موقوف</option>
        </Select>
      </div>
      <Card className="overflow-x-auto">
        {loading && !data ? (
          <Loading />
        ) : error && !data ? (
          <LoadError message={error} onRetry={reload} busy={loading} />
        ) : !data?.length ? (
          <Empty>{q || status ? "مفيش نتايج." : "لسه مفيش تجار. دوس «إضافة تاجر» عشان تضيف أول واحد."}</Empty>
        ) : (
          <table className="t">
            <thead>
              <tr>
                <th style={{ width: "22%" }}>التاجر</th>
                <th>الموبايل</th>
                <th>الخصم</th>
                <th>أقصى مبلغ عليه</th>
                <th>عليه</th>
                <th>الحالة</th>
                <th style={{ width: "28%" }}></th>
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="font-bold">{m.name}</div>
                    {m.shopName && <div className="text-xs text-muted">{m.shopName}</div>}
                  </td>
                  <td className="num" dir="ltr" style={{ textAlign: "right" }}>
                    {m.phone}
                  </td>
                  <td>
                    <Chip tone={m.discountPct > 0 ? "discount" : "muted"}>{m.discountPct}%</Chip>
                    {m.specialDiscountCount > 0 && <div className="mt-1 text-xs text-red-600">+ {m.specialDiscountCount} خصم خاص</div>}
                  </td>
                  <td className="num">{m.creditLimit == null ? <span className="text-muted">من غير حد</span> : egp(m.creditLimit)}</td>
                  <td className={`num font-bold ${m.balance > 0 ? "text-bad" : "text-ok"}`}>{egp(m.balance)}</td>
                  <td>{m.active ? <Chip tone="ok">مفعّل</Chip> : <Chip tone="muted">موقوف</Chip>}</td>
                  <td>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Button size="sm" disabled={busyId === m.id} onClick={() => open(m, setEditing)}>
                        {busyId === m.id ? "لحظة…" : "تعديل"}
                      </Button>
                      <Button size="sm" kind="ghost" disabled={busyId === m.id} onClick={() => open(m, (d) => setAction({ kind: "password", m: d }))}>
                        باسورد
                      </Button>
                      {m.active ? (
                        <Button size="sm" kind="ghost" disabled={busyId === m.id} onClick={() => open(m, (d) => setAction({ kind: "suspend", m: d }))}>
                          إيقاف
                        </Button>
                      ) : (
                        <Button size="sm" kind="soft" disabled={busyId === m.id} onClick={() => activate(m)}>
                          تفعيل
                        </Button>
                      )}
                      <Button size="sm" kind="ghost" className="!text-bad" disabled={busyId === m.id} onClick={() => open(m, (d) => setAction({ kind: "delete", m: d }))}>
                        حذف
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {editing && (
        <MerchantForm
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            toast.ok(msg);
            reload();
          }}
        />
      )}
      {action?.kind === "suspend" && (
        <SuspendDialog
          m={action.m}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null);
            toast.ok(msg);
            reload();
          }}
        />
      )}
      {action?.kind === "delete" && (
        <DeleteDialog
          m={action.m}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null);
            toast.ok(msg);
            reload();
          }}
        />
      )}
      {action?.kind === "password" && (
        <PasswordDialog
          path={`/api/admin/merchants/${action.m.id}/password`}
          name={action.m.name}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null);
            toast.ok(msg);
          }}
        />
      )}
    </>
  );
}

/* ───────────── Add / edit ───────────── */

function MerchantForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: MerchantDetail | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [f, setF] = useState({
    name: initial?.name ?? "",
    phone: initial?.phone ?? "",
    password: "",
    shopName: initial?.shopName ?? "",
    address: initial?.address ?? "",
    notes: initial?.notes ?? "",
    discountPct: String(initial?.discountPct ?? 0),
    creditLimit: initial?.creditLimit == null ? "" : String(initial.creditLimit),
  });
  const [specials, setSpecials] = useState(
    (initial?.specialDiscounts ?? []).map((s) => ({ productId: s.productId, discountPct: String(s.discountPct) })),
  );
  const { data: products } = useData<Product[]>("/api/admin/products");
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    const payload = {
      name: f.name,
      phone: f.phone,
      shopName: f.shopName,
      address: f.address,
      notes: f.notes,
      discountPct: Number(f.discountPct || 0),
      creditLimit: f.creditLimit.trim() === "" ? null : Number(f.creditLimit),
      ...(initial ? {} : { password: f.password }),
    };
    const items = specials
      .filter((s) => s.productId)
      .map((s) => ({ productId: s.productId, discountPct: Number(s.discountPct || 0) }));
    try {
      const saved = initial
        ? await api<MerchantDetail>("PATCH", `/api/admin/merchants/${initial.id}`, payload)
        : await api<MerchantDetail>("POST", "/api/admin/merchants", payload);
      await api("PUT", `/api/admin/merchants/${saved.id}/special-discounts`, { items });
      onSaved(initial ? `اتحفظت بيانات ${saved.name}.` : `اتضاف ${saved.name}. يقدر يدخل برقم موبايله والباسورد اللي كتبته.`);
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  const used = new Set(specials.map((s) => s.productId));

  return (
    <Modal open title={initial ? `تعديل ${initial.name}` : "إضافة تاجر"} onClose={onClose} wide>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="اسم التاجر" error={fields.name}>
            <Input value={f.name} onChange={set("name")} required />
          </Field>
          <Field label="اسم المحل (اختياري)" error={fields.shopName}>
            <Input value={f.shopName} onChange={set("shopName")} />
          </Field>
          <Field label="رقم الموبايل" error={fields.phone} hint="ده اللي هيدخل بيه.">
            <Input value={f.phone} onChange={set("phone")} dir="ltr" className="text-left" inputMode="tel" required />
          </Field>
          {!initial && (
            <Field label="الباسورد" error={fields.password} hint="6 حروف على الأقل. ابعتهوله بنفسك.">
              <PasswordInput value={f.password} onChange={set("password")} autoComplete="new-password" required minLength={6} />
            </Field>
          )}
          <Field label="نسبة الخصم %" error={fields.discountPct} hint="بتتطبق على كل منتجاته.">
            <Input type="number" min={0} max={100} step="0.01" value={f.discountPct} onChange={set("discountPct")} />
          </Field>
          <Field
            label="أقصى مبلغ يبقى عليه (اختياري)"
            error={fields.creditLimit}
            hint="اللي عليه + أوردراته اللي لسه ما اتجهزتش مش هيعدّوا الرقم ده. سيبه فاضي = مفيش حد."
          >
            <Input type="number" min={0} step="0.01" value={f.creditLimit} onChange={set("creditLimit")} placeholder="من غير حد" />
          </Field>
          <Field label="العنوان (اختياري)" error={fields.address}>
            <Input value={f.address} onChange={set("address")} />
          </Field>
          <Field label="ملاحظات (اختياري)" error={fields.notes}>
            <Input value={f.notes} onChange={set("notes")} />
          </Field>
        </div>

        <div className="rounded-2xl border border-line bg-soft p-4">
          <div className="mb-1 font-bold">خصم خاص لمنتجات معيّنة</div>
          <p className="mb-3 text-xs text-muted">المنتجات دي هتاخد النسبة دي بدل نسبته العادية. الباقي يفضل على النسبة العادية.</p>
          <div className="flex flex-col gap-2">
            {specials.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <Select
                  value={s.productId}
                  onChange={(e) => setSpecials(specials.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))}
                >
                  <option value="">اختار منتج</option>
                  {(products ?? [])
                    .filter((p) => p.id === s.productId || !used.has(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.size ? ` — ${p.size}` : ""}
                      </option>
                    ))}
                </Select>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  className="!w-28"
                  value={s.discountPct}
                  onChange={(e) => setSpecials(specials.map((x, j) => (j === i ? { ...x, discountPct: e.target.value } : x)))}
                  aria-label="النسبة"
                />
                <span className="text-sm text-muted">%</span>
                <Button type="button" size="sm" kind="ghost" onClick={() => setSpecials(specials.filter((_, j) => j !== i))}>
                  شيل
                </Button>
              </div>
            ))}
            {products && products.length === 0 ? (
              <p className="text-xs text-muted">مفيش منتجات لسه. ضيف منتجات الأول من صفحة المنتجات.</p>
            ) : (
              <div>
                <Button type="button" size="sm" kind="soft" onClick={() => setSpecials([...specials, { productId: "", discountPct: "" }])}>
                  + خصم خاص لمنتج
                </Button>
              </div>
            )}
          </div>
        </div>

        {err && <Alert>{err}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "بيتحفظ…" : initial ? "حفظ التعديلات" : "إضافة التاجر"}
          </Button>
          <Button type="button" kind="ghost" onClick={onClose}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ───────────── Suspend / delete / password ───────────── */

function SuspendDialog({ m, onClose, onDone }: { m: MerchantDetail; onClose: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = m.openOrderList;
  async function go() {
    setBusy(true);
    try {
      const r = await api<{ cancelledOrders: number[] }>("POST", `/api/admin/merchants/${m.id}/suspend`);
      onDone(
        r.cancelledOrders.length
          ? `اتوقف ${m.name} واتلغى ${r.cancelledOrders.length} أوردر.`
          : `اتوقف ${m.name}.`,
      );
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Confirm
      open
      title={`إيقاف حساب ${m.name}؟`}
      confirmText="أيوه، أوقفه"
      busy={busy}
      error={err}
      onConfirm={go}
      onCancel={onClose}
      body={
        <>
          <p>التاجر مش هيقدر يدخل ولا يطلب لحد ما تفعّله تاني. كشف حسابه والفلوس اللي عليه بيفضلوا زي ما هما.</p>
          {open.length ? (
            <p className="mt-2 font-bold text-bad">
              هيتلغي {open.length} أوردر لسه ما اتجهزش (رقم {open.map((o) => o.number).join("، ")})، وأمين المخزن والتاجر هيوصلهم إشعار.
            </p>
          ) : (
            <p className="mt-2 text-muted">مفيش أوردرات مفتوحة عنده هتتلغي.</p>
          )}
        </>
      }
    />
  );
}

function DeleteDialog({ m, onClose, onDone }: { m: MerchantDetail; onClose: () => void; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    try {
      const r = await api<{ deletedOrders: number; deletedPayments: number }>("DELETE", `/api/admin/merchants/${m.id}`);
      onDone(
        r.deletedOrders || r.deletedPayments
          ? `اتحذف ${m.name} ومعاه ${r.deletedOrders} أوردر و${r.deletedPayments} دفعة.`
          : `اتحذف ${m.name}.`,
      );
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Confirm
      open
      title={`حذف ${m.name}؟`}
      confirmText="أيوه، احذفه"
      busy={busy}
      error={err}
      onConfirm={go}
      onCancel={onClose}
      body={
        <>
          <p>الحذف نهائي ومينفعش يرجع.</p>
          {m.totalOrders || m.totalPayments ? (
            <p className="mt-2 font-bold text-bad">
              هيتحذف معاه كل حاجته: {m.totalOrders} أوردر و{m.totalPayments} دفعة، وكشف حسابه كله. لو عايز تمنعه من الدخول بس وتحتفظ بحساباته، اعمله إيقاف بدل الحذف.
            </p>
          ) : (
            <p className="mt-2 text-muted">التاجر ده ملوش أوردرات ولا مدفوعات.</p>
          )}
        </>
      }
    />
  );
}
