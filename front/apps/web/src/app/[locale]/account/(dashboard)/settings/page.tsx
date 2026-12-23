import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import { accountRoutes } from "@/lib/account/routes";

type Props = { params: Promise<{ locale: string }> };

/** "اعدادات الحساب" opens its first page. */
export default async function AccountSettingsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}${accountRoutes.personal}`);
}
