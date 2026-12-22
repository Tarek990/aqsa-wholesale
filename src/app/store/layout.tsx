import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/states";
import { StoreShell } from "./shell";

export const metadata: Metadata = { title: "الأقصى — المخزن" };

export default function StoreLayout({ children }: LayoutProps<"/store">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-xl p-4"><ListSkeleton /></div>}>
      <StoreShell>{children}</StoreShell>
    </Suspense>
  );
}
