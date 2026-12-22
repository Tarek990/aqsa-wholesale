import "server-only";
import path from "node:path";
import bidiFactory from "bidi-js";
import { and, eq } from "drizzle-orm";
import PDFDocument from "pdfkit";
import { getDb } from "@/db";
import { merchantProfiles, users } from "@/db/schema";
import { errors } from "@/lib/http";
import { adminOrder, merchantOrder } from "./orders";
import { merchantStatement } from "./payments";
import { getSettings } from "./settings";

// Arabic PDFs: the order invoice and the account statement. Every figure comes from the same
// functions the screens use, so the paper always matches the site.

const FONTS = path.join(process.cwd(), "assets", "fonts");
const fontFile = (set: "arabic" | "latin", bold: boolean) => path.join(FONTS, `cairo-${set}-${bold ? 700 : 400}-normal.ttf`);
const LOGO = path.join(process.cwd(), "public", "icon-192.png");

const INK = "#1f1a2b";
const MUTED = "#625b70";
const BRAND = "#46206a";
const LINE = "#dcd5e6";
const SOFT = "#f6f3f9";
const RED = "#c62828";
const OK = "#0f6b63";

const PAGE = { width: 595.28, height: 841.89, margin: 40 };
const RIGHT = PAGE.width - PAGE.margin;
const LEFT = PAGE.margin;
const BOTTOM = PAGE.height - 60;

const bidi = bidiFactory();
const isArabic = (c: string) => /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(c);
const money = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;
const day = (d: Date | null) => (d ? new Date(d).toLocaleDateString("en-GB", { timeZone: "Africa/Cairo" }) : "");
const UNIT = { piece: "قطعة", pack: "باكو", carton: "كرتونة" } as const;

type Seg = { text: string; arabic: boolean; rtl: boolean; space: boolean };
type TextOpts = { size?: number; bold?: boolean; color?: string };
type Cell = { text: string; bold?: boolean; color?: string };
type Column = { title: string; width: number };

class ArabicPdf {
  doc = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, font: fontFile("latin", false) });
  y = PAGE.margin;
  private done: Promise<Buffer>;

  constructor(title: string) {
    this.doc.info.Title = title;
    for (const set of ["arabic", "latin"] as const) for (const b of [false, true]) this.doc.registerFont(`${set}${b}`, fontFile(set, b));
    const chunks: Buffer[] = [];
    this.done = new Promise((resolve, reject) => {
      this.doc.on("data", (c: Buffer) => chunks.push(c));
      this.doc.on("end", () => resolve(Buffer.concat(chunks)));
      this.doc.on("error", reject);
    });
  }

  private font(arabic: boolean, o: TextOpts) {
    return this.doc.font(`${arabic ? "arabic" : "latin"}${!!o.bold}`).fontSize(o.size ?? 10);
  }

  // Pieces of one line in the order they are drawn, left to right. Letters are joined by the font itself.
  private segments(line: string): Seg[] {
    const { levels } = bidi.getEmbeddingLevels(line, "rtl");
    const parts: (Seg & { level: number })[] = [];
    [...line].reduce((i, c) => {
      const level = levels[i];
      const space = c === " ";
      const arabic = isArabic(c);
      const last = parts.at(-1);
      if (last && !space && !last.space && last.level === level && last.arabic === arabic) last.text += c;
      else parts.push({ text: c, arabic, rtl: level % 2 === 1, space, level });
      return i + c.length;
    }, 0);
    // Standard bidi reordering, on whole pieces.
    const max = Math.max(0, ...parts.map((p) => p.level));
    for (let lv = max; lv >= 1; lv--)
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].level < lv) continue;
        let j = i;
        while (j + 1 < parts.length && parts[j + 1].level >= lv) j++;
        parts.splice(i, j - i + 1, ...parts.slice(i, j + 1).reverse());
        i = j;
      }
    return parts.map((p) => (p.rtl && !p.arabic && !p.space ? { ...p, text: [...p.text].reverse().map((c) => bidi.getMirroredCharacter(c) ?? c).join("") } : p));
  }

  private clean(s: string) {
    // Arabic digits become Latin ones, like everywhere else in the system.
    const latin = s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660));
    return latin.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\s+/g, " ").trim();
  }

  // Widths grow with the size, so each piece is measured once. Long statements repeat the same words a lot.
  private widths = new Map<string, number>();
  private segWidth(s: Seg, o: TextOpts) {
    const key = `${s.arabic}${!!o.bold}${s.text}`;
    let w = this.widths.get(key);
    if (w === undefined) this.widths.set(key, (w = this.font(s.arabic, { ...o, size: 10 }).widthOfString(s.text)));
    return (w * (o.size ?? 10)) / 10;
  }

  width(text: string, o: TextOpts = {}) {
    return this.segments(this.clean(text)).reduce((a, s) => a + this.segWidth(s, o), 0);
  }

  // One line. `align` is where x is: the right edge, the left edge or the middle.
  text(text: string, x: number, y: number, o: TextOpts & { align?: "right" | "left" | "center" } = {}) {
    const segs = this.segments(this.clean(text)).map((s) => ({ s, w: this.segWidth(s, o) }));
    const total = segs.reduce((a, b) => a + b.w, 0);
    let at = o.align === "left" ? x : o.align === "center" ? x - total / 2 : x - total;
    for (const { s, w } of segs) {
      if (!s.space) this.font(s.arabic, o).fillColor(o.color ?? INK).text(s.text, at, y, { lineBreak: false });
      at += w;
    }
  }

  // Breaks a long text into lines that fit, also inside a word that is too long by itself.
  wrap(text: string, width: number, o: TextOpts = {}) {
    const lines: string[] = [];
    let cur = "";
    for (const word of this.clean(text).split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (this.width(next, o) <= width) {
        cur = next;
        continue;
      }
      if (cur) lines.push(cur);
      cur = "";
      for (const c of word) {
        if (cur && this.width(cur + c, o) > width) {
          lines.push(cur);
          cur = "";
        }
        cur += c;
      }
    }
    if (cur || !lines.length) lines.push(cur);
    return lines;
  }

  need(height: number) {
    if (this.y + height <= BOTTOM) return false;
    this.doc.addPage({ size: "A4", margin: 0 });
    this.y = PAGE.margin;
    return true;
  }

  header(company: string, phone: string, title: string, sub: string) {
    this.doc.image(LOGO, RIGHT - 52, this.y, { width: 52 });
    this.text(company, RIGHT - 64, this.y + 2, { size: 16, bold: true, color: BRAND });
    if (phone) this.text(`تليفون: ${phone}`, RIGHT - 64, this.y + 29, { size: 10, color: MUTED });
    this.text(title, LEFT, this.y + 2, { size: 16, bold: true, align: "left" });
    this.text(sub, LEFT, this.y + 29, { size: 10, color: MUTED, align: "left" });
    this.y += 66;
    this.doc.moveTo(LEFT, this.y).lineTo(RIGHT, this.y).lineWidth(1.5).strokeColor(BRAND).stroke();
    this.y += 14;
  }

  // "label: value" lines; long values wrap.
  facts(rows: [string, string | null | undefined][]) {
    for (const [label, value] of rows) {
      if (!value) continue;
      const lines = this.wrap(value, 400, { bold: true });
      this.text(label, RIGHT, this.y, { color: MUTED });
      for (const l of lines) {
        this.text(l, RIGHT - 80, this.y, { bold: true });
        this.y += 18;
      }
    }
    this.y += 10;
  }

  // Columns are listed from right to left. The first one wraps, the others are one line.
  table(cols: Column[], rows: Cell[][]) {
    const edges: number[] = [];
    cols.reduce((x, c) => (edges.push(x), x - c.width), RIGHT);
    const head = () => {
      this.doc.rect(LEFT, this.y, RIGHT - LEFT, 26).fill(BRAND);
      cols.forEach((c, i) => this.text(c.title, edges[i] - 6, this.y + 4, { size: 9.5, bold: true, color: "#ffffff" }));
      this.y += 26;
    };
    this.need(70);
    head();
    rows.forEach((row, n) => {
      const first = this.wrap(row[0].text, cols[0].width - 12, { size: 9.5, bold: row[0].bold });
      const h = first.length * 16 + 10;
      if (this.need(h)) head();
      if (n % 2) this.doc.rect(LEFT, this.y, RIGHT - LEFT, h).fill(SOFT);
      first.forEach((l, i) => this.text(l, edges[0] - 6, this.y + 4 + i * 16, { size: 9.5, bold: row[0].bold, color: row[0].color }));
      row.slice(1).forEach((c, i) => {
        // Very large amounts get a smaller size instead of running into the next column.
        let size = 9.5;
        while (size > 5 && this.width(c.text, { size, bold: c.bold }) > cols[i + 1].width - 8) size -= 0.5;
        this.text(c.text, edges[i + 1] - 6, this.y + 4, { size, bold: c.bold, color: c.color });
      });
      this.y += h;
      this.doc.moveTo(LEFT, this.y).lineTo(RIGHT, this.y).lineWidth(0.5).strokeColor(LINE).stroke();
    });
    this.y += 14;
  }

  // Totals, on the left under the amounts.
  totals(rows: { label: string; value: string; color?: string; big?: boolean }[]) {
    this.need(rows.reduce((a, r) => a + (r.big ? 30 : 20), 10));
    const right = LEFT + 270;
    for (const r of rows) {
      if (r.big) {
        this.doc.rect(LEFT, this.y, 270, 28).fill(SOFT);
        this.text(r.label, right - 8, this.y + 3, { size: 12, bold: true, color: r.color });
        this.text(r.value, LEFT + 8, this.y + 3, { size: 12, bold: true, color: r.color ?? BRAND, align: "left" });
        this.y += 32;
      } else {
        this.text(r.label, right - 8, this.y, { color: r.color ?? MUTED });
        this.text(r.value, LEFT + 8, this.y, { bold: true, color: r.color, align: "left" });
        this.y += 20;
      }
    }
    this.y += 10;
  }

  note(text: string) {
    for (const l of this.wrap(text, RIGHT - LEFT, { size: 9.5 })) {
      this.need(18);
      this.text(l, RIGHT, this.y, { size: 9.5, color: MUTED });
      this.y += 17;
    }
  }

  async finish() {
    const { count } = this.doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      this.doc.switchToPage(i);
      this.text(`اتطبع يوم ${day(new Date())}`, RIGHT, PAGE.height - 38, { size: 8.5, color: MUTED });
      this.text(`صفحة ${i + 1} من ${count}`, LEFT, PAGE.height - 38, { size: 8.5, color: MUTED, align: "left" });
    }
    this.doc.end();
    return this.done;
  }
}

async function party(merchantId: string) {
  const db = await getDb();
  const [m] = await db
    .select({ name: users.name, phone: users.phone, shopName: merchantProfiles.shopName, address: merchantProfiles.address })
    .from(users)
    .leftJoin(merchantProfiles, eq(merchantProfiles.userId, users.id))
    .where(and(eq(users.id, merchantId), eq(users.role, "merchant")));
  if (!m) throw errors.notFound("التاجر");
  const s = await getSettings();
  return { m, company: String(s.companyName || "الأقصى"), phone: String(s.supportPhone ?? "") };
}

const merchantFacts = (m: { name: string; phone: string; shopName: string | null; address: string | null }): [string, string | null][] => [
  ["التاجر", m.name],
  ["المحل", m.shopName],
  ["الموبايل", m.phone],
  ["العنوان", m.address],
];

export async function invoicePdf(merchantId: string, orderId: string) {
  const o = await merchantOrder(merchantId, orderId);
  if (o.status !== "prepared") throw errors.conflict("الفاتورة بتطلع بعد ما الأوردر يتجهز.");
  const { m, company, phone } = await party(merchantId);
  const pdf = new ArabicPdf(`Invoice ${o.number}`);
  pdf.header(company, phone, `فاتورة أوردر #${o.number}`, `تاريخ التجهيز: ${day(o.preparedAt)}`);
  pdf.facts(merchantFacts(m));
  const lines = o.lines.filter((l) => (l.qtyPrepared ?? 0) > 0);
  pdf.table(
    [
      { title: "الصنف", width: 175 },
      { title: "الكمية", width: 75 },
      { title: "سعر الوحدة", width: 78 },
      { title: "الخصم", width: 42 },
      { title: "بعد الخصم", width: 70 },
      { title: "الإجمالي", width: 75.28 },
    ],
    lines.map((l) => [
      { text: l.size ? `${l.productName} (${l.size})` : l.productName, bold: true },
      { text: `${(l.qtyPrepared ?? 0).toLocaleString("en-US")} ${UNIT[l.unit]}` },
      { text: money(l.price) },
      { text: l.discountPct > 0 ? `${l.discountPct}%` : "0", color: l.discountPct > 0 ? RED : MUTED },
      { text: money(l.net) },
      { text: money(l.total), bold: true },
    ]),
  );
  // Summed in piasters, so there are no floating point leftovers.
  const p = (n: number) => Math.round(n * 100);
  const before = lines.reduce((a, l) => a + p(l.price) * (l.qtyPrepared ?? 0), 0);
  const after = lines.reduce((a, l) => a + p(l.total), 0);
  pdf.totals([
    { label: "الإجمالي قبل الخصم", value: money(before / 100) },
    ...(before > after ? [{ label: "الخصم", value: `- ${money((before - after) / 100)}`, color: RED }] : []),
    ...(o.extraDiscount > 0 ? [{ label: "خصم إضافي", value: `- ${money(o.extraDiscount)}`, color: RED }] : []),
    { label: "قيمة الفاتورة", value: money(o.finalTotal ?? 0), big: true },
    { label: "اتدفع منها", value: money(o.paid), color: OK },
    { label: "الباقي منها", value: money(o.remaining ?? 0) },
  ]);
  if (o.correctedAt) pdf.note(`الفاتورة اتعدّلت يوم ${day(o.correctedAt)}. السبب: ${o.correctionReason ?? ""}`);
  return { name: `invoice-${o.number}.pdf`, bytes: await pdf.finish() };
}

export async function adminInvoicePdf(orderId: string) {
  return invoicePdf((await adminOrder(orderId)).merchantId, orderId);
}

export async function statementPdf(merchantId: string) {
  const { m, company, phone } = await party(merchantId);
  const s = await merchantStatement(merchantId);
  // The balance after each move is counted from the oldest, then shown latest first like the site.
  let running = 0;
  const moves = s.moves
    .filter((x) => x.type === "order" || x.status === "approved")
    .sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))
    .map((x) => {
      running += (x.type === "order" ? 1 : -1) * Math.round(x.amount * 100);
      return { ...x, after: running / 100 };
    })
    .reverse();
  const owed = (n: number) => (n < 0 ? `ليه ${money(-n)}` : money(n));
  const pdf = new ArabicPdf("Account statement");
  pdf.header(company, phone, "كشف حساب", `لحد يوم ${day(new Date())}`);
  pdf.facts(merchantFacts(m));
  if (moves.length)
    pdf.table(
      [
        { title: "الحركة", width: 160 },
        { title: "التاريخ", width: 80 },
        { title: "عليه", width: 90 },
        { title: "دفع", width: 90 },
        { title: "الباقي بعدها", width: 95.28 },
      ],
      moves.map((x) => [
        { text: x.label, bold: true },
        { text: day(x.at) },
        { text: x.type === "order" ? money(x.amount) : "" },
        { text: x.type === "payment" ? money(x.amount) : "", color: OK },
        { text: owed(x.after), bold: true },
      ]),
    );
  else pdf.note("لسه مفيش حركات على الحساب.");
  pdf.totals([
    { label: "إجمالي المطلوب", value: money(s.due) },
    { label: "إجمالي المدفوع", value: money(s.paid), color: OK },
    s.balance < 0 ? { label: "ليه عند الشركة", value: money(-s.balance), big: true } : { label: "الباقي عليه", value: money(s.balance), big: true },
  ]);
  if (s.pending > 0) pdf.note(`فيه دفعات بـ ${money(s.pending)} لسه مستنية المراجعة، ومش محسوبة في الباقي.`);
  return { name: `statement-${day(new Date()).replaceAll("/", "-")}.pdf`, bytes: await pdf.finish() };
}

export const pdfResponse = (f: { name: string; bytes: Buffer }) =>
  new Response(new Uint8Array(f.bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${f.name}"`, "Cache-Control": "private, no-store" },
  });
