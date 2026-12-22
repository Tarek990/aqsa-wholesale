"use client";

import { useState } from "react";
import { openPdf, sendPdf } from "@/lib/pdf-client";
import { Icon } from "./icons";

// Open a PDF (to read or print it), or send the file itself.
export function PdfButtons({ path, name, label }: { path: string; name: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const b = "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold whitespace-nowrap disabled:opacity-60";
  return (
    <div className="flex w-full max-w-md gap-2">
      <button type="button" onClick={() => openPdf(path)} className={`${b} bg-soft-2 text-brand hover:bg-line`}>
        <Icon name="file" size={18} />
        {label}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await sendPdf(path, name);
          setBusy(false);
        }}
        className={`${b} border border-line bg-white text-brand hover:bg-soft`}
      >
        <Icon name="share" size={18} />
        {busy ? "بيتجهز…" : "ابعته"}
      </button>
    </div>
  );
}
