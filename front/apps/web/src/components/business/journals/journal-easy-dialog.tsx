import { useTranslations } from "next-intl";
import { PromoDialogHeader } from "@/components/business/pricing/promo-form";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { FailureBox } from "@/components/business/purchases/form-fields";
import type { AccountOption } from "@/lib/business/entries-custody-rows";
import {
  easyHref,
  easyValuesOf,
  type EasyFilters,
  type JournalEasyRow,
} from "@/lib/business/journals-easy";
import { JournalEasyForm } from "./journal-easy-form";

/** "اضافة قيد" (design A24, `?add=1`) or "تعديل قيد" (`?edit=<id>`) over the easy journals list. */
export function JournalEasyDialog({
  filters,
  editing,
  row,
  types,
  accounts,
}: {
  filters: EasyFilters;
  editing: boolean;
  /** Edit: the entry (null when it is not the owner's or is gone). */
  row: JournalEasyRow | null;
  types: readonly string[];
  accounts: AccountOption[];
}) {
  const t = useTranslations("web.business.entriesCustody.journalsEasy.form");
  const closeHref = easyHref(filters);
  return (
    <PromoOverlay closeHref={closeHref} focusId="journal-easy-type" dialog="journal-easy-form">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="journal-easy-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43.75rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <PromoDialogHeader
          titleId="journal-easy-dialog-title"
          title={editing ? t("editTitle") : t("addTitle")}
          subtitle={editing ? t("editBody") : t("addBody")}
          editing={editing}
          closeHref={closeHref}
        />
        {editing && !row ? (
          <div className="p-6">
            <FailureBox title={t("failure.not_found")} />
          </div>
        ) : (
          <JournalEasyForm
            id={row?.id}
            initial={easyValuesOf(row)}
            types={types}
            accounts={accounts}
            back={closeHref}
          />
        )}
      </div>
    </PromoOverlay>
  );
}
