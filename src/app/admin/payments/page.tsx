"use client";

import { useState } from "react";
import { ArchAvatar } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, PageHead, Select, Tabs } from "@/components/ui";
import { api, ApiClientError, dateAr, egp } from "@/lib/api-client";
import { LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";

type Pay = {
  id: string;
  amount: number;
  method: "instapay" | "wallet" | "cash" | "other";
  reference: string | null;
  receiptImageUrl: string | null;
  status: "pending" | "approved" | "rejected";
  rejectReason: string | null;
  createdAt: string;
  recordedByAdmin: boolean;
  merchantId: string;
  merchantName: string;
  shopName: string | null;
};
const METHOD = { instapay: "إنستاباي", wallet: "محفظة", cash: "كاش", other: "أخرى" };
const ST: Record<Pay["status"], [string, "warn" | "ok" | "muted"]> = {
  pending: ["مستنية موافقتك", "warn"],
  approved: ["اتأكدت", "ok"],
  rejected: ["اترفضت", "muted"],
};

export default function PaymentsPage() {
  const [status, setStatus] = useState<Pay["status"] | "">("pending");
  const { data, error, loading, switching, reload } = useData<Pay[]>(`/api/admin/payments${status ? `?status=${status}` : ""}`);
  const [view, setView] = useState<Pay | null>(null);
  const [record, setRecord] = useState(false);

  return (
    <>
      <PageHead
        title="المدفوعات"
        sub="الوصولات اللي التجار رفعوها. وافق عليها عشان تتخصم من حسابهم."
        action={<Button onClick={() => setRecord(true)}><Icon name="plus" size={18} />
            تسجيل دفعة استلمتها
          </Button>}
      />
      <div className="mb-4 flex gap-2">
        <Tabs
          label="حالة الدفعة"
          value={status}
          onChange={setStatus}
          options={[
            ["pending", "مستنية موافقتك"],
            ["approved", "اتأكدت"],
            ["rejected", "اترفضت"],
            ["", "الكل"],
          ]}
        />
      </div>
      {error && !switching && <LoadError message={error} onRetry={reload} busy={loading} />}
      <Card className="overflow-x-auto">
        {error && !data ? null : !data || switching ? (
          <Loading />
        ) : !data.length ? (
          <Empty>{status === "pending" ? "مفيش وصولات مستنية موافقتك. كله متراجع." : "مفيش مدفوعات."}</Empty>
        ) : (
          <table className="t t-cards">
            <thead>
              <tr>
                <th>التاجر</th>
                <th>المبلغ</th>
                <th>الطريقة</th>
                <th>رقم العملية</th>
                <th>التاريخ</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} onClick={() => setView(p)} className="cursor-pointer">
                  <td className="cell-main">
                    <div className="flex items-center gap-3">
                      <ArchAvatar name={p.merchantName} />
                      <div>
                        <div className="text-[15px] font-bold">{p.merchantName}</div>
                        {p.shopName && <div className="text-[13px] text-muted">{p.shopName}</div>}
                      </div>
                    </div>
                  </td>
                  <td data-label="المبلغ" className="num text-[15px] font-extrabold">
                    {egp(p.amount)}
                  </td>
                  <td data-label="الطريقة">
                    <div>
                      {METHOD[p.method]}
                      {p.recordedByAdmin && <div className="text-xs text-muted">سجّلتها انت</div>}
                    </div>
                  </td>
                  <td data-label="رقم العملية">
                    <bdi>{p.reference ?? "—"}</bdi>
                  </td>
                  <td data-label="التاريخ">{dateAr(p.createdAt)}</td>
                  <td data-label="الحالة">
                    <Chip tone={ST[p.status][1]}>{ST[p.status][0]}</Chip>
                  </td>
                  <td className="cell-actions lg:text-end">
                    <Button size="sm" className="max-lg:w-full" kind={p.status === "pending" ? "primary" : "ghost"} onClick={() => setView(p)}>
                      {p.status === "pending" ? "راجع" : "التفاصيل"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {view && <ReviewDialog p={view} onClose={() => setView(null)} onDone={reload} />}
      {record && <RecordDialog onClose={() => setRecord(false)} onDone={reload} />}
    </>
  );
}

function ReviewDialog({ p, onClose, onDone }: { p: Pay; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reject, setReject] = useState(false);
  const [reason, setReason] = useState("");

  async function act(kind: "approve" | "reject") {
    setBusy(true);
    setErr(null);
    try {
      await api("POST", `/api/admin/payments/${p.id}/${kind}`, kind === "reject" ? { reason: reason || null } : undefined);
      toast.ok(kind === "approve" ? `اتوافق على دفعة ${p.merchantName}.` : `اترفضت دفعة ${p.merchantName}.`);
      onDone();
      onClose();
    } catch (e) {
      setErr((e as ApiClientError).message);
      setBusy(false);
    }
  }

  return (
    <Modal open title={`دفعة ${p.merchantName}`} onClose={onClose} wide>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          {p.receiptImageUrl ? (
            <a href={p.receiptImageUrl} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.receiptImageUrl} alt="صورة الوصل" className="max-h-[60vh] w-full rounded-xl border border-line object-contain" />
            </a>
          ) : (
            <div className="grid h-48 place-items-center rounded-xl bg-soft text-sm text-muted">مفيش صورة (اتسجّلت من الإدارة)</div>
          )}
        </div>
        <div className="flex flex-col gap-4 text-[15px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">المبلغ اللي التاجر كتبه</span>
            <b className="text-2xl">{egp(p.amount)}</b>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">الطريقة</span>
            <b>{METHOD[p.method]}</b>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">رقم العملية</span>
            <b dir="ltr">{p.reference ?? "—"}</b>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">التاريخ</span>
            <b>{dateAr(p.createdAt)}</b>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-muted">الحالة</span>
            <Chip tone={ST[p.status][1]}>{ST[p.status][0]}</Chip>
          </div>
          {p.rejectReason && <Alert>سبب الرفض: {p.rejectReason}</Alert>}
          {p.status === "pending" && (
            <>
              <Alert tone="warn">قارن المبلغ ورقم العملية باللي في الصورة وباللي وصلك فعلًا قبل ما توافق.</Alert>
              {err && !reject && <Alert>{err}</Alert>}
              <div className="flex gap-2">
                <Button onClick={() => act("approve")} disabled={busy}>
                  {busy ? "لحظة…" : "موافقة"}
                </Button>
                <Button kind="ghost" onClick={() => setReject(true)} disabled={busy}>
                  رفض
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <Confirm
        open={reject}
        title="رفض الدفعة"
        body={
          <Field label="السبب (التاجر هيشوفه)">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثلًا: المبلغ ما وصلش" />
          </Field>
        }
        confirmText="ارفض الدفعة"
        busy={busy}
        error={err}
        onConfirm={() => act("reject")}
        onCancel={() => setReject(false)}
      />
    </Modal>
  );
}

function RecordDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { data: merchants } = useData<{ id: string; name: string; shopName: string | null; balance: number }[]>("/api/admin/merchants");
  const [merchantId, setMerchantId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const m = merchants?.find((x) => x.id === merchantId);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      await api("POST", "/api/admin/payments", { merchantId, amount: Number(amount), method, reference: reference || null });
      toast.ok("الدفعة اتسجّلت.");
      onDone();
      onClose();
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <Modal open title="تسجيل دفعة استلمتها" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-sm text-muted">لو التاجر دفعلك كاش أو حوّل من غير ما يرفع وصل. الدفعة بتتأكد على طول وبتتخصم من حسابه.</p>
        <Field label="التاجر" error={fields.merchantId}>
          <Select value={merchantId} onChange={(e) => setMerchantId(e.target.value)} required>
            <option value="">اختار التاجر</option>
            {merchants?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.shopName ? ` · ${x.shopName}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        {m && <Alert tone="warn">عليه دلوقتي {egp(m.balance)}</Alert>}
        <Field label="المبلغ (ج.م)" error={fields.amount}>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <Field label="الطريقة" error={fields.method}>
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">كاش</option>
            <option value="instapay">إنستاباي</option>
            <option value="wallet">محفظة</option>
            <option value="other">أخرى</option>
          </Select>
        </Field>
        <Field label="رقم العملية / ملاحظة (اختياري)" error={fields.reference}>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "لحظة…" : "سجّل الدفعة"}
          </Button>
          <Button type="button" kind="ghost" onClick={onClose}>
            رجوع
          </Button>
        </div>
      </form>
    </Modal>
  );
}
