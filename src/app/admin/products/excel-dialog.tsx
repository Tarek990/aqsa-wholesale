"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Alert, Button, Modal } from "@/components/ui";
import { egp, num, sendForm } from "@/lib/api-client";
import { toast } from "@/lib/toast";

type Value = string | number | boolean | null;
type Preview = {
  token: string;
  added: { row: number; name: string; categoryName: string; packPrice: number }[];
  edited: { row: number; name: string; changes: { field: string; from: Value; to: Value }[] }[];
  same: number;
  newCategories: string[];
  problems: { row: number; name: string; message: string }[];
};
const PATH = "/api/admin/products/excel";
const show = (v: Value) => (v == null || v === "" ? "فاضي" : v === true ? "أيوه" : v === false ? "لا" : typeof v === "number" ? v.toLocaleString("en-US") : v);

// Download the list, edit it in Excel, upload it, see what would change, then save.
export function ExcelDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [p, setP] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const form = (f: File, token?: string) => {
    const d = new FormData();
    d.append("file", f);
    if (token) d.append("token", token);
    return d;
  };

  async function pick(f?: File) {
    if (input.current) input.current.value = "";
    if (!f) return;
    setBusy(true);
    setErr(null);
    setP(null);
    try {
      // Kept in memory, so saving sends exactly what was checked even if the file is edited meanwhile.
      const copy = new File([await f.arrayBuffer()], f.name, { type: f.type });
      setP(await sendForm<Preview>("POST", PATH, form(copy)));
      setFile(copy);
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  async function save() {
    if (!file || !p) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await sendForm<{ added: number; edited: number }>("PUT", PATH, form(file, p.token));
      toast.ok(`اتحفظ: ${num(r.added)} منتج جديد، و${num(r.edited)} منتج اتعدّل.`);
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  const changes = p ? p.added.length + p.edited.length : 0;
  const ready = !!p && !p.problems.length && changes > 0;
  return (
    <Modal open title="المنتجات من ملف Excel" onClose={onClose} wide>
      <div className="flex flex-col gap-4 text-sm">
        <ol className="flex list-decimal flex-col gap-1.5 ps-5 leading-relaxed">
          <li>نزّل الملف، هتلاقي فيه كل المنتجات اللي عندك.</li>
          <li>عدّل الأسعار أو أي خانة، ولو عايز تضيف منتج اكتبه في صف جديد وسيب خانة الكود فاضية.</li>
          <li>ارفع الملف هنا، وهتشوف اللي هيتغير قبل ما يتحفظ. المنتج اللي تشيله من الملف مش بيتحذف من الموقع.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <a href={PATH} download className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-[15px] font-bold text-brand hover:bg-soft">
            <Icon name="download" size={18} />
            نزّل الملف
          </a>
          <Button kind={ready ? "ghost" : "primary"} disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="upload" size={18} />
            {busy && !p ? "بنراجع الملف…" : p ? "ارفع ملف تاني" : "ارفع الملف"}
          </Button>
          <input ref={input} type="file" aria-label="ملف Excel" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        {err && <Alert>{err}</Alert>}
        {p && (
          <div className="flex flex-col gap-4" aria-live="polite">
            {p.problems.length > 0 ? (
              <Alert>
                في {num(p.problems.length)} مشكلة في الملف، فمفيش حاجة اتحفظت. صلّحها في Excel وارفعه تاني.
              </Alert>
            ) : changes ? (
              <p className="text-[15px] font-bold">
                هيتضاف {num(p.added.length)} منتج، وهيتعدّل {num(p.edited.length)}
                {p.same > 0 && `، و${num(p.same)} زي ما هم`}.
              </p>
            ) : (
              <Alert tone="warn">الملف زي اللي على الموقع بالظبط، مفيش حاجة تتحفظ.</Alert>
            )}
            {p.newCategories.length > 0 && !p.problems.length && <Alert tone="warn">أقسام جديدة هتتعمل: {p.newCategories.join("، ")}. لو الاسم مكتوب غلط صلّحه في الملف.</Alert>}
            <div className="max-h-[38vh] overflow-y-auto rounded-xl border border-line">
              <ul className="divide-y divide-soft-2">
                {p.problems.map((x, i) => (
                  <li key={`p${i}`} className="px-4 py-2.5">
                    <b>
                      صف {num(x.row)}
                      {x.name && `، ${x.name}`}
                    </b>
                    <div className="text-red-700">{x.message}</div>
                  </li>
                ))}
                {!p.problems.length &&
                  p.added.map((x) => (
                    <li key={`a${x.row}`} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5">
                      <b>{x.name}</b>
                      <span className="text-ok">
                        جديد في {x.categoryName}، الباكو {egp(x.packPrice)}
                      </span>
                    </li>
                  ))}
                {!p.problems.length &&
                  p.edited.map((x) => (
                    <li key={`e${x.row}`} className="px-4 py-2.5">
                      <b>{x.name}</b>
                      {x.changes.map((c) => (
                        <div key={c.field} className="text-muted">
                          {c.field}: <s>{show(c.from)}</s> <span className="font-bold text-ink">بقى {show(c.to)}</span>
                        </div>
                      ))}
                    </li>
                  ))}
              </ul>
            </div>
            {ready && (
              <div className="flex gap-2">
                <Button onClick={save} disabled={busy}>
                  {busy ? "بيتحفظ…" : `احفظ ${num(changes)} منتج`}
                </Button>
                <Button kind="ghost" onClick={onClose}>
                  إلغاء
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
