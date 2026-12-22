import { Arcade } from "@/components/brand";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-[minmax(26rem,2fr)_3fr]">
      <div className="order-2 grid flex-1 place-items-start justify-items-center px-5 py-8 sm:place-items-center lg:order-none lg:p-12">
        <LoginForm />
      </div>
      <div className="relative h-52 overflow-hidden bg-night sm:h-64 lg:h-auto">
        <Arcade className="absolute inset-x-0 bottom-0 h-full w-full lg:h-[68%]" />
      </div>
    </main>
  );
}
