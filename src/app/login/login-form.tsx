"use client";

import { useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Logo } from "@/components/brand";
import { Alert, Button, Field, Input, PasswordInput } from "@/components/ui";

// Same rule as the server: spaces and invisible characters never count.
const noSpaces = (s: string) => s.replace(/[\s\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");

const HOME: Record<string, string> = { admin: "/admin", merchant: "/merchant", storekeeper: "/store" };

export function LoginForm() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      const u = await api<{ role: string }>("POST", "/api/auth/login", { phone: noSpaces(phone), password: noSpaces(password) });
      window.location.href = HOME[u.role] ?? "/";
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1 pb-2">
        <Logo size={96} className="-ms-2 mb-1" />
        <h1 className="font-display text-3xl leading-snug text-brand sm:text-4xl">الأقصى لتجار الجملة</h1>
        <p className="text-[15px] text-muted">سجّل دخولك برقم الموبايل</p>
      </div>
      <Field label="رقم الموبايل" error={fields.phone}>
        <Input
          inputMode="tel"
          autoComplete="username"
          dir="ltr"
          className="text-left"
          placeholder="01xxxxxxxxx"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          required
        />
      </Field>
      <Field label="الباسورد" error={fields.password}>
        <PasswordInput
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      {err && !Object.keys(fields).length && <Alert>{err}</Alert>}
      <Button type="submit" disabled={busy} className="h-13 text-base">
        {busy ? "لحظة…" : "دخول"}
      </Button>
    </form>
  );
}
