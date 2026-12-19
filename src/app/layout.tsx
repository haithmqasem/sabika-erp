import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

export const metadata: Metadata = {
  title: "سبيكة | نظام إدارة الذهب والمجوهرات",
  description: "نظام ERP لمحلات الذهب والمجوهرات",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${arabic.variable} bg-stone-100 font-sans text-stone-900 antialiased`}>{children}</body>
    </html>
  );
}
