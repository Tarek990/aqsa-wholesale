"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, useState } from "react";
import { ArchAvatar } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, NumberInput, PageHead, SearchInput, Tabs } from "@/components/ui";
import { api, ApiClientError, dateAr, egp, lastActionAr, num } from "@/lib/api-client";
import { LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { PdfButtons } from "@/components/pdf-buttons";
import { useData } from "@/lib/use-data";

type Row = {
  id: string;
  number: number;
  status: "new" | "preparing" | "prepared" | "cancelled";
  createdAt: string;
  updatedAt: string;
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

type Filter = "" | Row["status"];
const FILTERS: [Filter, string][] = [
  ["", "الكل"],
  ["new", "جديد"],
  ["preparing", "بيتجهز"],
  ["prepared", "اتجهز"],
  ["cancelled", "ملغي"],
];

export default function OrdersPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Orders />
    </Suspense>
  );
}

// ?status= and ?open= come from the links on the home page.
function Orders() {
  const params = useSearchParams();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Filter>(() => FILTERS.find(([k]) => k === params.get("status"))?.[0] ?? "");
  const qs = new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(status ? { status } : {}) }).toString();
  const { data, error, loading, switching, reload } = useData<Row[]>(`/api/admin/orders${qs ? `?${qs}` : ""}`);
  const [open, setOpen] = useState<string | null>(() => params.get("open"));

  return (
    <>
      <PageHead title="الأوردرات" sub="كل أوردرات التجار وحالتها. تقدر تلغي أوردر لسه ما اتجهزش، أو تعدّل أوردر اتجهز." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs label="حالة الأوردر" value={status} onChange={setStatus} options={FILTERS} />
        <SearchInput placeholder="رقم الأوردر أو اسم التاجر" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && !switching && <LoadError message={error} onRetry={reload} busy={loading} />}
      <Card className="overflow-x-auto">
        {error && !data ? null : !data ? (
          <Loading />
        ) : !data.length ? (
          <Empty>{q || status ? "مفيش أوردرات بالاختيار ده." : "لسه مفيش أوردرات. أول ما تاجر يطلب هتلاقي الأوردر هنا."}</Empty>
        ) : (
          <table className="t t-cards">
            <thead>
              <tr>
                <th>الأوردر</th>
                <th>التاريخ</th>
                <th>أصناف</th>
                <th>القيمة</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id} onClick={() => setOpen(o.id)} className="cursor-pointer">
                  <td className="cell-main">
                    <div className="flex items-center gap-3">
                      <ArchAvatar name={o.merchantName} />
                      <div>
                        <div className="text-[15px] font-bold">{o.merchantName}</div>
                        <div className="text-[13px] text-muted">
                          #{num(o.number)}
                          {o.shopName ? `، ${o.shopName}` : ""}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="التاريخ">
                    <div>
                      {dateAr(o.createdAt)}
                      {lastActionAr(o) && <div className="text-xs text-muted">{lastActionAr(o)}</div>}
                    </div>
                  </td>
                  <td data-label="أصناف">{num(o.lineCount)}</td>
                  <td data-label="القيمة">
                    <div>
                      <span className="num text-[15px] font-extrabold">{o.status === "prepared" ? egp(o.finalTotal) : egp(o.estimatedTotal)}</span>
                      {o.status !== "prepared" && o.status !== "cancelled" && <div className="text-xs text-muted">تقريبي</div>}
                    </div>
                  </td>
                  <td data-label="الحالة">
                    <Chip tone={ST[o.status][1]}>{ST[o.status][0]}</Chip>
                  </td>
                  <td className="cell-actions lg:text-end">
                    <Button size="sm" kind="ghost" className="max-lg:w-full" onClick={() => setOpen(o.id)}>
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
          <div className="flex items-center gap-3">
            <ArchAvatar name={o.merchantName} />
            <div className="min-w-0 flex-1">
              <div className="font-bold">{o.shopName ? `${o.merchantName}، ${o.shopName}` : o.merchantName}</div>
              <div className="text-sm text-muted">
                {dateAr(o.createdAt)}
                {o.preparedByName && `، جهّزه ${o.preparedByName}`}
              </div>
            </div>
          </div>
          {o.status !== "cancelled" && <Steps status={o.status} />}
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
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-2xl bg-soft p-4 text-sm [&_b]:block [&_b]:text-xl">
            {o.status === "prepared" ? (
              <>
                {o.extraDiscount > 0 && (
                  <span className="text-red-600">
                    خصم إضافي <b>− {egp(o.extraDiscount)}</b>
                  </span>
                )}
                <span>
                  القيمة النهائية <b>{egp(o.finalTotal)}</b>
                </span>
                <span>
                  اتدفع منها <b className="text-ok">{egp(o.paid)}</b>
                </span>
                <span>
                  الباقي <b className="text-bad">{egp(o.remaining)}</b>
                </span>
              </>
            ) : (
              <span>
                الإجمالي التقريبي <b>{egp(o.estimatedTotal)}</b>
              </span>
            )}
          </div>
          {o.invoiceImageUrl && (
            <a href={o.invoiceImageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-bold text-brand-2 underline">
              <Icon name="eye" size={18} />
              صورة الفاتورة اللي أمين المخزن رفعها
            </a>
          )}
          {o.status === "prepared" && (
            <div className="flex flex-wrap items-center gap-2">
              <PdfButtons path={`/api/admin/orders/${o.id}/pdf`} name={`invoice-${o.number}`} label="فاتورة PDF" />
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

// Where the order is now.
function Steps({ status }: { status: "new" | "preparing" | "prepared" }) {
  const all = ["new", "preparing", "prepared"] as const;
  const at = all.indexOf(status);
  return (
    <ol className="flex items-center gap-2 text-sm font-bold" aria-label="مرحلة الأوردر">
      {all.map((s, i) => (
        <Fragment key={s}>
          {i > 0 && <li aria-hidden="true" className={`h-1 flex-1 rounded-full ${i <= at ? "bg-teal" : "bg-soft-2"}`} />}
          <li aria-current={i === at ? "step" : undefined} className={`flex items-center gap-2 ${i <= at ? "text-teal" : "text-muted"}`}>
            <span className={`grid size-7 place-items-center rounded-full ${i <= at ? "bg-teal text-white" : "border-2 border-line bg-white"}`}>{i <= at && <Icon name="check" size={16} />}</span>
            {ST[s][0]}
          </li>
        </Fragment>
      ))}
    </ol>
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
              <NumberInput
                required
                className="!w-24"
                aria-label={`الكمية الصح من ${l.productName}`}
                value={qty[l.id]}
                onValue={(v) => setQty({ ...qty, [l.id]: v })}
              />
              <span className="w-12 text-sm text-muted">{UNIT[l.unit]}</span>
            </div>
          </div>
        ))}
      </div>
      <Field label="خصم إضافي على الأوردر بالجنيه (اختياري)" error={fields.extraDiscount}>
        <NumberInput decimals={2} value={extra} onValue={setExtra} placeholder="0" />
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
