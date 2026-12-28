"use client";

import { Select } from "./ui";

export type PickerProduct = { id: string; name: string; size: string | null; categoryId: string; categoryName: string | null };
export type Picked = { categoryId: string; productId: string };

// Category first, then only that category's products. Use it wherever a product is chosen from a list.
export function ProductPicker({
  products,
  value,
  onChange,
  taken,
  required,
}: {
  products: PickerProduct[] | null;
  value: Picked;
  onChange: (v: Picked) => void;
  taken?: Set<string>; // products already chosen in other rows
  required?: boolean;
}) {
  const all = products ?? [];
  // A saved product brings its category with it.
  const categoryId = value.categoryId || all.find((p) => p.id === value.productId)?.categoryId || "";
  const categories = [...new Map(all.map((p) => [p.categoryId, p.categoryName ?? ""])).entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  const inCategory = all.filter((p) => p.categoryId === categoryId);
  const free = inCategory.filter((p) => p.id === value.productId || !taken?.has(p.id)).sort((a, b) => a.name.localeCompare(b.name, "ar", { numeric: true }));

  return (
    <div className="grid min-w-0 flex-1 gap-2 max-sm:basis-full sm:grid-cols-2">
      <Select aria-label="القسم" value={categoryId} disabled={!products} required={required} onChange={(e) => onChange({ categoryId: e.target.value, productId: "" })}>
        <option value="">{products ? "اختار القسم" : "لحظة…"}</option>
        {categories.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
      {categoryId && (
        <Select aria-label="المنتج" value={value.productId} required onChange={(e) => onChange({ categoryId, productId: e.target.value })}>
          <option value="">{free.length ? "اختار المنتج" : "كل منتجات القسم ده متضافة"}</option>
          {free.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.size ? `، ${p.size}` : ""}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
