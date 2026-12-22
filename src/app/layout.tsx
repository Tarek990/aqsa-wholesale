import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import { Toaster } from "@/components/toaster";
import "./globals.css";

const cairo = Cairo({ variable: "--font-cairo", subsets: ["arabic", "latin"], weight: ["400", "600", "700", "800"] });

export const metadata: Metadata = {
  title: "الأقصى لتجار الجملة",
  description: "سيستم الأقصى لتجار الجملة",
  icons: { icon: "/logo.jpg" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#46206a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
