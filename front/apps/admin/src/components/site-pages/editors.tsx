"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  deleteSiteItemAction,
  reorderSiteItemsAction,
  saveSiteItemAction,
} from "@/lib/site-pages/actions";
import { sameOrder } from "@/lib/site-pages/form";
import type { ActionResult, ItemValues, SiteItem, SitePage } from "@/lib/site-pages/types";
import { DeleteItemDialog, ItemDialog, type ItemErrors } from "./item-dialogs";
import { HeroCard, InfoCard, SaveBar, usePageForm } from "./page-form";
import { PageHeader } from "./page-header";
import { NS, Toast, useNotice } from "./parts";
import { ItemsToolbar, PolicyItems, type Columns } from "./policy-items";

type Failure = Exclude<ActionResult, { ok: true }>;

/** The text of a failed save: the session, a missing row, the backend's own 400 text, or "try again". */
function useFailureText() {
  const t = useTranslations(`${NS}.notice`);
  return (result: Failure) =>
    result.error === "session"
      ? t("session")
      : result.error === "not_found"
        ? t("notFound")
        : result.error === "invalid"
          ? (result.message ?? t("invalid"))
          : t("failed");
}

type Dialog =
  { type: "add" } | { type: "edit"; item: SiteItem } | { type: "delete"; item: SiteItem };

/**
 * Terms and conditions / privacy policy (designs admin-pages terms.png and privacy.png): the
 * hero (saved with the save bar), then the clauses: search by title, the columns menu, add,
 * expand all, drag to reorder, edit and delete. Clause changes are saved at once.
 */
export function PolicyEditor({ initial }: { initial: SitePage }) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const failureText = useFailureText();
  const { notice, show, clear } = useNotice();
  const [items, setItems] = useState<SiteItem[]>(initial.items);
  const [query, setQuery] = useState("");
  const [columns, setColumns] = useState<Columns>({ number: true, description: true });
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [itemErrors, setItemErrors] = useState<ItemErrors>({});
  const [pending, startTransition] = useTransition();

  const form = usePageForm(
    initial,
    () => show("ok", t("notice.saved")),
    (result) => show("error", result.fieldErrors ? t("notice.checkFields") : failureText(result)),
  );

  const apply = (page: SitePage) => {
    setItems(page.items);
    form.sync(page);
  };

  const closeDialog = () => {
    setDialog(null);
    setItemErrors({});
  };

  const saveItem = (values: ItemValues) => {
    const editing = dialog?.type === "edit" ? dialog.item : null;
    startTransition(async () => {
      const result = await saveSiteItemAction(locale, initial.key, editing?.id ?? null, values);
      if (result.ok) {
        apply(result.page);
        closeDialog();
        show("ok", editing ? t("notice.updated") : t("notice.added"));
      } else if (result.fieldErrors) {
        setItemErrors(result.fieldErrors as ItemErrors);
      } else {
        show("error", failureText(result));
      }
    });
  };

  const deleteItem = (item: SiteItem) =>
    startTransition(async () => {
      const result = await deleteSiteItemAction(locale, initial.key, item.id);
      closeDialog();
      if (result.ok) {
        apply(result.page);
        show("ok", t("notice.deleted"));
      } else {
        show("error", failureText(result));
      }
    });

  const reorder = (next: SiteItem[]) => {
    if (sameOrder(next, items)) return;
    const before = items;
    setItems(next);
    startTransition(async () => {
      const result = await reorderSiteItemsAction(
        locale,
        initial.key,
        next.map((item) => item.id),
      );
      if (result.ok) {
        apply(result.page);
        show("ok", t("notice.reordered"));
      } else {
        setItems(before);
        show("error", failureText(result));
      }
    });
  };

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-site-page={initial.key}>
      <PageHeader
        title={t(`pages.${initial.key}`)}
        description={t(`descriptions.${initial.key}`)}
      />
      <HeroCard form={form} />
      <ItemsToolbar
        query={query}
        onQuery={setQuery}
        columns={columns}
        onColumns={setColumns}
        onAdd={() => setDialog({ type: "add" })}
      />
      <PolicyItems
        page={initial.key === "terms" ? "terms" : "privacy"}
        items={items}
        query={query}
        columns={columns}
        busy={pending}
        onReorder={reorder}
        onEdit={(item) => setDialog({ type: "edit", item })}
        onDelete={(item) => setDialog({ type: "delete", item })}
      />
      <SaveBar form={form} keyName={initial.key} />

      {dialog?.type === "add" || dialog?.type === "edit" ? (
        <ItemDialog
          key={dialog.type === "edit" ? dialog.item.id : "new"}
          item={dialog.type === "edit" ? dialog.item : null}
          pending={pending}
          errors={itemErrors}
          onSubmit={saveItem}
          onClose={closeDialog}
        />
      ) : null}
      {dialog?.type === "delete" ? (
        <DeleteItemDialog
          pending={pending}
          onConfirm={() => deleteItem(dialog.item)}
          onClose={closeDialog}
        />
      ) : null}
      <Toast notice={notice} onDone={clear} />
    </div>
  );
}

/** Contact us (design admin-pages contact-us.jpg): the hero and the contact details, one save bar. */
export function ContactEditor({ initial }: { initial: SitePage }) {
  const t = useTranslations(NS);
  const failureText = useFailureText();
  const { notice, show, clear } = useNotice();
  const form = usePageForm(
    initial,
    () => show("ok", t("notice.saved")),
    (result) => show("error", result.fieldErrors ? t("notice.checkFields") : failureText(result)),
  );
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-site-page={initial.key}>
      <PageHeader title={t("pages.contact")} description={t("descriptions.contact")} />
      <HeroCard form={form} />
      <InfoCard form={form} />
      <SaveBar form={form} keyName={initial.key} />
      <Toast notice={notice} onDone={clear} />
    </div>
  );
}
