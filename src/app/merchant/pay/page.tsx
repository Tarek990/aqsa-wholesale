"use client";

import Link from "next/link";
import { useState } from "react";
import { Box, MBtn, MobileHeader, Note, PhotoPicker } from "@/components/mobile";
import { DetailSkeleton, LoadError } from "@/components/states";
import { Field, Input, Select } from "@/components/ui";
import { api, ApiClientError, egp } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useMerchant } from "../shell";

type Method = "instapay" | "wallet" | "cash" | "other";

export default function PayPage() {
  const { home, homeError, reloadHome } = useMerchant();
  const [img, setImg] = useState<{ id: string; preview: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("instapay");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<number | null>(null);

  const toNum = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٬\s]/g, "").replace("٫", "."));

  async function submit() {
    if (!img) return;
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      const n = toNum(amount);
      await api("POST", "/api/merchant/payments", { amount: n, method, reference: reference || null, receiptImageId: img.id });
      toast.ok("الوصل اتبعت للأدمن.");
      setDone(n);
      reloadHome();
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
    } finally {
      setBusy(false);
    }
  }

  if (!home)
    return (
      <>
        <MobileHeader title="الدفع" back="/merchant/wallet" />
        <div className="p-4">{homeError ? <LoadError message={homeError} onRetry={reloadHome} /> : <DetailSkeleton />}</div>
      </>
    );

  // Nothing to pay: say so instead of asking for a receipt.
  if (home.balance <= 0 && done == null)
    return (
      <>
        <MobileHeader title="الدفع" back="/merchant/wallet" />
        <div className="p-4">
          <Box className="flex flex-col items-center gap-3 p-6 text-center">
            <strong className="text-lg">مفيش عليك حاجة دلوقتي</strong>
            {home.balance < 0 && <p className="text-sm text-muted">ليك رصيد عند الشركة {egp(-home.balance)}، وهيتخصم من أوردراتك الجاية.</p>}
            {home.openOrders > 0 && <p className="text-sm text-muted">عندك أوردرات بـ {egp(home.openOrders)} لسه ما اتجهزتش. هتدفع لما تتجهز.</p>}
            <Link href="/merchant" className="grid h-[50px] w-full place-items-center rounded-2xl bg-brand-2 font-bold text-white">
              شوف المنتجات
            </Link>
          </Box>
        </div>
      </>
    );

  // What is left after the receipts the admin hasn't checked yet.
  const left = Math.max(0, home.balance - home.pending);
  const over = toNum(amount) - left;

  return (
    <>
      <MobileHeader title="الدفع" back="/merchant/wallet" />
      <div className="flex flex-col gap-3.5 p-4">
        <div className="flex flex-col gap-1 rounded-3xl bg-brand p-4 text-white">
          <span className="text-sm opacity-85">إجمالي الباقي عليك</span>
          <strong className="text-[28px] font-extrabold">{egp(home?.balance ?? null)}</strong>
          <span className="text-[13px] opacity-85">تقدر تدفع المبلغ كله أو جزء منه</span>
        </div>
        {home.pending > 0 && done == null && (
          <Note>
            عندك وصولات بـ {egp(home.pending)} مستنية موافقة الأدمن. {left > 0 ? `الباقي بعدها ${egp(left)}.` : "لو اتأكدت مش هيبقى عليك حاجة، فمتدفعش تاني."}
          </Note>
        )}
        <Box className="flex flex-col gap-1.5 p-3.5 text-sm">
          <strong className="text-[15px]">حوّل على</strong>
          <span className="text-muted">
            إنستاباي: <span dir="ltr" className="font-bold text-ink">{home?.payTo.instapay || "لسه الشركة ما حطّتش الرقم"}</span>
          </span>
          <span className="text-muted">
            محفظة كاش: <span dir="ltr" className="font-bold text-ink">{home?.payTo.wallet || "لسه الشركة ما حطّتش الرقم"}</span>
          </span>
        </Box>

        {done != null ? (
          <Box className="flex flex-col gap-3 p-4">
            <strong className="text-base">الوصل اتبعت للأدمن</strong>
            <Note>دفعة {egp(done)} مستنية موافقة الأدمن. أول ما يوافق هتتخصم من حسابك ويوصلك إشعار.</Note>
            <Link href="/merchant/wallet" className="grid h-[50px] place-items-center rounded-2xl bg-brand-2 font-bold text-white">
              شوف كشف الحساب
            </Link>
          </Box>
        ) : !img ? (
          <PhotoPicker label="صوّر الوصل أو اختار صورته" hint="صورة واضحة فيها المبلغ ورقم العملية" onUploaded={setImg} />
        ) : (
          <Box className="flex flex-col gap-3 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.preview} alt="صورة الوصل" className="max-h-72 w-full rounded-xl object-contain" />
            <button onClick={() => setImg(null)} className="text-sm font-bold text-brand underline">
              غيّر الصورة
            </button>
            <Note tone="brand">اكتب المبلغ اللي حوّلته بالظبط. (قراية الوصل بالـ AI هتشتغل لما نوصّل مفتاح الـ AI.)</Note>
            <Field label="المبلغ اللي دفعته (ج.م)" error={fields.amount}>
              <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="مثلًا 1000" className="h-12 text-base" />
            </Field>
            {over > 0.004 && <Note>المبلغ ده أكتر من الباقي عليك بـ {egp(over)}. لو حوّلته فعلًا كمّل، والفرق هيبقى رصيد ليك عند الشركة.</Note>}
            <Field label="طريقة الدفع" error={fields.method}>
              <Select value={method} onChange={(e) => setMethod(e.target.value as Method)} className="h-12 text-base">
                <option value="instapay">إنستاباي</option>
                <option value="wallet">محفظة كاش</option>
                <option value="cash">كاش</option>
                <option value="other">حاجة تانية</option>
              </Select>
            </Field>
            <Field label="رقم العملية (اختياري)" error={fields.reference}>
              <Input dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} className="h-12 text-left text-base" />
            </Field>
            {err && <Note tone="bad">{err}</Note>}
            <MBtn onClick={submit} disabled={busy || !amount.trim()}>
              {busy ? "لحظة…" : "ابعت الوصل للأدمن"}
            </MBtn>
          </Box>
        )}
      </div>
    </>
  );
}
