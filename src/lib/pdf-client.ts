"use client";

import { ApiClientError, appHeader } from "./api-client";
import { toast } from "./toast";

export const openPdf = (path: string) => void window.open(path, "_blank");

// Sends the PDF itself through WhatsApp, email... Computers that can't share files download it instead.
export async function sendPdf(path: string, name: string) {
  try {
    const res = await fetch(path, { headers: appHeader(), cache: "no-store" });
    if (!res.ok) throw new ApiClientError(res.status, (await res.json().catch(() => null))?.error?.message ?? "الملف ما اتعملش. جرّب تاني.");
    const file = new File([await res.blob()], `${name}.pdf`, { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file], title: name });
      } catch (e) {
        if ((e as Error).name === "AbortError") return; // he closed the share window
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast.ok("الملف نزل على جهازك. ابعته من أي برنامج.");
  } catch (e) {
    toast.error(e instanceof ApiClientError ? e.message : "الملف ما نزلش. اتأكد من النت وجرّب تاني.");
  }
}
