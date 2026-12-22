import "server-only";
import { createHash } from "node:crypto";
import { asc, desc, eq, inArray } from "drizzle-orm";
import readXlsxFile from "read-excel-file/node";
import writeXlsxFile from "write-excel-file/node";
import { z } from "zod";
import { getDb } from "@/db";
import { categories, products } from "@/db/schema";
import { errors } from "@/lib/http";
import { toPounds } from "@/lib/money";
import { audit } from "./common";
import { productCreate, toRow } from "./catalog";

// Add and edit products from an Excel file. The admin downloads the current list, edits it
// and uploads it. The upload is only checked and shown first; nothing is saved until he confirms.
// Products that are not in the file are never touched.

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 2000;

type Kind = "text" | "money" | "int" | "yesno";
type Field = "categoryName" | "name" | "size" | "piecePrice" | "packPrice" | "cartonPrice" | "piecesPerPack" | "packsPerCarton" | "minPacks" | "maxPacks" | "visible" | "outOfStock" | "code";
// `empty`: what an empty cell means. "error" = must be filled, "clear" = no value, "default" = keep, or the default for a new product.
const COLUMNS: { key: Field; title: string; kind: Kind; width: number; empty: "error" | "clear" | "default" }[] = [
  { key: "categoryName", title: "القسم", kind: "text", width: 18, empty: "error" },
  { key: "name", title: "اسم المنتج", kind: "text", width: 32, empty: "error" },
  { key: "size", title: "المقاس", kind: "text", width: 14, empty: "clear" },
  { key: "piecePrice", title: "سعر القطعة", kind: "money", width: 13, empty: "error" },
  { key: "packPrice", title: "سعر الباكو", kind: "money", width: 13, empty: "error" },
  { key: "cartonPrice", title: "سعر الكرتونة", kind: "money", width: 13, empty: "error" },
  { key: "piecesPerPack", title: "الباكو كام قطعة", kind: "int", width: 15, empty: "error" },
  { key: "packsPerCarton", title: "الكرتونة كام باكو", kind: "int", width: 16, empty: "error" },
  { key: "minPacks", title: "أقل طلب (باكو)", kind: "int", width: 14, empty: "default" },
  { key: "maxPacks", title: "أقصى طلب (باكو)", kind: "int", width: 15, empty: "clear" },
  { key: "visible", title: "ظاهر للتجار", kind: "yesno", width: 12, empty: "default" },
  { key: "outOfStock", title: "خلص من المخزن", kind: "yesno", width: 14, empty: "default" },
  { key: "code", title: "كود المنتج (ما تغيّرهوش)", kind: "text", width: 40, empty: "clear" },
];
const TITLE = Object.fromEntries(COLUMNS.map((c) => [c.key, c.title])) as Record<Field, string>;

type Value = string | number | boolean | null;
type Row = Partial<Record<Field, Value>>;

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const clean = (v: unknown) => String(v ?? "").replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\s+/g, " ").trim();
// So "أقلام" and "اقلام " are the same heading or category.
const norm = (v: unknown) => clean(v).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ًٌٍَُِّْـ]/g, "");
const YES = ["ايوه", "نعم", "اه", "yes", "true", "1"];
const NO = ["لا", "no", "false", "0"];

async function current() {
  const db = await getDb();
  const rows = await db.select({ p: products, categoryName: categories.name }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).orderBy(asc(categories.sortOrder), asc(categories.name), desc(products.updatedAt));
  return rows.map(({ p, categoryName }) => ({
    id: p.id,
    values: {
      categoryName,
      name: p.name,
      size: p.size,
      piecePrice: toPounds(p.piecePrice),
      packPrice: toPounds(p.packPrice),
      cartonPrice: toPounds(p.cartonPrice),
      piecesPerPack: p.piecesPerPack,
      packsPerCarton: p.packsPerCarton,
      minPacks: p.minPacks,
      maxPacks: p.maxPacks,
      visible: p.visible,
      outOfStock: p.outOfStock,
      code: p.id,
    } satisfies Record<Field, Value>,
  }));
}

export async function exportProducts() {
  const list = await current();
  const head = COLUMNS.map((c) => ({ value: c.title, fontWeight: "bold" as const, backgroundColor: "#46206a", textColor: "#ffffff", height: 24 }));
  const cell = (c: (typeof COLUMNS)[number], v: Value) => {
    if (v == null || v === "") return null;
    if (c.kind === "yesno") return { value: v ? "أيوه" : "لا", type: String };
    if (c.kind === "text") return { value: String(v), type: String, ...(c.key === "code" ? { textColor: "#8a8496" } : {}) };
    return { value: Number(v), type: Number, format: c.kind === "money" ? "#,##0.##" : "0" };
  };
  return writeXlsxFile([head, ...list.map((p) => COLUMNS.map((c) => cell(c, p.values[c.key])))], {
    sheet: "المنتجات",
    rightToLeft: true,
    stickyRowsCount: 1,
    columns: COLUMNS.map((c) => ({ width: c.width })),
  }).toBuffer();
}

type Plan = {
  row: number;
  id: string | null;
  name: string;
  categoryName: string;
  input: Omit<z.infer<typeof productCreate>, "categoryId">;
  changes: { field: string; from: Value; to: Value }[];
};
type Problem = { row: number; name: string; message: string };

async function readFile(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw errors.badRequest("ابعت الملف في حقل file.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw errors.badRequest("ابعت الملف في حقل file.");
  if (file.size > MAX_BYTES) throw errors.badRequest("الملف أكبر من 2 ميجا.");
  const buf = Buffer.from(await file.arrayBuffer());
  const token = form.get("token");
  const bad = () => errors.badRequest("الملف لازم يكون Excel بامتداد xlsx. لو عندك xls قديم، افتحه واحفظه xlsx.");
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) throw bad(); // xlsx is a zip file
  try {
    const sheets = await readXlsxFile(buf);
    return { data: (sheets[0]?.data ?? []) as unknown[][], token: typeof token === "string" ? token : null };
  } catch {
    throw bad();
  }
}

function parseCell(kind: Kind, raw: unknown): { value: Value } | { problem: string } {
  if (kind === "text") return { value: clean(raw) };
  if (kind === "yesno") {
    const s = norm(latin(clean(raw)));
    if (YES.includes(s)) return { value: true };
    if (NO.includes(s)) return { value: false };
    return { problem: "اكتب «أيوه» أو «لا»." };
  }
  const n = typeof raw === "number" ? raw : Number(latin(clean(raw)).replace(/[,،٬\s]|ج\.?م\.?/g, "").replace("٫", ".") || NaN);
  if (!Number.isFinite(n)) return { problem: "لازم يكون رقم." };
  // Excel sums can come as 12.300000000000001.
  return { value: Math.round(n * 1e6) / 1e6 };
}

async function makePlan(data: unknown[][]) {
  // The heading row may not be the first one.
  const at = data.slice(0, 10).findIndex((r) => r.some((c) => norm(c) === norm(TITLE.name)));
  if (at < 0) throw errors.badRequest(`مش لاقي عمود «${TITLE.name}». نزّل الملف من هنا وعدّل عليه.`);
  const col = new Map<Field, number>();
  data[at].forEach((h, i) => {
    const c = COLUMNS.find((x) => norm(x.title) === norm(h));
    if (c && !col.has(c.key)) col.set(c.key, i);
  });
  const body = data.slice(at + 1).map((cells, i) => ({ cells, row: at + 2 + i })).filter((r) => r.cells.some((c) => clean(c)));
  if (!body.length) throw errors.badRequest("الملف مفيهوش منتجات.");
  if (body.length > MAX_ROWS) throw errors.badRequest(`أقصى عدد ${MAX_ROWS} منتج في الملف الواحد.`);

  const list = await current();
  const db = await getDb();
  const cats = new Map((await db.select().from(categories)).map((c) => [norm(c.name), c.name]));
  const byId = new Map(list.map((p) => [p.id, p]));
  const keyOf = (n: Value | undefined, size: Value | undefined) => `${norm(n)}|${norm(size)}`;
  const byName = new Map<string, typeof list>();
  for (const p of list) byName.set(keyOf(p.values.name, p.values.size), [...(byName.get(keyOf(p.values.name, p.values.size)) ?? []), p]);

  const plans: Plan[] = [];
  const problems: Problem[] = [];
  const newCats = new Map<string, string>();
  const seen = new Map<string, number>();
  let same = 0;

  for (const { cells, row } of body) {
    const got: Row = {};
    const name = clean(cells[col.get("name")!]);
    const bad = (message: string) => problems.push({ row, name, message });
    const count = problems.length;
    const empty = new Set<Field>();
    for (const c of COLUMNS) {
      const i = col.get(c.key);
      if (i == null) continue;
      if (!clean(cells[i])) {
        empty.add(c.key);
        continue;
      }
      const r = parseCell(c.kind, cells[i]);
      if ("problem" in r) bad(`${c.title}: ${r.problem}`);
      else got[c.key] = r.value;
    }
    if (problems.length > count) continue;

    // Which product is it? By its code, else by the same name and size.
    let old: (typeof list)[number] | undefined;
    if (got.code) {
      old = byId.get(String(got.code).toLowerCase());
      if (!old) {
        bad("كود المنتج مش موجود. لو ده منتج جديد سيب خانة الكود فاضية.");
        continue;
      }
    } else if (name) {
      const matches = byName.get(keyOf(name, got.size)) ?? [];
      if (matches.length > 1) {
        bad("في أكتر من منتج بنفس الاسم والمقاس. نزّل الملف من هنا عشان يبقى معاك الكود.");
        continue;
      }
      old = matches[0];
    }
    const same_ = old?.id ?? `new:${keyOf(name, got.size)}`;
    if (seen.has(same_)) {
      bad(`المنتج ده مكرر. موجود في صف ${seen.get(same_)}.`);
      continue;
    }
    seen.set(same_, row);

    const v: Row = { ...(old?.values ?? { minPacks: 1, visible: true, outOfStock: false, size: null, maxPacks: null }), ...got };
    for (const c of COLUMNS) {
      if (c.key === "code") continue;
      if (empty.has(c.key) && c.empty === "clear") v[c.key] = null;
      if ((empty.has(c.key) && c.empty === "error") || v[c.key] === undefined) bad(`${c.title}: ${col.has(c.key) ? "الخانة فاضية." : "العمود مش موجود في الملف."}`);
    }
    if (problems.length > count) continue;

    // The same rules as the product form.
    const parsed = productCreate.omit({ categoryId: true, imageUrl: true }).safeParse(v);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) bad(`${TITLE[issue.path[0] as Field] ?? ""}: ${issue.message}`);
      continue;
    }
    const input = parsed.data;
    if (input.maxPacks != null && input.maxPacks < input.minPacks) {
      bad(`${TITLE.maxPacks}: لازم ${input.minPacks} أو أكتر.`);
      continue;
    }
    const given = clean(v.categoryName);
    if (given.length > 60) {
      bad(`${TITLE.categoryName}: الاسم طويل.`);
      continue;
    }
    const ck = norm(given);
    const categoryName = cats.get(ck) ?? newCats.get(ck) ?? given;
    if (!cats.has(ck)) newCats.set(ck, categoryName);

    const next: Row = { ...input, categoryName };
    const changes = old
      ? COLUMNS.filter((c) => c.key !== "code" && (old.values[c.key] ?? null) !== (next[c.key] ?? null)).map((c) => ({ field: c.title, from: old.values[c.key], to: next[c.key] ?? null }))
      : [];
    if (old && !changes.length) {
      same++;
      continue;
    }
    plans.push({ row, id: old?.id ?? null, name: input.name, categoryName, input, changes });
  }
  // Categories only used by rows with nothing to save don't need to be made.
  const needed = [...newCats].filter(([k]) => plans.some((p) => norm(p.categoryName) === k)).map(([, n]) => n);
  const token = createHash("sha256").update(JSON.stringify([plans, needed])).digest("hex");
  return { plans, problems, same, newCategories: needed, token };
}

// Checks the file and says exactly what would change.
export async function previewImport(req: Request) {
  const { data } = await readFile(req);
  const { plans, problems, same, newCategories, token } = await makePlan(data);
  const added = plans.filter((p) => !p.id);
  const edited = plans.filter((p) => p.id);
  return {
    token,
    added: added.map((p) => ({ row: p.row, name: p.name, categoryName: p.categoryName, packPrice: p.input.packPrice })),
    edited: edited.map((p) => ({ row: p.row, name: p.name, changes: p.changes })),
    same,
    newCategories,
    problems,
  };
}

// Saves the file he saw in the preview: all of it, or nothing.
export async function applyImport(actorId: string, req: Request) {
  const { data, token } = await readFile(req);
  const plan = await makePlan(data);
  if (plan.problems.length) throw errors.badRequest("في الملف أخطاء. صلّحها وارفعه تاني.");
  if (!plan.plans.length) throw errors.badRequest("مفيش حاجة اتغيرت في الملف.");
  if (token !== plan.token) throw errors.conflict("المنتجات اتغيرت من ساعة ما راجعت الملف. ارفعه تاني وراجعه.");
  const db = await getDb();
  await db.transaction(async (tx) => {
    if (plan.newCategories.length) await tx.insert(categories).values(plan.newCategories.map((name) => ({ name })));
    const names = [...new Set(plan.plans.map((p) => p.categoryName))];
    const ids = new Map((await tx.select().from(categories).where(inArray(categories.name, names))).map((c) => [c.name, c.id]));
    const row = (p: Plan) => ({ ...toRow(p.input), categoryId: ids.get(p.categoryName)! });
    const added = plan.plans.filter((p) => !p.id);
    if (added.length) await tx.insert(products).values(added.map((p) => row(p) as typeof products.$inferInsert));
    for (const p of plan.plans) if (p.id) await tx.update(products).set(row(p)).where(eq(products.id, p.id));
    await audit(tx, actorId, "import", "product", null, {
      newCategories: plan.newCategories,
      added: added.map((p) => p.input),
      edited: plan.plans.filter((p) => p.id).map((p) => ({ id: p.id, name: p.name, changes: p.changes })),
    });
  });
  return { added: plan.plans.filter((p) => !p.id).length, edited: plan.plans.filter((p) => p.id).length };
}
