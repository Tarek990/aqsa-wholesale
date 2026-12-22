"use client";

import { toast } from "./toast";

// Small fetch wrapper for the dashboard. Throws ApiClientError with the Arabic message from the server.
export class ApiClientError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

// Tells the server which app this page belongs to, so it uses that app's login.
export function appHeader(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const app = ["admin", "merchant", "store"].find((a) => window.location.pathname === `/${a}` || window.location.pathname.startsWith(`/${a}/`));
  return app ? { "x-aqsa-app": app } : {};
}

const OFFLINE = "مفيش اتصال بالسيرفر. اتأكد من النت.";
const TIMEOUT_MS = 30_000;

function networkError(e: unknown, method: string) {
  if (!(e instanceof DOMException && e.name === "TimeoutError")) return new ApiClientError(0, OFFLINE);
  return new ApiClientError(
    0,
    method === "GET" ? "السيرفر اتأخر في الرد. جرّب تاني." : "السيرفر اتأخر في الرد. حدّث الصفحة واتأكد إن العملية ما تمتش قبل ما تعيدها.",
  );
}

// Every failed action (anything but GET) also shows a toast, so no error passes silently.
// `silent` is for background calls the user didn't ask for.
export async function api<T = unknown>(method: string, path: string, data?: unknown, opts?: { silent?: boolean }): Promise<T> {
  try {
    return await request<T>(method, path, data);
  } catch (e) {
    if (method !== "GET" && !opts?.silent) toast.error((e as Error).message);
    throw e;
  }
}

async function request<T>(method: string, path: string, data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { ...appHeader(), ...(data !== undefined ? { "content-type": "application/json" } : {}) },
      body: data !== undefined ? JSON.stringify(data) : undefined,
      cache: "no-store",
    });
  } catch (e) {
    throw networkError(e, method);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/auth/login")) {
      window.location.href = "/login";
    }
    throw new ApiClientError(res.status, body?.error?.message ?? "حصلت مشكلة.", body?.error?.fields);
  }
  return body?.data as T;
}

export const egp = (n: number | null | undefined) =>
  n == null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;

// Sends a file (multipart) and returns the answer. The page shows the error itself.
export async function sendForm<T>(method: "POST" | "PUT", path: string, form: FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method, body: form, headers: appHeader(), signal: AbortSignal.timeout(TIMEOUT_MS * 2) });
  } catch (e) {
    throw networkError(e, method);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiClientError(res.status, body?.error?.message ?? "الملف ما اترفعش. جرّب تاني.", body?.error?.fields);
  return body.data as T;
}

// "Last action" text for a row, or null when nothing happened after it was created.
export const lastActionAr = (r: { createdAt: string; updatedAt: string }) =>
  Date.parse(r.updatedAt) - Date.parse(r.createdAt) > 60_000 ? `آخر حركة ${timeAgoAr(r.updatedAt)}` : null;

// Uploads one image (already compressed) and returns its id.
export async function uploadImage(blob: Blob): Promise<{ id: string; url: string }> {
  try {
    const res = await sendImage(blob);
    toast.ok("الصورة اترفعت.");
    return res;
  } catch (e) {
    toast.error((e as Error).message);
    throw e;
  }
}

async function sendImage(blob: Blob): Promise<{ id: string; url: string }> {
  const form = new FormData();
  form.append("file", blob, "photo.jpg");
  let res: Response;
  try {
    res = await fetch("/api/uploads", { method: "POST", body: form, headers: appHeader() });
  } catch {
    throw new ApiClientError(0, OFFLINE);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiClientError(res.status, body?.error?.message ?? "الصورة ما اترفعتش.");
  return body.data;
}

export const dateAr = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long" }) : "";
export const timeAgoAr = (d: string | Date) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "دلوقتي";
  if (s < 3600) return `من ${Math.floor(s / 60).toLocaleString("ar-EG-u-nu-latn")} دقيقة`;
  if (s < 86400) return `من ${Math.floor(s / 3600).toLocaleString("ar-EG-u-nu-latn")} ساعة`;
  if (s < 172800) return "امبارح";
  return dateAr(d);
};

// Order numbers and counts without thousands separators: #1004
export const num = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("ar-EG-u-nu-latn", { useGrouping: false }));
