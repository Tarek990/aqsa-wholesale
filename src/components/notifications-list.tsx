"use client";

import Link from "next/link";
import { useEffect } from "react";
import { api, timeAgoAr } from "@/lib/api-client";
import { useData } from "@/lib/use-data";
import { EmptyState } from "./empty-state";
import { PushCard } from "./push-card";
import { ListSkeleton, LoadError } from "./states";

type N = { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string };

export function NotificationsList(p: { onRead?: () => void; dot?: string }) {
  return (
    <>
      <PushCard />
      <List {...p} />
    </>
  );
}

// Shows my notifications and marks them read once seen.
function List({ onRead, dot = "#5e2b8c" }: { onRead?: () => void; dot?: string }) {
  const { data, error, loading, reload } = useData<{ unread: number; items: N[] }>("/api/notifications");
  useEffect(() => {
    if (data && data.unread > 0) api("POST", "/api/notifications", undefined, { silent: true }).then(() => onRead?.(), () => {});
  }, [data, onRead]);
  if (error) return <LoadError message={error} onRetry={reload} busy={loading} />;
  if (!data) return <ListSkeleton />;
  if (!data.items.length) return <EmptyState art="bell" title="مفيش إشعارات لسه">أي جديد على حسابك هيظهر هنا.</EmptyState>;
  return (
    <div className="flex flex-col gap-2.5">
      {data.items.map((n) => {
        const inner = (
          <>
            <span className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: n.readAt ? "#dcd5e6" : dot }} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <strong className="text-sm">{n.title}</strong>
              <span className="text-[13px] leading-relaxed text-[#4a4356]">{n.body}</span>
              <span className="text-xs text-muted">{timeAgoAr(n.createdAt)}</span>
            </div>
          </>
        );
        const cls = "flex gap-3 rounded-2xl border border-soft-2 bg-white p-3.5 text-right";
        return n.link ? (
          <Link key={n.id} href={n.link} className={cls}>
            {inner}
          </Link>
        ) : (
          <div key={n.id} className={cls}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
