"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { TrashIcon } from "@/components/business/contracts/contract-icons";
import { PlusIcon } from "@/components/business/icons";
import { outlineLink } from "@/components/business/properties/parts";
import { Link } from "@/i18n/navigation";
import { ecRoutes } from "@/lib/business/entries-custody";
import type { AccountOption, CostCenterOption } from "@/lib/business/entries-custody-rows";
import { saveJournalAction } from "@/lib/business/journal-actions";
import {
  emptyJournalLine,
  formatHalalas,
  JOURNAL_FILE_ACCEPT,
  JOURNAL_MAX_LINES,
  journalTotals,
  newJournalValues,
  type JournalFieldError,
  type JournalFormState,
  type JournalLineValues,
  type JournalValues,
} from "@/lib/business/journal-form";
import { AttachIcon } from "./entries-icons";

const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const cellField =
  "h-10 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";
const headCell = "px-2 py-3 text-center text-xs font-medium text-muted-foreground";

type Props = {
  accounts: AccountOption[];
  costCenters: CostCenterOption[];
};

function ErrorText({ id, error }: { id: string; error: JournalFieldError | undefined }) {
  const t = useTranslations("web.business.entriesCustody.common.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

/** What went wrong with the last save (field errors show next to their fields). */
function Failure({ state }: { state: JournalFormState }) {
  const t = useTranslations("web.business.entriesCustody.common.formErrors");
  const ref = useRef<HTMLDivElement>(null);
  const visible = Boolean(state.error) && !(state.error === "backend" && !state.message);
  useEffect(() => {
    if (visible) ref.current?.focus();
  }, [visible, state.seq]);
  if (!visible || !state.error) return null;
  const key = state.error === "photos" ? "backend" : state.error;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-form-error={state.error}
      className="flex flex-col gap-1 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive focus-visible:outline-none"
    >
      <p className="font-bold">{t(key)}</p>
      {state.message ? <p className="whitespace-pre-line">{state.message}</p> : null}
    </div>
  );
}

/**
 * The add manual entry form (design business-journal-entries 01): description, date and an
 * attachment, then the lines (account, debit, credit, cost center, comment) with their totals,
 * "add more" and a trash button per line. Saved with a server action (works without
 * JavaScript, with the three lines of the design); on success the list comes back with a
 * notice. After an error the form is drawn again with the sent values.
 */
export function JournalForm({ accounts, costCenters }: Props) {
  const [state, action, pending] = useActionState<JournalFormState, FormData>(
    saveJournalAction,
    {},
  );
  return (
    <JournalFormBody
      key={state.seq ?? 0}
      state={state}
      action={action}
      pending={pending}
      start={state.values ?? newJournalValues()}
      accounts={accounts}
      costCenters={costCenters}
    />
  );
}

let nextKey = 0;
const keyed = (line: JournalLineValues) => ({ key: `line-${nextKey++}`, line });

function JournalFormBody({
  state,
  action,
  pending,
  start,
  accounts,
  costCenters,
}: Props & {
  state: JournalFormState;
  action: (form: FormData) => void;
  pending: boolean;
  start: JournalValues;
}) {
  const t = useTranslations("web.business.entriesCustody");
  const locale = useLocale();
  const [lines, setLines] = useState(() =>
    (start.lines.length ? start.lines : [emptyJournalLine()]).map(keyed),
  );
  const [fileName, setFileName] = useState("");
  const errors = state.fieldErrors ?? {};
  const totals = journalTotals(lines.map((entry) => entry.line));

  const setLine = (key: string, field: keyof JournalLineValues, value: string) =>
    setLines((current) =>
      current.map((entry) =>
        entry.key === key ? { key, line: { ...entry.line, [field]: value } } : entry,
      ),
    );
  const described = (name: string) =>
    errors[name] ? { "aria-invalid": true as const, "aria-describedby": `je-${name}-error` } : {};

  return (
    <form action={action} className="flex flex-col gap-6" data-journal-form noValidate>
      <input type="hidden" name="locale" value={locale} />
      <Failure state={state} />

      <section
        aria-labelledby="je-details-title"
        className="rounded-xl border border-border bg-card text-card-foreground shadow-sm"
      >
        <div className="flex flex-col gap-5 p-5 lg:p-6">
          <h2 id="je-details-title" className="text-base font-bold text-foreground">
            {t("journalEntries.form.details")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2" data-field="description">
              <label htmlFor="je-description" className={labelClass}>
                {t("journalEntries.form.description")}
              </label>
              <input
                id="je-description"
                name="description"
                type="text"
                maxLength={5000}
                defaultValue={start.description}
                placeholder={t("journalEntries.form.description")}
                className={fieldClass}
                {...described("description")}
              />
              <ErrorText id="je-description-error" error={errors.description} />
            </div>
            <div className="flex min-w-0 flex-col gap-2" data-field="date">
              <label htmlFor="je-date" className={labelClass}>
                {t("journalEntries.form.date")}
              </label>
              <input
                id="je-date"
                name="date"
                type="date"
                required
                defaultValue={start.date}
                placeholder={t("journalEntries.form.datePlaceholder")}
                className={fieldClass}
                {...described("date")}
              />
              <ErrorText id="je-date-error" error={errors.date} />
            </div>
          </div>
        </div>

        <div
          className="flex flex-col gap-2 border-t border-border px-5 py-4 lg:px-6"
          data-field="file"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className={labelClass} id="je-file-label">
              {t("journalEntries.form.attachments")}
            </span>
            <label
              htmlFor="je-file"
              className={cn(outlineLink, "cursor-pointer text-primary has-focus-visible:ring-2")}
            >
              <AttachIcon className="size-4" />
              {t("common.chooseFile")}
            </label>
            <input
              id="je-file"
              name="file"
              type="file"
              accept={JOURNAL_FILE_ACCEPT}
              aria-labelledby="je-file-label"
              className="sr-only"
              onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? "")}
              {...described("file")}
            />
            <span className="truncate text-xs text-muted-foreground" data-file-name>
              {fileName || t("common.noFile")}
            </span>
          </div>
          <ErrorText id="je-file-error" error={errors.file} />
        </div>

        <div className="flex flex-col gap-4 border-t border-border p-5 lg:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-foreground">
              {t("journalEntries.form.lines")}
            </h2>
            <span className="text-xs text-muted-foreground" data-lines-count>
              {t("journalEntries.form.linesCount", { count: lines.length })}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] border-collapse" data-lines-table>
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className={cn(headCell, "w-[22%]")}>
                    {t("journalEntries.form.account")}
                  </th>
                  <th scope="col" className={cn(headCell, "w-[18%]")}>
                    {t("journalEntries.form.debit")}
                  </th>
                  <th scope="col" className={cn(headCell, "w-[18%]")}>
                    {t("journalEntries.form.credit")}
                  </th>
                  <th scope="col" className={cn(headCell, "w-[18%]")}>
                    {t("journalEntries.form.costCenter")}
                  </th>
                  <th scope="col" className={headCell}>
                    {t("journalEntries.form.comment")}
                  </th>
                  <th scope="col" className="w-12">
                    <span className="sr-only">{t("common.columns.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lines.map(({ key, line }, index) => {
                  const name = (field: string) => `lines.${index}.${field}`;
                  const label = (field: string) =>
                    `${t(`journalEntries.form.${field}` as never)} - ${t("journalEntries.form.line", { line: index + 1 })}`;
                  return (
                    <tr key={key} data-line={index} className="border-b border-border align-top">
                      <td className="px-2 py-2">
                        <select
                          name="account"
                          aria-label={label("account")}
                          value={line.account}
                          onChange={(event) => setLine(key, "account", event.target.value)}
                          className={cellField}
                          {...described(name("account"))}
                        >
                          <option value="">{t("common.choose")}</option>
                          {accounts.map((account) => (
                            <option
                              key={account.id}
                              value={account.id}
                              disabled={!account.leaf}
                              data-leaf={account.leaf ? "true" : "false"}
                            >
                              {`${"  ".repeat(account.depth)}${account.code ? `${account.code} - ` : ""}${account.name}`}
                            </option>
                          ))}
                        </select>
                        <ErrorText
                          id={`je-${name("account")}-error`}
                          error={errors[name("account")]}
                        />
                      </td>
                      {(["debit", "credit"] as const).map((field) => (
                        <td key={field} className="px-2 py-2">
                          <input
                            name={field}
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            aria-label={label(field)}
                            placeholder="0.00"
                            value={line[field]}
                            onChange={(event) => setLine(key, field, event.target.value)}
                            className={cn(cellField, "text-center")}
                            {...described(name(field))}
                          />
                          <ErrorText id={`je-${name(field)}-error`} error={errors[name(field)]} />
                        </td>
                      ))}
                      <td className="px-2 py-2">
                        <select
                          name="costCenter"
                          aria-label={label("costCenter")}
                          value={line.costCenter}
                          onChange={(event) => setLine(key, "costCenter", event.target.value)}
                          className={cellField}
                          {...described(name("costCenter"))}
                        >
                          <option value="">{t("common.choose")}</option>
                          {costCenters.map((center) => (
                            <option key={center.id} value={center.id}>
                              {center.code ? `${center.code} - ${center.name}` : center.name}
                            </option>
                          ))}
                        </select>
                        <ErrorText
                          id={`je-${name("costCenter")}-error`}
                          error={errors[name("costCenter")]}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          name="comment"
                          type="text"
                          maxLength={1000}
                          aria-label={label("comment")}
                          placeholder={t("journalEntries.form.comment")}
                          value={line.comment}
                          onChange={(event) => setLine(key, "comment", event.target.value)}
                          className={cellField}
                          {...described(name("comment"))}
                        />
                        <ErrorText
                          id={`je-${name("comment")}-error`}
                          error={errors[name("comment")]}
                        />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <button
                          type="button"
                          data-remove-line={index}
                          aria-label={t("journalEntries.form.removeLine", { line: index + 1 })}
                          disabled={lines.length <= 1}
                          onClick={() =>
                            setLines((current) => current.filter((entry) => entry.key !== key))
                          }
                          className="inline-flex size-10 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
                        >
                          <TrashIcon className="size-5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-muted" data-totals>
                  <th
                    scope="row"
                    className="px-4 py-4 text-start text-sm font-bold text-foreground"
                  >
                    {t("journalEntries.form.total")}
                  </th>
                  <td
                    dir="ltr"
                    className="px-2 py-4 text-center text-base font-bold text-foreground"
                    data-total="debit"
                  >
                    {formatHalalas(totals.debit)}
                  </td>
                  <td
                    dir="ltr"
                    className="px-2 py-4 text-center text-base font-bold text-foreground"
                    data-total="credit"
                  >
                    {formatHalalas(totals.credit)}
                  </td>
                  <td colSpan={3} className="px-4 py-4 text-sm text-muted-foreground">
                    {totals.debit !== totals.credit ? (
                      <span className="text-destructive" data-difference>
                        {t("journalEntries.form.difference", {
                          amount: formatHalalas(Math.abs(totals.debit - totals.credit)),
                        })}
                      </span>
                    ) : null}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ErrorText id="je-lines-error" error={errors.lines} />

          <div>
            <button
              type="button"
              data-add-line
              disabled={lines.length >= JOURNAL_MAX_LINES}
              onClick={() => setLines((current) => [...current, keyed(emptyJournalLine())])}
              className={cn(outlineLink, "disabled:opacity-40")}
            >
              <PlusIcon className="size-4" />
              {t("journalEntries.form.addLine")}
            </button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          data-save
          className="inline-flex h-12 min-w-40 items-center justify-center rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("common.dialog.saving") : t("common.dialog.save")}
        </button>
        <Link href={ecRoutes.journalEntries} className={cn(outlineLink, "h-12 px-5")}>
          {t("common.dialog.cancel")}
        </Link>
      </div>
    </form>
  );
}
