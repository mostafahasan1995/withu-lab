import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { pageMetadata } from "@/components/shell/empty-page";
import { getDashboard } from "@/lib/dashboard/data";

type Props = { params: Promise<{ locale: string }> };

export const generateMetadata = pageMetadata("dashboard");

/** Admin dashboard. Protected by (app)/layout.tsx and src/proxy.ts. */
export default async function DashboardPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const data = await getDashboard(locale);
  return <DashboardView data={data} />;
}
