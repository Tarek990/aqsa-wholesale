"use client";

import { useState } from "react";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, PageHead, Select } from "@/components/ui";
import { api, ApiClientError, dateAr, egp, num } from "@/lib/api-client";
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
  const { data, error, reload } = useData<Row[]>(`/api/admin/orders${qs ? `?${qs}` : ""}`);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <>
      <PageHead title="الأوردرات" sub="كل أوردرات التجار وحالتها. تقدر تلغي أوردر لسه ما اتجهزش." />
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
      {error && <Alert>{error}</Alert>}
      <Card className="overflow-x-auto">
        {!data ? (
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
  const { data: o, error, reload } = useData<Detail>(`/api/admin/orders/${id}`);
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function doCancel() {
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/admin/orders/${id}/cancel`, { reason: reason || null });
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
      {error && <Alert>{error}</Alert>}
      {!o ? (
        <Loading />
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
                    <td>{l.discountPct}%</td>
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
                القيمة التقريبية: <b>{egp(o.estimatedTotal)}</b>
              </span>
            )}
          </div>
          {o.invoiceImageUrl && (
            <a href={o.invoiceImageUrl} target="_blank" rel="noreferrer" className="text-sm font-bold text-brand underline">
              صورة الفاتورة اللي أمين المخزن رفعها
            </a>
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
