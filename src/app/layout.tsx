import type { Metadata, Viewport } from "next";
import { Cairo, Reem_Kufi } from "next/font/google";
import { Toaster } from "@/components/toaster";
import "./globals.css";

const cairo = Cairo({ variable: "--font-cairo", subsets: ["arabic", "latin"], weight: ["400", "600", "700", "800"] });

// Only for the brand name: a kufi face, close to the lettering on old buildings.
const kufi = Reem_Kufi({ variable: "--font-kufi", subsets: ["arabic", "latin"], weight: ["600"] });

export const metadata: Metadata = {
  title: "الأقصى لتجار الجملة",
  description: "سيستم الأقصى لتجار الجملة",
  icons: { icon: "/logo.jpg", apple: "/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#2a1240", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${kufi.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
