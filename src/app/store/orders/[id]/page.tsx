"use client";

import Link from "next/link";
import { use, useState } from "react";
import { Box, Center, MBtn, MobileHeader, Note, PhotoPicker, Stepper, UNIT_AR, qtyAr, type UnitKey } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { Confirm } from "@/components/ui";
import { api, ApiClientError, dateAr, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";
import { useStore } from "../../shell";

type Line = { id: string; productName: string; size: string | null; unit: UnitKey; qtyOrdered: number; qtyPrepared: number | null; piecesPerPack: number; packsPerCarton: number };
type Order = {
  id: string;
  number: number;
  status: "new" | "preparing" | "prepared" | "cancelled";
  notes: string | null;
  createdAt: string;
  preparedAt: string | null;
  invoiceImageUrl: string | null;
  cancelReason: string | null;
  merchantName: string;
  shopName: string | null;
  preparedBy: string | null;
  preparedByName: string | null;
  lines: Line[];
};
const STATUS: Record<string, [string, string]> = {
  new: ["محتاج يتجهز", "bg-warn-bg text-warn"],
  preparing: ["بيتجهز", "bg-teal-bg text-teal-2"],
  prepared: ["اتجهز", "bg-ok-bg text-ok"],
  cancelled: ["اتلغى", "bg-soft text-muted"],
};

export default function StoreOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useStore();
  const { data: o, error, loading, reload } = useData<Order>(`/api/store/orders/${id}`);
  const [prep, setPrep] = useState<Record<string, number>>({});
  const [img, setImg] = useState<{ id: string; preview: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);

  if (error && !o) return <><MobileHeader title="الأوردر" back="/store" t="teal" /><div className="p-4"><LoadError message={error} onRetry={reload} busy={loading} /></div></>;
  if (!o) return <><MobileHeader title="الأوردر" back="/store" t="teal" /><div className="p-4"><DetailSkeleton /></div></>;

  const [label, cls] = STATUS[o.status];
  const q = (l: Line) => prep[l.id] ?? l.qtyOrdered;

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/store/orders/${id}/start`);
      toast.ok("بدأت التجهيز.");
      reload();
    } catch (e) {
      setErr((e as ApiClientError).message);
      reload();
    } finally {
      setBusy(false);
    }
  }
  async function finish() {
    if (!o) return;
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/store/orders/${id}/finish`, { lines: o.lines.map((l) => ({ lineId: l.id, qtyPrepared: q(l) })), invoiceImageId: img?.id });
      toast.ok("التجهيز اتأكد والتاجر وصله إشعار.");
      setConfirm(false);
      setDone(true);
      reload();
    } catch (e) {
      setErr((e as ApiClientError).message);
    } finally {
      setBusy(false);
    }
  }

  const full = o.lines.filter((l) => q(l) === l.qtyOrdered).length;
  const none = o.lines.filter((l) => q(l) === 0).length;
  const partial = o.lines.length - full - none;
  const summary = [
    full && `${num(full)} صنف اتجهز بالكامل`,
    partial && `${num(partial)} صنف اتجهز جزء منه`,
    none && `${num(none)} صنف ما اتجهزش وهيتلغي من الأوردر`,
  ].filter(Boolean);

  return (
    <>
      <MobileHeader title={`أوردر #${num(o.number)}`} sub={dateAr(o.createdAt)} back="/store" t="teal" />

      {/* Printable invoice: no prices, space to mark ✓ / ✗ / quantity */}
      <div className="hidden print:block print:p-6">
        <h1 className="text-2xl font-extrabold">أوردر #{num(o.number)}</h1>
        <p className="mb-4">
          {o.merchantName}
          {o.shopName ? ` · ${o.shopName}` : ""} · {dateAr(o.createdAt)}
        </p>
        <table className="w-full border-collapse text-base">
          <thead>
            <tr>
              <th className="border p-2 text-right">الصنف</th>
              <th className="border p-2 text-right">المطلوب</th>
              <th className="border p-2 text-right">اتجهز</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => (
              <tr key={l.id}>
                <td className="border p-2">
                  {l.productName}
                  {l.size ? ` (${l.size})` : ""}
                </td>
                <td className="border p-2">{qtyAr(l.qtyOrdered, l.unit)}</td>
                <td className="w-32 border p-2" />
              </tr>
            ))}
          </tbody>
        </table>
        {o.notes && <p className="mt-4">ملاحظة التاجر: {o.notes}</p>}
      </div>

      <div className="no-print flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold">
            {o.merchantName}
            {o.shopName ? ` · ${o.shopName}` : ""}
          </span>
          <span className={`rounded-xl px-3 py-1 text-[13px] font-bold ${cls}`}>{label}</span>
        </div>
        {o.notes && <Note tone="teal">ملاحظة التاجر: {o.notes}</Note>}
        {err && <Note tone="bad">{err}</Note>}

        {o.status === "cancelled" && <Note tone="bad">الأوردر ده اتلغى{o.cancelReason ? ` (${o.cancelReason})` : ""}. متجهزوش.</Note>}

        {o.status === "new" && (
          <>
            <Note>أول ما تدوس «بدء التجهيز» التاجر مش هيقدر يعدّل الأوردر أو يلغيه.</Note>
            <LinesTable o={o} />
            <MBtn t="teal" onClick={start} disabled={busy}>
              {busy ? "لحظة…" : "بدء التجهيز"}
            </MBtn>
          </>
        )}

        {o.status === "preparing" && !done && (
          <>
            {o.preparedBy && o.preparedBy !== me?.id && <Note tone="warn">{o.preparedByName} هو اللي بدأ يجهز الأوردر ده.</Note>}
            <MBtn t="teal" kind="outline" className="h-12 text-[15px]" onClick={() => window.print()}>
              🖨 اطبع الفاتورة
            </MBtn>
            <p className="text-[13px] leading-relaxed text-muted">علّم على الفاتورة المطبوعة: ✓ للصنف اللي خلص، ✗ للي مش موجود، أو اكتب الكمية لو جهزت جزء. وبعدين صوّرها هنا.</p>
            {img ? (
              <Box className="flex flex-col gap-2 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.preview} alt="صورة الفاتورة" className="max-h-64 w-full rounded-xl object-contain" />
                <button onClick={() => setImg(null)} className="text-sm font-bold text-teal-2 underline">
                  صوّرها تاني
                </button>
              </Box>
            ) : (
              <PhotoPicker t="teal" capture label="صوّر الفاتورة بعد التجهيز" onUploaded={setImg} />
            )}
            <Note tone="teal">اكتب اللي اتجهز من كل صنف. (ملء الكميات من الصورة بالـ AI هيشتغل لما نوصّل مفتاح الـ AI.)</Note>
            {o.lines.map((l) => {
              const v = q(l);
              const [note, color] = v === 0 ? ["ما اتجهزش · هيتلغي من الأوردر", "text-bad"] : v < l.qtyOrdered ? ["اتجهز جزء", "text-warn"] : ["اتجهز بالكامل", "text-ok"];
              return (
                <div key={l.id} className="flex flex-col gap-2 rounded-2xl border-2 border-[#e5ebea] bg-white px-3.5 py-3">
                  <div className="flex justify-between gap-2">
                    <strong className="text-[15px]">
                      {l.productName}
                      {l.size ? <span className="text-xs font-normal text-muted"> · {l.size}</span> : null}
                    </strong>
                    <span className="shrink-0 text-[13px] text-muted">مطلوب {qtyAr(l.qtyOrdered, l.unit)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted">اتجهز</span>
                    <Stepper t="teal" value={v} min={0} max={l.qtyOrdered} suffix={UNIT_AR[l.unit]} onChange={(n) => setPrep((p) => ({ ...p, [l.id]: n }))} />
                  </div>
                  <span className={`text-xs font-bold ${color}`}>{note}</span>
                </div>
              );
            })}
            <MBtn t="teal" onClick={() => setConfirm(true)} disabled={busy}>
              تأكيد التجهيز
            </MBtn>
          </>
        )}

        {done && o.status === "preparing" && <Center>لحظة…</Center>}
        {o.status === "prepared" && (
          <>
            {done && (
              <div className="flex flex-col items-center gap-2 py-4 text-center">
                <div className="grid size-20 place-items-center rounded-full bg-ok-bg text-4xl text-teal">✓</div>
                <h2 className="text-xl font-extrabold">التجهيز اتأكد</h2>
                <p className="text-[15px] leading-relaxed text-muted">التاجر وصله إشعار باللي اتجهز واللي ما اتجهزش والمطلوب منه.</p>
              </div>
            )}
            <LinesTable o={o} prepared />
            {o.invoiceImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.invoiceImageUrl} alt="صورة الفاتورة" className="w-full rounded-2xl border border-[#e5ebea]" />
            )}
            <Link href="/store" className="grid h-[52px] place-items-center rounded-2xl bg-teal text-base font-bold text-white">
              رجوع للأوردرات
            </Link>
          </>
        )}
      </div>

      <Confirm
        open={confirm}
        title="تأكيد التجهيز"
        danger={false}
        body={
          <>
            <ul className="list-inside list-disc">
              {summary.map((x) => (
                <li key={x as string}>{x}</li>
              ))}
            </ul>
            {!img && <p className="mt-2 font-bold text-warn">مش رافع صورة الفاتورة. متأكد تكمّل من غيرها؟</p>}
            <p className="mt-2 text-muted">بعد التأكيد مينفعش تعدّل الكميات.</p>
          </>
        }
        confirmText="أيوه، أكّد"
        busy={busy}
        error={err}
        onConfirm={finish}
        onCancel={() => setConfirm(false)}
      />
    </>
  );
}

function LinesTable({ o, prepared }: { o: Order; prepared?: boolean }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e5ebea] bg-white">
      <div className="flex justify-between bg-[#f1f5f4] px-3.5 py-2.5 text-[13px] font-bold text-muted">
        <span>الصنف</span>
        <span>{prepared ? "اتجهز من المطلوب" : "الكمية المطلوبة"}</span>
      </div>
      {o.lines.map((l) => {
        const p = l.qtyPrepared ?? 0;
        const color = !prepared ? "text-ink" : p === 0 ? "text-bad" : p < l.qtyOrdered ? "text-warn" : "text-ok";
        return (
          <div key={l.id} className="flex items-center justify-between border-t border-[#eef2f1] px-3.5 py-3">
            <div className="flex flex-col">
              <strong className="text-[15px]">{l.productName}</strong>
              {l.size && <span className="text-xs text-muted">مقاس {l.size}</span>}
            </div>
            <strong className={`text-base whitespace-nowrap ${color}`}>
              {prepared ? `${num(p)} من ${qtyAr(l.qtyOrdered, l.unit)}` : qtyAr(l.qtyOrdered, l.unit)}
            </strong>
          </div>
        );
      })}
    </div>
  );
}
