"use client";

import { useEffect } from "react";
import { LoadError } from "@/components/states";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6">
      <LoadError message="حصلت مشكلة في الصفحة دي." onRetry={() => retry()} />
    </main>
  );
}
