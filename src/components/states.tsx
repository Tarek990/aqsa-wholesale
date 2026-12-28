"use client";

// Loading skeletons and the "couldn't load" box, shared by the three apps.

const Bone = ({ className = "" }: { className?: string }) => <div className={`animate-pulse rounded-lg bg-[#e6e1ec] ${className}`} />;

function Wrap({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-label="جاري التحميل" className={className}>
      {children}
    </div>
  );
}
const times = (n: number) => Array.from({ length: n }, (_, i) => i);

// Order / notification / statement cards.
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Wrap className="flex flex-col gap-3">
      {times(rows).map((i) => (
        <div key={i} className="flex flex-col gap-2.5 rounded-2xl border border-soft-2 bg-white p-3.5">
          <div className="flex justify-between">
            <Bone className="h-4 w-28" />
            <Bone className="h-5 w-16" />
          </div>
          <Bone className="h-3 w-40" />
        </div>
      ))}
    </Wrap>
  );
}

export function ProductGridSkeleton() {
  return (
    <Wrap className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
      {times(6).map((i) => (
        <div key={i} className="flex flex-col gap-2 rounded-2xl border border-soft-2 bg-white p-2.5">
          <Bone className="h-24 w-full rounded-xl" />
          <Bone className="h-4 w-3/4" />
          <Bone className="h-3 w-1/2" />
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </Wrap>
  );
}

// A big coloured card on top, then rows (wallet, account, order details).
export function DetailSkeleton() {
  return (
    <Wrap className="flex flex-col gap-3">
      <Bone className="h-24 w-full rounded-3xl" />
      {times(4).map((i) => (
        <Bone key={i} className="h-16 w-full rounded-2xl" />
      ))}
    </Wrap>
  );
}

// Dashboard tables and dialogs.
export function RowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Wrap className="flex flex-col divide-y divide-soft-2">
      {times(rows).map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <Bone className="h-4 w-1/4" />
          <Bone className="h-4 w-1/6" />
          <Bone className="h-4 w-1/6" />
          <Bone className="ms-auto h-7 w-20" />
        </div>
      ))}
    </Wrap>
  );
}

// Dashboard home: the week, what is waiting, then two lists.
export function HomeSkeleton() {
  return (
    <Wrap className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Bone className="h-90 rounded-3xl" />
      <Bone className="h-90 rounded-2xl" />
      <Bone className="h-72 rounded-2xl" />
      <Bone className="h-72 rounded-2xl" />
    </Wrap>
  );
}

// Shown when something failed to load: the reason and a retry button.
export function LoadError({ message, onRetry, busy }: { message: string; onRetry: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-white px-6 py-8 text-center">
      <p className="text-[15px] font-bold text-red-700">{message}</p>
      <button type="button" onClick={onRetry} disabled={busy} className="h-11 rounded-xl bg-brand px-6 text-sm font-bold text-white">
        {busy ? "بنحاول تاني…" : "حاول تاني"}
      </button>
    </div>
  );
}
