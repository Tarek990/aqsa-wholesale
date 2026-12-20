import type { Metadata } from "next";
import { Suspense } from "react";
import { StoreShell } from "./shell";

export const metadata: Metadata = { title: "الأقصى — المخزن" };

export default function StoreLayout({ children }: LayoutProps<"/store">) {
  return (
    <Suspense fallback={null}>
      <StoreShell>{children}</StoreShell>
    </Suspense>
  );
}
