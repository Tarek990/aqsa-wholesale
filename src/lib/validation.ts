import { z } from "zod";

// Egyptian mobile: 01 + 9 digits. Arabic digits are accepted and converted.
const toLatinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

// Spaces and invisible characters (phone keyboards often add direction marks to Arabic text).
// They are removed from phone numbers and passwords, so a stray space never makes a login fail.
export const stripSpaces = (s: string) => s.replace(/[\s\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");

export const phone = z
  .string()
  .transform((s) => stripSpaces(toLatinDigits(s)).replace(/-/g, ""))
  .pipe(z.string().regex(/^01[0125]\d{8}$/, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01."));

export const password = z
  .string()
  .transform(stripSpaces)
  .pipe(z.string().min(6, "الباسورد لازم يكون 6 حروف على الأقل.").max(100));

export const name = z.string().trim().min(2, "الاسم قصير أوي.").max(100);

export const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

// Percent 0–100.
export const percent = z.number().min(0, "النسبة من 0 لـ 100.").max(100, "النسبة من 0 لـ 100.");

// Money in pounds, up to 2 decimals.
export const money = z
  .number()
  .min(0, "المبلغ ما ينفعش يكون سالب.")
  .max(100_000_000, "أقصى مبلغ 100 مليون جنيه.")
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "أقصى حاجة قرشين بعد العلامة.");

export const uuid = z.string().uuid("رقم تعريفي غلط.");
