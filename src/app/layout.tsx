import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { I18nProvider } from "@/i18n/client";
import { dirOf } from "@/i18n";
import { getI18n } from "@/i18n/server";
import "./globals.css";

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t.appName} | ${t.tagline}`, description: t.tagline };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getI18n();
  return (
    <html lang={locale} dir={dirOf(locale)}>
      <body className={`${arabic.variable} bg-stone-100 font-sans text-stone-900 antialiased`}>
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
