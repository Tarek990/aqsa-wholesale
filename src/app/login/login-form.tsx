"use client";

import { useState } from "react";
import { api, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Field, Input } from "@/components/ui";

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
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-line bg-white p-7 shadow-sm">
      <div className="flex flex-col items-center gap-2 pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.jpg" alt="الأقصى" className="size-16 rounded-2xl" />
        <h1 className="text-xl font-extrabold text-brand">الأقصى لتجار الجملة</h1>
        <p className="text-sm text-muted">سجّل دخولك برقم الموبايل</p>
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
        <Input
          type="password"
          autoComplete="current-password"
          dir="ltr"
          className="text-left"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      {err && !Object.keys(fields).length && <Alert>{err}</Alert>}
      <Button type="submit" disabled={busy} className="h-11">
        {busy ? "لحظة…" : "دخول"}
      </Button>
    </form>
  );
}
