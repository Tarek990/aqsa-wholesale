"use client";

import { useState } from "react";
import { ArchAvatar } from "@/components/brand";
import { Icon } from "@/components/icons";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, PageHead, PasswordInput, RowMenu } from "@/components/ui";
import { LoadError } from "@/components/states";
import { PasswordDialog } from "@/components/password-dialog";
import { api, ApiClientError } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";

type Staff = { id: string; name: string; phone: string; active: boolean; lastLoginAt: string | null };

export default function StaffPage() {
  const { data, loading, error, reload } = useData<Staff[]>("/api/admin/staff");
  const [form, setForm] = useState<Staff | "new" | null>(null);
  const [act, setAct] = useState<{ kind: "suspend" | "delete" | "password"; s: Staff } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const done = (msg: string) => {
    setAct(null);
    setForm(null);
    setBusy(false);
    setErr(null);
    toast.ok(msg);
    reload();
  };

  async function run(path: string, method: string, msg: string) {
    setBusy(true);
    setErr(null);
    try {
      await api(method, path);
      done(msg);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead
        title="أمناء المخزن"
        sub="الحسابات اللي بتجهز الأوردرات"
        action={<Button onClick={() => setForm("new")}><Icon name="plus" size={18} />
            إضافة أمين مخزن
          </Button>}
      />
      <Card className="overflow-x-auto">
        {loading && !data ? (
          <Loading />
        ) : error && !data ? (
          <LoadError message={error} onRetry={reload} busy={loading} />
        ) : !data?.length ? (
          <Empty>لسه مفيش أمناء مخزن.</Empty>
        ) : (
          <table className="t t-cards">
            <thead>
              <tr>
                <th style={{ width: "50%" }}>الاسم</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="cell-main">
                    <div className="flex items-center gap-3">
                      <ArchAvatar name={s.name} off={!s.active} />
                      <div>
                        <div className="text-[15px] font-bold">{s.name}</div>
                        <div className="text-[13px] text-muted">
                          <bdi>{s.phone}</bdi>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="الحالة">{s.active ? <Chip tone="ok">مفعّل</Chip> : <Chip tone="muted">موقوف</Chip>}</td>
                  <td className="cell-actions">
                    <div className="flex w-full justify-end gap-2">
                      <Button size="sm" kind="soft" className="max-lg:flex-1" onClick={() => setForm(s)}>
                        تعديل
                      </Button>
                      <RowMenu
                        label={`خيارات ${s.name}`}
                        disabled={busy}
                        items={[
                          { label: "تغيير الباسورد", icon: "key", onClick: () => setAct({ kind: "password", s }) },
                          s.active
                            ? { label: "إيقاف الحساب", icon: "pause", onClick: () => setAct({ kind: "suspend", s }) }
                            : { label: "تفعيل الحساب", icon: "check", onClick: () => run(`/api/admin/staff/${s.id}/activate`, "POST", `اتفعّل ${s.name}.`) },
                          { label: "حذف", icon: "trash", danger: true, onClick: () => setAct({ kind: "delete", s }) },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {form && <StaffForm initial={form === "new" ? null : form} onClose={() => setForm(null)} onSaved={done} />}
      {act?.kind === "password" && (
        <PasswordDialog path={`/api/admin/staff/${act.s.id}/password`} name={act.s.name} onClose={() => setAct(null)} onDone={done} />
      )}
      <Confirm
        open={act?.kind === "suspend"}
        title={`إيقاف ${act?.s.name}؟`}
        confirmText="أيوه، أوقفه"
        busy={busy}
        error={err}
        onCancel={() => (setAct(null), setErr(null))}
        onConfirm={() => act && run(`/api/admin/staff/${act.s.id}/suspend`, "POST", `اتوقف ${act.s.name}.`)}
        body={<p>مش هيقدر يدخل لحد ما تفعّله تاني. أي أوردر كان بيجهزه هيرجع «جديد» عشان أمين مخزن تاني ياخده.</p>}
      />
      <Confirm
        open={act?.kind === "delete"}
        title={`حذف ${act?.s.name}؟`}
        confirmText="أيوه، احذفه"
        busy={busy}
        error={err}
        onCancel={() => (setAct(null), setErr(null))}
        onConfirm={() => act && run(`/api/admin/staff/${act.s.id}`, "DELETE", `اتحذف ${act.s.name}.`)}
        body={<p>الحذف نهائي. لو جهّز أوردرات قبل كده مش هيتحذف، واعمله إيقاف بداله.</p>}
      />
    </>
  );
}

function StaffForm({ initial, onClose, onSaved }: { initial: Staff | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [f, setF] = useState({ name: initial?.name ?? "", phone: initial?.phone ?? "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      if (initial) await api("PATCH", `/api/admin/staff/${initial.id}`, { name: f.name, phone: f.phone });
      else await api("POST", "/api/admin/staff", f);
      onSaved(initial ? `اتحفظ ${f.name}.` : `اتضاف ${f.name}.`);
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <Modal open title={initial ? `تعديل ${initial.name}` : "إضافة أمين مخزن"} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="الاسم" error={fields.name}>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        </Field>
        <Field label="رقم الموبايل" error={fields.phone} hint="ده اللي هيدخل بيه.">
          <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} dir="ltr" className="text-left" required />
        </Field>
        {!initial && (
          <Field label="الباسورد" error={fields.password} hint="6 حروف على الأقل.">
            <PasswordInput value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" required minLength={6} />
          </Field>
        )}
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "بيتحفظ…" : "حفظ"}
          </Button>
          <Button type="button" kind="ghost" onClick={onClose}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}
