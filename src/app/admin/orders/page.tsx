"use client";

import { useState } from "react";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, PageHead, Select } from "@/components/ui";
import { api, ApiClientError, dateAr, egp, num } from "@/lib/api-client";
import { LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";

type Row = {
  id: string;
  number: number;
  status: "new" | "preparing" | "prepared" | "cancelled";
  createdAt: string;
  estimatedTotal: number;
  finalTotal: number | null;
  merchantName: string;
  shopName: string | null;
  lineCount: number;
};
type Detail = {
  id: string;
  number: number;
  status: Row["status"];
  displayStatus: string;
  notes: string | null;
  createdAt: string;
  cancelReason: string | null;
  invoiceImageUrl: string | null;
  estimatedTotal: number;
  finalTotal: number | null;
  extraDiscount: number;
  correctionReason: string | null;
  correctedAt: string | null;
  paid: number;
  remaining: number | null;
  merchantName: string;
  shopName: string | null;
  preparedByName: string | null;
  lines: { id: string; productName: string; unit: "piece" | "pack" | "carton"; qtyOrdered: number; qtyPrepared: number | null; price: number; net: number; discountPct: number; total: number }[];
};

const ST: Record<Row["status"], [string, "brand" | "warn" | "ok" | "muted"]> = {
  new: ["جديد", "brand"],
  preparing: ["بيتجهز", "warn"],
  prepared: ["اتجهز", "ok"],
  cancelled: ["ملغي", "muted"],
};
const UNIT = { piece: "قطعة", pack: "باكو", carton: "كرتونة" };

export default function OrdersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const qs = new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(status ? { status } : {}) }).toString();
  const { data, error, loading, switching, reload } = useData<Row[]>(`/api/admin/orders${qs ? `?${qs}` : ""}`);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <PageHead title="الأوردرات" sub="كل أوردرات التجار وحالتها. تقدر تلغي أوردر لسه ما اتجهزش، أو تعدّل أوردر اتجهز." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="بحث برقم الأوردر أو اسم التاجر" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-40">
          <option value="">كل الحالات</option>
          <option value="new">جديد</option>
          <option value="preparing">بيتجهز</option>
          <option value="prepared">اتجهز</option>
          <option value="cancelled">ملغي</option>
        </Select>
      </div>
      {error && !switching && <LoadError message={error} onRetry={reload} busy={loading} />}
      <Card className="overflow-x-auto">
        {error && !data ? null : !data ? (
          <Loading />
        ) : !data.length ? (
          <Empty>مفيش أوردرات.</Empty>
        ) : (
          <table className="t">
            <thead>
              <tr>
                <th>رقم</th>
                <th>التاجر</th>
                <th>التاريخ</th>
                <th>أصناف</th>
                <th>القيمة</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id}>
                  <td className="font-bold">#{num(o.number)}</td>
                  <td>
                    <div className="font-bold">{o.merchantName}</div>
                    {o.shopName && <div className="text-xs text-muted">{o.shopName}</div>}
                  </td>
                  <td>{dateAr(o.createdAt)}</td>
                  <td>{num(o.lineCount)}</td>
                  <td>
                    {o.status === "prepared" ? egp(o.finalTotal) : egp(o.estimatedTotal)}
                    {o.status !== "prepared" && o.status !== "cancelled" && <div className="text-xs text-muted">تقريبي</div>}
                  </td>
                  <td>
                    <Chip tone={ST[o.status][1]}>{ST[o.status][0]}</Chip>
                  </td>
                  <td>
                    <Button size="sm" kind="ghost" onClick={() => setOpen(o.id)}>
                      التفاصيل
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {open && <OrderDialog id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}

function OrderDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data: o, error, loading, reload } = useData<Detail>(`/api/admin/orders/${id}`);
  const [cancel, setCancel] = useState(false);
  const [correct, setCorrect] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function doCancel() {
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/admin/orders/${id}/cancel`, { reason: reason || null });
      toast.ok(`أوردر #${num(o?.number)} اتلغى.`);
      setCancel(false);
      reload();
      onChanged();
    } catch (e) {
      setErr((e as ApiClientError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={o ? `أوردر #${num(o.number)}` : "الأوردر"} onClose={onClose} wide>
      {error && <LoadError message={error} onRetry={reload} busy={loading} />}
      {!o ? (
        !error && <Loading />
      ) : correct ? (
        <CorrectForm
          o={o}
          onCancel={() => setCorrect(false)}
          onSaved={() => {
            setCorrect(false);
            reload();
            onChanged();
          }}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
            <span>
              <b>{o.merchantName}</b>
              {o.shopName ? ` · ${o.shopName}` : ""}
            </span>
            <span className="text-muted">{dateAr(o.createdAt)}</span>
            <Chip tone={ST[o.status][1]}>{ST[o.status][0]}</Chip>
            {o.preparedByName && <span className="text-muted">جهّزه: {o.preparedByName}</span>}
          </div>
          {o.notes && <Alert tone="warn">ملاحظة التاجر: {o.notes}</Alert>}
          {o.status === "cancelled" && <Alert>اتلغى{o.cancelReason ? `: ${o.cancelReason}` : ""}</Alert>}
          {o.correctedAt && (
            <Alert tone="warn">
              اتعدّل يوم {dateAr(o.correctedAt)}. السبب: {o.correctionReason}
            </Alert>
          )}
          <div className="overflow-x-auto">
            <table className="t">
              <thead>
                <tr>
                  <th>الصنف</th>
                  <th>المطلوب</th>
                  {o.status === "prepared" && <th>اتجهز</th>}
                  <th>السعر</th>
                  <th>الخصم</th>
                  <th>بعد الخصم</th>
                  <th>الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                {o.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="font-bold">{l.productName}</td>
                    <td>
                      {num(l.qtyOrdered)} {UNIT[l.unit]}
                    </td>
                    {o.status === "prepared" && (
                      <td className={(l.qtyPrepared ?? 0) < l.qtyOrdered ? "font-bold text-warn" : "text-ok"}>{num(l.qtyPrepared ?? 0)}</td>
                    )}
                    <td>{egp(l.price)}</td>
                    <td className={l.discountPct > 0 ? "font-bold text-red-600" : ""}>{l.discountPct}%</td>
                    <td>{egp(l.net)}</td>
                    <td className="font-bold">{egp(l.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-6 rounded-xl bg-soft p-4 text-sm">
            {o.status === "prepared" ? (
              <>
                {o.extraDiscount > 0 && (
                  <span className="text-red-600">
                    خصم إضافي: <b>− {egp(o.extraDiscount)}</b>
                  </span>
                )}
                <span>
                  القيمة النهائية: <b>{egp(o.finalTotal)}</b>
                </span>
                <span>
                  اتدفع منها: <b className="text-ok">{egp(o.paid)}</b>
                </span>
                <span>
                  الباقي: <b className="text-bad">{egp(o.remaining)}</b>
                </span>
              </>
            ) : (
              <span>
                الاجمالى  : <b>{egp(o.estimatedTotal)}</b>
              </span>
            )}
          </div>
          {o.invoiceImageUrl && (
            <a href={o.invoiceImageUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-brand underline">
              صورة الفاتورة اللي أمين المخزن رفعها
            </a>
          )}
          {o.status === "prepared" && (
            <div>
              <Button kind="soft" onClick={() => setCorrect(true)}>
                تعديل الأوردر (مرتجع أو خصم)
              </Button>
            </div>
          )}
          {(o.status === "new" || o.status === "preparing") && (
            <div>
              <Button kind="danger" onClick={() => setCancel(true)}>
                إلغاء الأوردر
              </Button>
            </div>
          )}
        </div>
      )}
      <Confirm
        open={cancel}
        title="إلغاء الأوردر"
        body={
          <div className="flex flex-col gap-3">
            <p>التاجر وأمين المخزن هيوصلهم إشعار إن الأوردر اتلغى.</p>
            <Field label="السبب (اختياري، التاجر هيشوفه)">
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        }
        confirmText="الغي الأوردر"
        busy={busy}
        error={err}
        onConfirm={doCancel}
        onCancel={() => setCancel(false)}
      />
    </Modal>
  );
}

// Fix a prepared order: returned or miscounted items, and/or a manual discount.
// The server works out the new total; it is shown in the order right after saving.
function CorrectForm({ o, onCancel, onSaved }: { o: Detail; onCancel: () => void; onSaved: () => void }) {
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(o.lines.map((l) => [l.id, String(l.qtyPrepared ?? 0)])));
  const [extra, setExtra] = useState(o.extraDiscount ? String(o.extraDiscount) : "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      const r = await api<{ finalTotal: number }>("POST", `/api/admin/orders/${o.id}/correct`, {
        lines: o.lines.map((l) => ({ lineId: l.id, qtyPrepared: Number(qty[l.id]) })),
        extraDiscount: Number(extra || 0),
        reason,
      });
      toast.ok(`أوردر #${num(o.number)} اتعدّل. القيمة بقت ${egp(r.finalTotal)}.`);
      onSaved();
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <p className="text-sm leading-7 text-muted">لو التاجر رجّع حاجة أو الكمية اتكتبت غلط، صحّح الكمية هنا. حساب التاجر هيتعدّل لوحده وهيوصله إشعار بالسبب.</p>
      <div className="flex flex-col divide-y divide-soft-2 rounded-xl border border-line">
        {o.lines.map((l) => (
          <div key={l.id} className="flex items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <div className="font-bold">{l.productName}</div>
              <div className="text-xs text-muted">
                المطلوب {num(l.qtyOrdered)} {UNIT[l.unit]} · {egp(l.net)} للوحدة
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Input
                type="number"
                min={0}
                max={l.qtyOrdered}
                step={1}
                required
                className="!w-24"
                aria-label={`الكمية الصح من ${l.productName}`}
                value={qty[l.id]}
                onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })}
              />
              <span className="w-12 text-sm text-muted">{UNIT[l.unit]}</span>
            </div>
          </div>
        ))}
      </div>
      <Field label="خصم إضافي على الأوردر بالجنيه (اختياري)" error={fields.extraDiscount}>
        <Input type="number" min={0} step="0.01" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="0" />
      </Field>
      <Field label="سبب التعديل (التاجر هيشوفه)" error={fields.reason}>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} placeholder="مثلًا: رجّع 2 باكو" />
      </Field>
      {err && <Alert>{err}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "بيتحفظ…" : "حفظ التعديل"}
        </Button>
        <Button type="button" kind="ghost" onClick={onCancel} disabled={busy}>
          رجوع
        </Button>
      </div>
    </form>
  );
}
