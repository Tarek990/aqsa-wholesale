export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <p className="text-lg font-extrabold">الصفحة دي مش موجودة.</p>
        <a href="/api/auth/home" className="font-bold text-brand underline">
          ارجع للرئيسية
        </a>
      </div>
    </main>
  );
}
