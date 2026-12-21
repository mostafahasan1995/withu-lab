import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { CloseIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { FailureBox } from "@/components/business/purchases/form-fields";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { Link } from "@/i18n/navigation";
import {
  lookupHref,
  lookupValuesOf,
  type LookupFilters,
  type LookupKind,
  type LookupRow,
} from "@/lib/business/product-settings";
import { LookupDeleteForm, LookupForm } from "./lookup-form";

/**
 * "اضافة وحدة / فئة / علامة تجارية" (designs 03-05, `?add=1`) or "تعديل …" (06-08,
 * `?edit=<id>`) over the list.
 */
export function LookupDialog({
  kind,
  filters,
  editing,
  row,
}: {
  kind: LookupKind;
  filters: LookupFilters;
  editing: boolean;
  /** Edit: the row (null when it is not the owner's or is gone). */
  row: LookupRow | null;
}) {
  const t = useTranslations(`web.business.productSettings.kinds.${kind}.form`);
  const tf = useTranslations("web.business.productSettings.form.failure");
  const closeHref = lookupHref(kind, filters);
  // Units have two fields side by side (design 03); categories and brands are narrower.
  const width = kind === "units" ? "max-w-[43rem]" : "max-w-[28.25rem]";
  return (
    <PromoOverlay closeHref={closeHref} focusId={`${kind}-name`} dialog={`${kind}-form`}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${kind}-dialog-title`}
        className={cn(
          "relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl",
          width,
        )}
      >
        <PromoDialogHeader
          titleId={`${kind}-dialog-title`}
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        {editing && !row ? (
          <div className="p-6">
            <FailureBox title={tf("not_found")} />
          </div>
        ) : (
          <LookupForm
            kind={kind}
            id={row?.id}
            initial={lookupValuesOf(row)}
            image={row?.image ?? null}
            back={closeHref}
          />
        )}
      </div>
    </PromoOverlay>
  );
}

/** "هل أنت متأكد من حذف …؟" (designs 09-11) over the list, when the URL has `?delete=<id>`. */
export function LookupDeleteDialog({
  kind,
  id,
  filters,
}: {
  kind: LookupKind;
  id: string;
  filters: LookupFilters;
}) {
  const t = useTranslations(`web.business.productSettings.kinds.${kind}.delete`);
  const tc = useTranslations("web.business.productSettings");
  const locale = useLocale();
  const closeHref = lookupHref(kind, filters);
  const cancelId = `${kind}-delete-cancel`;
  return (
    <PromoOverlay closeHref={closeHref} focusId={cancelId} dialog="delete">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${kind}-delete-title`}
        aria-describedby={`${kind}-delete-body`}
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={tc("close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </Link>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg border border-destructive/20",
            tones.danger,
          )}
        >
          <TrashIcon className="size-6" />
        </span>
        <h2 id={`${kind}-delete-title`} className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id={`${kind}-delete-body`} className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <LookupDeleteForm
          kind={kind}
          id={id}
          locale={locale}
          back={closeHref}
          cancelId={cancelId}
        />
      </div>
    </PromoOverlay>
  );
}
