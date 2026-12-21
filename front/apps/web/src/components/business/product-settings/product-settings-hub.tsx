import { useTranslations } from "next-intl";
import { ArrowEndIcon, type IconComponent } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { LOOKUP_KINDS, lookupPath, type LookupKind } from "@/lib/business/product-settings";
import { BrandsIcon, CategoriesIcon, UnitsIcon } from "./product-settings-icons";

const ICONS: Record<LookupKind, IconComponent> = {
  units: UnitsIcon,
  categories: CategoriesIcon,
  brands: BrandsIcon,
};

/**
 * "اعدادات المنتجات" (design business-product-settings 12): a card per list, in the design's
 * order (units, categories, brands); each card opens its list.
 */
export function ProductSettingsHub() {
  const t = useTranslations("web.business.productSettings");
  return (
    <ul
      aria-label={t("title")}
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      data-hub="product-settings"
    >
      {LOOKUP_KINDS.map((kind) => {
        const Icon = ICONS[kind];
        return (
          <li key={kind}>
            <Link
              href={lookupPath(kind)}
              data-hub-card={kind}
              className="group flex h-full min-h-[8.5rem] flex-col justify-between gap-6 rounded-xl border border-border bg-card p-4 text-card-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-11 items-center justify-center rounded-lg border border-border bg-muted text-primary">
                <Icon className="size-5" />
              </span>
              <span className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-foreground">
                  {t(`kinds.${kind}.title`)}
                </span>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground group-hover:text-primary"
                >
                  <ArrowEndIcon className="size-3.5 rtl:-scale-x-100" />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
