"use client";

import { useState } from "react";
import { Alert, Button, Field, Modal, PasswordInput } from "@/components/ui";
import { api, type ApiClientError } from "@/lib/api-client";

export function PasswordDialog({
  path,
  name,
  onClose,
  onDone,
}: {
  path: string;
  name: string;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("POST", path, { password: pw });
      onDone(`اتغيّر باسورد ${name}، واتعمله خروج من أي جهاز كان داخل منه.`);
    } catch (e) {
      setErr((e as ApiClientError).fields?.password ?? (e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Modal open title={`باسورد جديد لـ ${name}`} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="الباسورد الجديد" hint="6 حروف على الأقل. ابعتهوله بنفسك.">
          <PasswordInput value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" required minLength={6} autoFocus />
        </Field>
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "لحظة…" : "حفظ"}
          </Button>
          <Button type="button" kind="ghost" onClick={onClose}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}
