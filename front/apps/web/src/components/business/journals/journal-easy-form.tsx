"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ChevronDownIcon } from "@/components/business/contracts/contract-icons";
import {
  FailureBox,
  Field,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import type { AccountOption } from "@/lib/business/entries-custody-rows";
import {
  saveJournalEasyAction,
  type EasyFormState,
} from "@/lib/business/journals-easy-actions";
import {
  EASY_FIELDS,
  checkEasy,
  type EasyErrors,
  type EasyField,
  type EasyValues,
} from "@/lib/business/journals-easy";

/**
 * The add / edit easy-journal dialog body (design A24 السهلة), saved with a server action (works
 * without JavaScript). The type picks what kind of transfer it is; the two account selects are the
 * chart of accounts (only postable leaf accounts can be chosen). A field's error clears as soon as
 * its value is valid again.
 */

const NS = "web.business.entriesCustody.journalsEasy.form";
const PREFIX = "journal-easy";

const selectClass = cn(inputClass, "appearance-none pe-9");

export function JournalEasyForm({
  id,
  initial,
  types,
  accounts,
  back,
}: {
  /** Edit: the entry's id. */
  id?: string;
  initial: EasyValues;
  types: readonly string[];
  accounts: AccountOption[];
  back: string;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const [state, action, pending] = useActionState<EasyFormState, FormData>(
    saveJournalEasyAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  const [typed, setTyped] = useState<{ seq: number; values: Partial<EasyValues> }>({
    seq,
    values: {},
  });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkEasy({ ...start, ...changed });
  const errors = Object.fromEntries(
    Object.entries(state.errors ?? {}).filter(([field]) => !(field in changed) || field in live),
  ) as EasyErrors;
  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    const name = target.name as EasyField;
    if (!EASY_FIELDS.includes(name)) return;
    setTyped((prev) => ({
      seq,
      values: { ...(prev.seq === seq ? prev.values : {}), [name]: target.value },
    }));
  };

  const errorOf = (name: EasyField) => (errors[name] ? t(`errors.${errors[name]}`) : null);

  const selectField = (
    name: Extract<EasyField, "type" | "from_account" | "to_account">,
    options: { value: string; label: string; disabled?: boolean }[],
  ) => {
    const { id: inputId, errorId } = fieldIds(PREFIX, name);
    const error = errorOf(name);
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        <div className="relative">
          <select
            id={inputId}
            name={name}
            defaultValue={start[name]}
            {...invalidProps(error, errorId)}
            className={selectClass}
          >
            <option value="">{t(`placeholders.${name}`)}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      </Field>
    );
  };

  const typeOptions = types.map((value) => ({ value, label: t(`types.${value}`) }));
  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: `${"\u00A0\u00A0".repeat(account.depth)}${account.name}${
      account.code ? ` (${account.code})` : ""
    }`,
    disabled: !account.leaf,
  }));

  const amountError = errorOf("amount");
  const dateError = errorOf("date");
  const amountIds = fieldIds(PREFIX, "amount");
  const dateIds = fieldIds(PREFIX, "date");
  const descIds = fieldIds(PREFIX, "description");
  const showFailure = state.error && state.error !== "invalid";

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      data-journal-easy-form={id ? "edit" : "add"}
      className="flex flex-col"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        {showFailure ? (
          <FailureBox title={t(`failure.${state.error}`)} message={state.message} />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {selectField("type", typeOptions)}
          {selectField("from_account", accountOptions)}
          {selectField("to_account", accountOptions)}
          <Field
            id={amountIds.id}
            errorId={amountIds.errorId}
            label={t("fields.amount")}
            error={amountError}
          >
            <div className="relative">
              <input
                id={amountIds.id}
                name="amount"
                type="text"
                inputMode="decimal"
                defaultValue={start.amount}
                placeholder="0.00"
                autoComplete="off"
                dir="ltr"
                {...invalidProps(amountError, amountIds.errorId)}
                className={cn(inputClass, "text-end pe-14")}
              />
              <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                {t("currency")}
              </span>
            </div>
          </Field>
          <Field
            id={dateIds.id}
            errorId={dateIds.errorId}
            label={t("fields.date")}
            error={dateError}
          >
            <input
              id={dateIds.id}
              name="date"
              type="date"
              defaultValue={start.date}
              {...invalidProps(dateError, dateIds.errorId)}
              className={inputClass}
            />
          </Field>
          <Field
            id={descIds.id}
            errorId={descIds.errorId}
            label={t("fields.description")}
            error={null}
            wide
          >
            <textarea
              id={descIds.id}
              name="description"
              rows={3}
              maxLength={1000}
              defaultValue={start.description}
              placeholder={t("placeholders.description")}
              className={cn(inputClass, "h-auto py-2.5")}
            />
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          data-save="journal-easy"
          className="inline-flex h-11 min-w-28 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("saving") : t("save")}
        </button>
        <Link href={back} scroll={false} className={cn(outlineLink, "h-11 px-5")}>
          {t("cancel")}
        </Link>
      </div>
    </form>
  );
}
