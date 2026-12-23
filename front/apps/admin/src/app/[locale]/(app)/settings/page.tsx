import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { redirect } from "@/lib/redirect";
import { settingsRoutes } from "@/components/shell/nav";

type Props = { params: Promise<{ locale: string }> };

/** "الإعدادات" has no page of its own: it opens its first page, the banners. */
export default async function SettingsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}${settingsRoutes.banners}`);
}
