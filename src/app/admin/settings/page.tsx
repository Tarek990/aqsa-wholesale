"use client";

import { useState } from "react";
import { LoadError } from "@/components/states";
import { Alert, Button, Card, Field, Input, Loading, PageHead } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";

type Settings = { companyName: string; instapayNumber: string; walletNumber: string; supportPhone: string };

export default function SettingsPage() {
  const { data, error, loading, reload } = useData<Settings>("/api/admin/settings");
  if (!data) return error ? <LoadError message={error} onRetry={reload} busy={loading} /> : <Loading />;
  return <SettingsForm initial={data} />;
}

function SettingsForm({ initial }: { initial: Settings }) {
  const [f, setF] = useState<Settings>(initial);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      await api("PATCH", "/api/admin/settings", f);
      toast.ok("اتحفظت الإعدادات.");
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
    }
    setBusy(false);
  }

  return (
    <>
      <PageHead title="الإعدادات" sub="بيانات الشركة اللي بتظهر للتجار وقت الدفع" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,36rem)_minmax(0,20rem)]">
      <Card className="p-6">
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="اسم الشركة" error={fields.companyName}>
            <Input value={f.companyName} onChange={set("companyName")} required />
          </Field>
          <Field label="رقم إنستاباي" error={fields.instapayNumber} hint="التاجر هيحوّل عليه.">
            <Input value={f.instapayNumber} onChange={set("instapayNumber")} dir="ltr" className="text-left" />
          </Field>
          <Field label="رقم المحفظة" error={fields.walletNumber}>
            <Input value={f.walletNumber} onChange={set("walletNumber")} dir="ltr" className="text-left" />
          </Field>
          <Field label="رقم للتواصل" error={fields.supportPhone}>
            <Input value={f.supportPhone} onChange={set("supportPhone")} dir="ltr" className="text-left" />
          </Field>
          {err && <Alert>{err}</Alert>}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "بيتحفظ…" : "حفظ"}
            </Button>
          </div>
        </form>
      </Card>
      <section aria-label="اللي التاجر بيشوفه">
        <h2 className="mb-2 text-sm font-bold text-muted">كده بتظهر للتاجر في صفحة الدفع</h2>
        <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-white p-4 text-[15px]">
          <strong>حوّل على</strong>
          {(
            [
              ["إنستاباي", f.instapayNumber],
              ["محفظة كاش", f.walletNumber],
            ] as const
          ).map(([label, v]) => (
            <span key={label} className="text-muted">
              {label}: {v ? <bdi className="font-bold text-ink">{v}</bdi> : <b className="text-ink">لسه الشركة ما حطّتش الرقم</b>}
            </span>
          ))}
        </div>
      </section>
      </div>
    </>
  );
}
