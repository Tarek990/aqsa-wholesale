import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/states";
import { MerchantShell } from "./shell";

export const metadata: Metadata = { title: "الأقصى — التاجر" };

export default function MerchantLayout({ children }: LayoutProps<"/merchant">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl p-4"><DetailSkeleton /></div>}>
      <MerchantShell>{children}</MerchantShell>
    </Suspense>
  );
}
