import { useTranslations } from "next-intl";
import type { PageKey } from "@/components/shell/nav";

/**
 * Title of a settings page and, under it, a short line on what the page holds (QA A4: the
 * design repeated the title). The top bar carries the breadcrumb (page › الإعدادات › workspace).
 */
export function SettingsPageHeader({
  page,
}: {
  page: Extract<PageKey, "banners" | "footer" | "contactMessages">;
}) {
  const t = useTranslations("admin");
  return (
    <header className="flex flex-col gap-3">
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{t(`nav.${page}`)}</h1>
      <p className="text-sm text-muted-foreground">{t(`settings.descriptions.${page}`)}</p>
    </header>
  );
}
