"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { AdminMessage, Box, MBtn, Note, qtyAr, type UnitKey } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { PdfButtons } from "@/components/pdf-buttons";
import { Confirm } from "@/components/ui";
import { api, ApiClientError, dateAr, egp, num } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";
import { ReorderButton } from "../../reorder";
import { useMerchant } from "../../shell";
import { ProductArt } from "../../catalog-ui";
import { OrderTrack, StatusPill } from "../../status";
import { PageHead } from "../../top-bar";

type Line = { id: string; productId: string; productName: string; size: string | null; imageUrl: string | null; unit: UnitKey; qtyOrdered: number; qtyPrepared: number | null; price: number; net: number; total: number };
type Order = {
  id: string;
  number: number;
  status: "new" | "preparing" | "prepared" | "cancelled";
  displayStatus: string;
  notes: string | null;
  createdAt: string;
  cancelReason: string | null;
  invoiceImageUrl: string | null;
  canEdit: boolean;
  estimatedTotal: number;
  finalTotal: number | null;
  extraDiscount: number;
  itemsTotal: number;
  itemsDiscount: number;
  correctionReason: string | null;
  correctedAt: string | null;
  paid: number;
  remaining: number | null;
  lines: Line[];
};

export default function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ placed?: string }> }) {
  const { id } = use(params);
  const { placed } = use(searchParams);
  const router = useRouter();
  const { setCart, reloadHome } = useMerchant();
  const { data: o, error, loading, reload } = useData<Order>(`/api/merchant/orders/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);

  if (error && !o) return <><PageHead title="الأوردر" back="/merchant/orders" /><LoadError message={error} onRetry={reload} busy={loading} /></>;
  if (!o) return <><PageHead title="الأوردر" back="/merchant/orders" /><DetailSkeleton /></>;

  const prepared = o.status === "prepared";

  function edit() {
    if (!o) return;
    setCart({ lines: o.lines.map((l) => ({ productId: l.productId, unit: l.unit, qty: l.qtyOrdered })), editingOrderId: o.id, editingNumber: o.number, notes: o.notes ?? "" });
    router.push("/merchant/cart");
  }
  async function cancel() {
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/merchant/orders/${id}/cancel`);
      toast.ok(`أوردر #${num(o?.number)} اتلغى.`);
      setCancelOpen(false);
      reload();
      reloadHome();
    } catch (e) {
      setErr((e as ApiClientError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title={`أوردر #${num(o.number)}`} sub={dateAr(o.createdAt)} back="/merchant/orders">
        <StatusPill s={o.displayStatus} />
      </PageHead>
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-3">
        {placed && (
          <Note tone="ok">
            <strong>{placed === "edited" ? "التعديل اتحفظ." : "الأوردر اتبعت للمخزن."}</strong> هيوصلك إشعار أول ما يتجهز بالمطلوب منك.
          </Note>
        )}
        <OrderTrack status={o.status} />
        {o.canEdit && (
          <div className="flex flex-col gap-2.5 rounded-2xl bg-soft-2 p-3.5">
            <span className="text-sm leading-relaxed text-brand">المخزن لسه ما بدأش يجهز الأوردر، فتقدر تعدّله أو تلغيه.</span>
            <div className="flex gap-2.5">
              <MBtn className="h-[46px] text-[15px]" onClick={edit}>
                تعديل الأوردر
              </MBtn>
              <MBtn kind="danger" className="h-[46px] text-[15px]" onClick={() => setCancelOpen(true)}>
                إلغاء الأوردر
              </MBtn>
            </div>
          </div>
        )}
        {o.status === "preparing" && <Note tone="teal">المخزن بيجهز الأوردر دلوقتي، فمبقاش ينفع يتعدّل أو يتلغي.</Note>}
        {o.correctedAt && <AdminMessage title="الإدارة عدّلت الأوردر ده، والحساب اتعدّل معاه." date={dateAr(o.correctedAt)} reason={o.correctionReason} />}
        {o.status === "cancelled" &&
          (o.cancelReason === "التاجر لغاه" ? (
            <Note tone="bad">انت لغيت الأوردر ده.</Note>
          ) : (
            <AdminMessage title="الإدارة لغت الأوردر ده." reason={o.cancelReason === "الإدارة لغته" ? null : o.cancelReason} />
          ))}
        {o.notes && <Note tone="brand">ملاحظتك: {o.notes}</Note>}

        {o.lines.map((l) => {
          let state = "مستني التجهيز",
            color = "text-muted";
          if (prepared) {
            const q = l.qtyPrepared ?? 0;
            if (q === 0) [state, color] = ["ما اتجهزش · اتلغى من الأوردر", "text-bad"];
            else if (q < l.qtyOrdered) [state, color] = [`اتجهز ${qtyAr(q, l.unit)} بس`, "text-warn"];
            else [state, color] = ["اتجهز بالكامل", "text-ok"];
          } else if (o.status === "cancelled") state = "ملغي";
          return (
            <Box key={l.id} className="flex items-center gap-3 p-3">
              <ProductArt name={l.productName} imageUrl={l.imageUrl} className="size-18 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <strong className="text-[15px]">{l.productName}</strong>
                <span className="text-[13px] text-muted">
                  طلبت {qtyAr(l.qtyOrdered, l.unit)} · {egp(l.net)} للوحدة{l.net < l.price && <s className="ms-1 whitespace-nowrap text-red-600">{egp(l.price)}</s>}
                </span>
                <span className={`text-[13px] font-bold ${color}`}>{state}</span>
              </div>
              <strong className="text-[15px] whitespace-nowrap text-brand-2">{egp(l.total)}</strong>
            </Box>
          );
        })}
        </div>

        <div className="flex flex-col gap-3 lg:sticky lg:top-24">
        <Bill o={o} />
        {prepared && (
          <>
            {o.invoiceImageUrl && (
              <Box className="flex flex-col gap-2 p-3.5">
                <span className="text-sm font-bold">صورة فاتورة التجهيز</span>
                {showInvoice ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={o.invoiceImageUrl} alt="فاتورة التجهيز" className="w-full rounded-xl border border-soft-2" />
                ) : (
                  <button onClick={() => setShowInvoice(true)} className="h-11 rounded-xl bg-soft text-sm font-bold text-brand">
                    اعرض الصورة اللي أمين المخزن رفعها
                  </button>
                )}
              </Box>
            )}
            {!!o.remaining && o.remaining > 0 && (
              <Link href="/merchant/pay" className="grid h-[52px] place-items-center rounded-2xl bg-brand-2 text-base font-bold text-white">
                ادفع وارفع الوصل
              </Link>
            )}
            <PdfButtons path={`/api/merchant/orders/${o.id}/pdf`} name={`invoice-${o.number}`} label="فاتورة PDF" />
          </>
        )}
        {!o.canEdit && <ReorderButton id={o.id} number={o.number} className="h-[52px] rounded-2xl border-2 border-brand-2 bg-white text-base text-brand-2" />}
        </div>
      </div>
      <Confirm
        open={cancelOpen}
        title={`إلغاء أوردر #${num(o.number)}`}
        body="متأكد إنك عايز تلغي الأوردر؟ المخزن مش هيجهزه."
        confirmText="أيوه، الغيه"
        busy={busy}
        error={err}
        onConfirm={cancel}
        onCancel={() => setCancelOpen(false)}
      />
    </>
  );
}

const Row = ({ label, value, cls = "" }: { label: string; value: string; cls?: string }) => (
  <div className={`flex items-baseline justify-between gap-3 ${cls}`}>
    <dt className={cls ? "" : "text-muted"}>{label}</dt>
    <dd className="font-bold whitespace-nowrap">{value}</dd>
  </div>
);

// The whole bill of the order. Every number comes ready from the server.
function Bill({ o }: { o: Order }) {
  const prepared = o.status === "prepared";
  const cancelled = o.status === "cancelled";
  return (
    <Box className="flex flex-col gap-3 p-4">
      <h2 className="text-lg font-extrabold">تفاصيل الدفع</h2>
      <dl className="flex flex-col gap-2.5 text-[15px]">
        <Row label="عدد الأصناف" value={num(o.lines.length)} />
        <Row label={prepared ? "سعر اللي اتجهز قبل الخصم" : "السعر قبل الخصم"} value={egp(o.itemsTotal)} />
        {o.itemsDiscount > 0 && <Row label="خصمك" value={`− ${egp(o.itemsDiscount)}`} cls="text-red-600" />}
        {o.extraDiscount > 0 && <Row label="خصم إضافي من الإدارة" value={`− ${egp(o.extraDiscount)}`} cls="text-red-600" />}
        <Row label={prepared ? "الإجمالي بعد الخصم" : cancelled ? "إجمالي الأوردر الملغي" : "الإجمالي التقريبي"} value={egp(prepared ? o.finalTotal : o.estimatedTotal)} cls="border-t border-dashed border-line pt-2.5 text-[17px] font-extrabold" />
        {prepared && (
          <>
            <Row label="اتدفع واتأكد" value={egp(o.paid)} cls="text-ok" />
            <Row label="الباقي عليك" value={egp(o.remaining)} cls="border-t border-dashed border-line pt-2.5 text-lg font-extrabold text-brand-2" />
          </>
        )}
      </dl>
      {!prepared && (
        <p className="rounded-xl bg-soft p-3 text-sm leading-relaxed text-muted">
          {cancelled ? "الأوردر اتلغى، فمفيش أي مبلغ مطلوب منك." : "مفيش دفع دلوقتي. المبلغ النهائي بيتحدد بعد ما المخزن يجهز الأوردر، وهيوصلك إشعار بيه."}
        </p>
      )}
    </Box>
  );
}
