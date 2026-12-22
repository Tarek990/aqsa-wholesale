"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { pushState, syncPush, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";
import { toast } from "@/lib/toast";
import { Icon } from "./icons";

// In each app's shell: refreshes this device's subscription in the background.
export function PushSync() {
  useEffect(() => {
    syncPush().catch(() => {});
  }, []);
  return null;
}

const TEXT: Record<PushState, string> = {
  off: "شغّلها على الجهاز ده، وكل جديد هيوصلك حتى والموقع مقفول.",
  on: "شغالة على الجهاز ده. كل جديد هيوصلك حتى والموقع مقفول.",
  blocked: "المتصفح مانع الإشعارات للموقع ده. افتح إعدادات الموقع من المتصفح واسمح بالإشعارات، وبعدين حدّث الصفحة.",
  ios: "على الآيفون: افتح الموقع من Safari، دوس على زرار المشاركة، واختار «إضافة إلى الشاشة الرئيسية». افتحه من الأيقونة الجديدة وشغّل الإشعارات من هنا.",
  unsupported: "المتصفح ده مش بيدعم الإشعارات. افتح الموقع من Chrome.",
};

// Turn phone notifications on or off, and try them.
export function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Known only in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(pushState());
  }, []);
  if (!state) return null;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      // Errors from our server were already shown; the browser's own errors were not.
      if (!(e as { status?: number }).status) toast.error("الإشعارات ما اشتغلتش على المتصفح ده. جرّب من Chrome أو حدّث الصفحة.");
    }
    setState(pushState());
    setBusy(false);
  }
  const on = () =>
    run(async () => {
      if ((await turnOnPush()) === "on") toast.ok("الإشعارات اشتغلت على الجهاز ده.");
    });
  const off = () =>
    run(async () => {
      await turnOffPush();
      toast.ok("الإشعارات اتقفلت على الجهاز ده.");
    });
  const test = () =>
    run(async () => {
      await api("POST", "/api/push/test");
      toast.ok("إشعار التجربة اتبعت.");
    });

  const b = "h-11 rounded-xl px-4 text-sm font-bold disabled:opacity-60";
  return (
    <section aria-label="إشعارات الموبايل" className="mb-3 flex flex-col gap-3 rounded-2xl border border-soft-2 bg-white p-4">
      <div className="flex gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${state === "on" ? "bg-ok-bg text-ok" : "bg-[#ffedb8] text-[#5c4300]"}`}>
          <Icon name="bell" size={22} />
        </span>
        <div className="min-w-0">
          <strong className="text-[15px]">إشعارات الموبايل</strong>
          <p className="text-[13px] leading-relaxed text-muted">{TEXT[state]}</p>
        </div>
      </div>
      {state === "off" && (
        <button onClick={on} disabled={busy} className={`${b} bg-brand text-white`}>
          {busy ? "لحظة…" : "شغّل الإشعارات"}
        </button>
      )}
      {state === "on" && (
        <div className="flex gap-2">
          <button onClick={test} disabled={busy} className={`${b} flex-1 bg-soft-2 text-brand`}>
            {busy ? "لحظة…" : "ابعت إشعار تجربة"}
          </button>
          <button onClick={off} disabled={busy} className={`${b} border border-line bg-white text-ink`}>
            اقفلها
          </button>
        </div>
      )}
    </section>
  );
}
