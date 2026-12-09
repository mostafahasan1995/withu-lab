import "../globals.css";
import { directionOf, isLocale } from "@withu/i18n";
import { themeConfig } from "@withu/theme/config";
import { fontVariables } from "@withu/theme/fonts";
import { cn } from "@withu/ui";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { htmlAttributesOf, readPreferences } from "@/lib/preferences";

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "admin.meta" });
  return {
    title: { default: t("title"), template: `%s · ${t("title")}` },
    robots: { index: false, follow: false },
    icons: { icon: themeConfig.favicon },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: themeConfig.themeColor.light },
    { media: "(prefers-color-scheme: dark)", color: themeConfig.themeColor.dark },
  ],
};

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  // Render per request: the CSP nonce is new on every request.
  await connection();
  setRequestLocale(locale);
  // Theme and accent of the preferences drawer, rendered on the server: no flash on reload.
  const { dark, accent } = htmlAttributesOf(readPreferences(await cookies()));

  return (
    <html
      lang={locale}
      dir={directionOf(locale)}
      className={cn(fontVariables, dark && "dark")}
      data-accent={accent}
    >
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
