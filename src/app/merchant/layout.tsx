import type { Metadata } from "next";
import { Suspense } from "react";
import { MerchantShell } from "./shell";

export const metadata: Metadata = { title: "الأقصى — التاجر" };

export default function MerchantLayout({ children }: LayoutProps<"/merchant">) {
  return (
    <Suspense fallback={null}>
      <MerchantShell>{children}</MerchantShell>
    </Suspense>
  );
}
