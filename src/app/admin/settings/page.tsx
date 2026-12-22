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
      <Card className="max-w-xl p-6">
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
    </>
  );
}
