import { useTranslations } from "next-intl";
import type { PageKey } from "@/components/shell/nav";

/**
 * Title of a settings page and, under it, the page's name in grey, like the design. The top bar
 * carries the breadcrumb (page › الإعدادات › workspace).
 */
export function SettingsPageHeader({ page }: { page: PageKey }) {
  const t = useTranslations("admin.nav");
  return (
    <header className="flex flex-col gap-3">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(page)}</h1>
      <p className="text-sm text-muted-foreground">{t(page)}</p>
    </header>
  );
}
