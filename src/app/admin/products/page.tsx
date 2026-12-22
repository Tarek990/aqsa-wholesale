"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { Alert, Button, Card, Chip, Confirm, Empty, Field, Input, Loading, Modal, NumberInput, PageHead, RowMenu, SearchInput, Select, Tabs } from "@/components/ui";
import { api, ApiClientError, egp, uploadImage } from "@/lib/api-client";
import { compressImage } from "@/lib/image";
import { LoadError } from "@/components/states";
import { toast } from "@/lib/toast";
import { useData } from "@/lib/use-data";
import { ExcelDialog } from "./excel-dialog";

type Category = { id: string; name: string; sortOrder: number; productCount: number };
type Product = {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string | null;
  size: string | null;
  imageUrl: string | null;
  piecePrice: number;
  packPrice: number;
  cartonPrice: number;
  piecesPerPack: number;
  packsPerCarton: number;
  minPacks: number;
  maxPacks: number | null;
  visible: boolean;
  outOfStock: boolean;
};

export default function ProductsPage() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { categoryId: cat } : {}) }).toString();
  const products = useData<Product[]>(`/api/admin/products${qs ? `?${qs}` : ""}`);
  const cats = useData<Category[]>("/api/admin/categories");
  const [form, setForm] = useState<Product | "new" | null>(null);
  const [showCats, setShowCats] = useState(false);
  const [excel, setExcel] = useState(false);
  const [del, setDel] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadAll = () => {
    products.reload();
    cats.reload();
  };

  async function change(p: Product, patch: { visible?: boolean; outOfStock?: boolean }, done: string) {
    setBusyId(p.id);
    try {
      await api("PATCH", `/api/admin/products/${p.id}`, patch);
      toast.ok(done);
      products.reload();
    } catch {} // api() already showed the error
    setBusyId(null);
  }

  async function remove() {
    if (!del) return;
    setBusy(true);
    setErr(null);
    try {
      await api("DELETE", `/api/admin/products/${del.id}`);
      toast.ok(`اتحذف ${del.name}.`);
      setDel(null);
      reloadAll();
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  }

  const noCats = cats.data && cats.data.length === 0;

  return (
    <>
      <PageHead
        title="المنتجات"
        sub="الأسعار هنا قبل خصم التاجر. أي تعديل في السعر بيتطبق على الأوردرات الجديدة بس."
        action={
          <div className="flex flex-wrap gap-2">
            <Button kind="ghost" onClick={() => setExcel(true)}>
              <Icon name="upload" size={18} />
              ملف Excel
            </Button>
            <Button kind="ghost" onClick={() => setShowCats(true)}>
              <Icon name="tag" size={18} />
              الأقسام
            </Button>
            <Button onClick={() => setForm("new")} disabled={!!noCats} title={noCats ? "ضيف قسم الأول" : undefined}>
              <Icon name="plus" size={18} />
              إضافة منتج
            </Button>
          </div>
        }
      />
      {noCats && (
        <div className="mb-4">
          <Alert tone="warn">
            قبل ما تضيف منتجات لازم يبقى في قسم واحد على الأقل.{" "}
            <button className="underline" onClick={() => setShowCats(true)}>
              ضيف قسم
            </button>
          </Alert>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs label="القسم" value={cat} onChange={setCat} options={[["", "كل الأقسام"], ...(cats.data ?? []).map((c): [string, string] => [c.id, c.name])]} />
        <SearchInput placeholder="اسم المنتج" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card className="overflow-x-auto">
        {products.loading && !products.data ? (
          <Loading />
        ) : products.error && !products.data ? (
          <LoadError message={products.error} onRetry={products.reload} busy={products.loading} />
        ) : !products.data?.length ? (
          <Empty>{q || cat ? "مفيش نتايج." : "لسه مفيش منتجات."}</Empty>
        ) : (
          <table className="t t-cards">
            <thead>
              <tr>
                <th style={{ width: "32%" }}>المنتج</th>
                <th>القطعة</th>
                <th>الباكو</th>
                <th>الكرتونة</th>
                <th>أقل / أقصى طلب</th>
                <th>الحالة</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {products.data.map((p) => (
                <tr key={p.id}>
                  <td className="cell-main">
                    <div className="flex items-center gap-3">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.imageUrl} alt="" className="size-14 shrink-0 rounded-xl border border-line object-cover" />
                      ) : (
                        <div title="مفيش صورة" className="grid size-14 shrink-0 place-items-center rounded-xl bg-soft-2 text-brand-2">
                          <Icon name="products" size={26} />
                        </div>
                      )}
                      <div>
                        <div className="text-[15px] font-bold">{p.name}</div>
                        <div className="text-[13px] text-muted">{p.size ? `${p.categoryName}، ${p.size}` : p.categoryName}</div>
                        <div className="text-xs text-muted">
                          الباكو {p.piecesPerPack} قطعة، الكرتونة {p.packsPerCarton} باكو
                        </div>
                      </div>
                    </div>
                  </td>
                  <td data-label="القطعة" className="num">
                    {egp(p.piecePrice)}
                  </td>
                  <td data-label="الباكو" className="num font-bold">
                    {egp(p.packPrice)}
                  </td>
                  <td data-label="الكرتونة" className="num">
                    {egp(p.cartonPrice)}
                  </td>
                  <td data-label="أقل / أقصى طلب" className="num">
                    <div>
                      {p.minPacks} باكو
                      <div className="text-xs text-muted">{p.maxPacks != null ? `أقصى ${p.maxPacks} باكو` : "من غير حد أقصى"}</div>
                    </div>
                  </td>
                  <td data-label="الحالة">
                    <div className="flex flex-wrap gap-1">
                      {p.visible ? <Chip tone="ok">ظاهر</Chip> : <Chip tone="muted">مخفي</Chip>}
                      {p.outOfStock && <Chip tone="bad">خلص من المخزن</Chip>}
                    </div>
                  </td>
                  <td className="cell-actions">
                    <div className="flex w-full justify-end gap-2">
                      <Button size="sm" kind="soft" className="max-lg:flex-1" disabled={busyId === p.id} onClick={() => setForm(p)}>
                        تعديل
                      </Button>
                      <RowMenu
                        label={`خيارات ${p.name}`}
                        disabled={busyId === p.id}
                        items={[
                          { label: p.outOfStock ? "رجع المخزن" : "خلص من المخزن", icon: "box", onClick: () => change(p, { outOfStock: !p.outOfStock }, p.outOfStock ? `${p.name} رجع متاح للطلب.` : `${p.name} بقى مكتوب عليه «خلص من المخزن».`) },
                          { label: p.visible ? "إخفاء من التجار" : "إظهار للتجار", icon: "eye", onClick: () => change(p, { visible: !p.visible }, p.visible ? `${p.name} اتخفى من التجار.` : `${p.name} بقى ظاهر للتجار.`) },
                          { label: "حذف المنتج", icon: "trash", danger: true, onClick: () => setDel(p) },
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

      {form && cats.data && (
        <ProductForm
          initial={form === "new" ? null : form}
          categories={cats.data}
          onClose={() => setForm(null)}
          onSaved={(msg) => {
            setForm(null);
            toast.ok(msg);
            reloadAll();
          }}
        />
      )}
      {excel && (
        <ExcelDialog
          onClose={() => setExcel(false)}
          onSaved={() => {
            setExcel(false);
            reloadAll();
          }}
        />
      )}
      {showCats && (
        <CategoriesDialog
          categories={cats.data ?? []}
          onClose={() => setShowCats(false)}
          onChanged={reloadAll}
        />
      )}
      <Confirm
        open={!!del}
        title={`حذف ${del?.name}؟`}
        confirmText="أيوه، احذفه"
        busy={busy}
        error={err}
        onCancel={() => (setDel(null), setErr(null))}
        onConfirm={remove}
        body={<p>الحذف نهائي. لو المنتج اتطلب في أوردرات قبل كده مش هيتحذف، واخفيه بدل الحذف.</p>}
      />
    </>
  );
}

function ProductForm({
  initial,
  categories,
  onClose,
  onSaved,
}: {
  initial: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const s = (n: number | undefined) => (n == null ? "" : String(n));
  const [f, setF] = useState({
    name: initial?.name ?? "",
    categoryId: initial?.categoryId ?? categories[0]?.id ?? "",
    size: initial?.size ?? "",
    piecePrice: s(initial?.piecePrice),
    packPrice: s(initial?.packPrice),
    cartonPrice: s(initial?.cartonPrice),
    piecesPerPack: s(initial?.piecesPerPack),
    packsPerCarton: s(initial?.packsPerCarton),
    minPacks: s(initial?.minPacks ?? 1),
    maxPacks: s(initial?.maxPacks ?? undefined),
    imageUrl: initial?.imageUrl ?? "",
    visible: initial?.visible ?? true,
    outOfStock: initial?.outOfStock ?? false,
  });
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    const payload = {
      name: f.name,
      categoryId: f.categoryId,
      size: f.size,
      piecePrice: num(f.piecePrice),
      packPrice: num(f.packPrice),
      cartonPrice: num(f.cartonPrice),
      piecesPerPack: num(f.piecesPerPack),
      packsPerCarton: num(f.packsPerCarton),
      minPacks: num(f.minPacks),
      maxPacks: f.maxPacks.trim() === "" ? null : num(f.maxPacks),
      imageUrl: f.imageUrl || null,
      visible: f.visible,
      outOfStock: f.outOfStock,
    };
    try {
      if (initial) await api("PATCH", `/api/admin/products/${initial.id}`, payload);
      else await api("POST", "/api/admin/products", payload);
      onSaved(initial ? `اتحفظ ${f.name}.` : `اتضاف ${f.name}.`);
    } catch (e) {
      const ae = e as ApiClientError;
      setErr(ae.message);
      setFields(ae.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <Modal open title={initial ? `تعديل ${initial.name}` : "إضافة منتج"} onClose={onClose} wide>
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label="اسم المنتج" error={fields.name}>
              <Input value={f.name} onChange={set("name")} required />
            </Field>
          </div>
          <Field label="المقاس (اختياري)" error={fields.size}>
            <Input value={f.size} onChange={set("size")} placeholder="مثلًا A4" />
          </Field>
          <Field label="القسم" error={fields.categoryId}>
            <Select value={f.categoryId} onChange={set("categoryId")} required>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="عدد القطع في الباكو" error={fields.piecesPerPack}>
            <NumberInput value={f.piecesPerPack} onValue={(v) => setF({ ...f, piecesPerPack: v })} required />
          </Field>
          <Field label="عدد البواكي في الكرتونة" error={fields.packsPerCarton}>
            <NumberInput value={f.packsPerCarton} onValue={(v) => setF({ ...f, packsPerCarton: v })} required />
          </Field>
          <Field label="سعر القطعة (ج.م)" error={fields.piecePrice}>
            <NumberInput decimals={2} value={f.piecePrice} onValue={(v) => setF({ ...f, piecePrice: v })} required />
          </Field>
          <Field label="سعر الباكو (ج.م)" error={fields.packPrice}>
            <NumberInput decimals={2} value={f.packPrice} onValue={(v) => setF({ ...f, packPrice: v })} required />
          </Field>
          <Field label="سعر الكرتونة (ج.م)" error={fields.cartonPrice}>
            <NumberInput decimals={2} value={f.cartonPrice} onValue={(v) => setF({ ...f, cartonPrice: v })} required />
          </Field>
          <Field label="أقل طلب (بالباكو)" error={fields.minPacks}>
            <NumberInput value={f.minPacks} onValue={(v) => setF({ ...f, minPacks: v })} required />
          </Field>
          <Field label="أقصى طلب في الأوردر (بالباكو، اختياري)" error={fields.maxPacks}>
            <NumberInput value={f.maxPacks} onValue={(v) => setF({ ...f, maxPacks: v })} placeholder="سيبها فاضية = من غير حد" />
          </Field>
        </div>
        <ImageField value={f.imageUrl} error={fields.imageUrl} onChange={(url) => setF({ ...f, imageUrl: url })} />
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" className="size-4 accent-brand" checked={f.visible} onChange={(e) => setF({ ...f, visible: e.target.checked })} />
          ظاهر للتجار
        </label>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" className="size-4 accent-brand" checked={f.outOfStock} onChange={(e) => setF({ ...f, outOfStock: e.target.checked })} />
          خلص من المخزن (التاجر بيشوفه بس مش بيقدر يطلبه)
        </label>
        <p className="text-xs text-muted">الخصم بيتحدد من صفحة التجار، لكل تاجر نسبته، ومعاها خصم خاص لمنتجات معيّنة لو حبيت.</p>
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "بيتحفظ…" : initial ? "حفظ التعديلات" : "إضافة المنتج"}
          </Button>
          <Button type="button" kind="ghost" onClick={onClose}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Optional product photo: upload, preview, change or remove.
function ImageField({ value, error, onChange }: { value: string; error?: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function pick(file?: File) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await uploadImage(await compressImage(file));
      onChange(res.url);
    } catch (e) {
      setErr((e as Error).message || "الصورة ما اترفعتش.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <Field label="صورة المنتج (اختياري)" error={error ?? err ?? undefined}>
      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="صورة المنتج" className="size-20 rounded-xl border border-line object-cover" />
        ) : (
          <div className="grid size-20 place-items-center rounded-xl border border-dashed border-line text-xs text-muted">مفيش صورة</div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="button" kind="ghost" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "بنرفع الصورة…" : value ? "غيّر الصورة" : "ارفع صورة"}
          </Button>
          {value && (
            <Button type="button" kind="ghost" size="sm" className="!text-bad" disabled={busy} onClick={() => onChange("")}>
              شيل الصورة
            </Button>
          )}
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
    </Field>
  );
}

function CategoriesDialog({ categories, onClose, onChanged }: { categories: Category[]; onClose: () => void; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, done: string) {
    setErr(null);
    try {
      await fn();
      onChanged();
      toast.ok(done);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  }

  return (
    <Modal open title="الأقسام" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await run(() => api("POST", "/api/admin/categories", { name, sortOrder: categories.length }), `اتضاف قسم ${name}.`)) setName("");
          }}
        >
          <Input placeholder="اسم قسم جديد" value={name} onChange={(e) => setName(e.target.value)} required />
          <Button type="submit">إضافة</Button>
        </form>
        {err && <Alert>{err}</Alert>}
        <div className="flex flex-col divide-y divide-soft-2 rounded-xl border border-line">
          {categories.length === 0 && <div className="p-4 text-center text-sm text-muted">مفيش أقسام لسه.</div>}
          {categories.map((c) => (
            <div key={c.id} className="flex items-center gap-2 p-3">
              {editId === c.id ? (
                <>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (await run(() => api("PATCH", `/api/admin/categories/${c.id}`, { name: editName }), "اتحفظ اسم القسم.")) setEditId(null);
                    }}
                  >
                    حفظ
                  </Button>
                  <Button size="sm" kind="ghost" onClick={() => setEditId(null)}>
                    إلغاء
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex-1">
                    <span className="font-bold">{c.name}</span>
                    <span className="ms-2 text-xs text-muted">{c.productCount} منتج</span>
                  </div>
                  <Button size="sm" kind="ghost" onClick={() => (setEditId(c.id), setEditName(c.name))}>
                    تعديل
                  </Button>
                  <Button size="sm" kind="ghost" className="!text-bad" onClick={() => run(() => api("DELETE", `/api/admin/categories/${c.id}`), `اتحذف قسم ${c.name}.`)}>
                    حذف
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
