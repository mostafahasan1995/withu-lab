"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon, TrashIcon } from "@/components/business/contracts/contract-icons";
import { PlusIcon } from "@/components/business/icons";
import { Link } from "@/i18n/navigation";
import { saveCustodyAction } from "@/lib/business/custody-actions";
import {
  CUSTODY_ITEMS_MAX,
  emptyCustodyItem,
  type CustodyFieldError,
  type CustodyFormState,
  type CustodyItemValues,
  type CustodyValues,
} from "@/lib/business/custody-form";
import type { EmployeeOption } from "@/lib/business/hr-adjustment-rows";

const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";
const labelClass = "text-sm font-bold text-foreground";
const sectionClass = "flex flex-col gap-3 rounded-xl border border-border bg-muted p-4";

type Props = {
  initial: CustodyValues;
  /** The list href to come back to (also the cancel link). */
  back: string;
  employees: EmployeeOption[];
};

type Item = { key: number; values: CustodyItemValues };

function ErrorText({ id, error }: { id: string; error: CustodyFieldError | undefined }) {
  const t = useTranslations("web.business.entriesCustody.common.errors");
  if (!error) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive" data-field-error="true">
      {"code" in error ? t(error.code) : error.text}
    </p>
  );
}

/** What went wrong with the last save (not shown for field errors alone). */
function Failure({ state, visible }: { state: CustodyFormState; visible: boolean }) {
  const t = useTranslations("web.business.entriesCustody.common.formErrors");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.error && visible) ref.current?.focus();
  }, [state.error, state.seq, visible]);
  if (!state.error || !visible) return null;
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

/** A yes / no switch posting "1" / "0" under `name` (designs 01 / 02: green when on). */
function Switch({
  name,
  on,
  labelledBy,
  onToggle,
}: {
  name: string;
  on: boolean;
  labelledBy: string;
  onToggle: () => void;
}) {
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelledBy}
        data-switch={name}
        onClick={onToggle}
        className={cn(
          "flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          on ? "justify-end bg-success" : "justify-start bg-border-strong",
        )}
      >
        <span className="size-5 rounded-full bg-card shadow-sm" />
      </button>
      <input type="hidden" name={name} value={on ? "1" : "0"} />
    </>
  );
}

/**
 * The add custody dialog body (designs business-custody 01 / 02): cash switch and amount, HR
 * switch and the employee (a select of the owner's employees, or a typed name and job title),
 * date and receiving place, and the item cards ("بند #1", add / remove). Saved with a server
 * action; on success the list comes back with a notice. A field's error goes once it is edited.
 */
export function CustodyForm({ initial, back, employees }: Props) {
  const locale = useLocale();
  const [state, action, pending] = useActionState<CustodyFormState, FormData>(
    saveCustodyAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  return (
    <CustodyFields
      // A new answer draws the form again with the returned values.
      key={seq}
      start={start}
      state={state}
      action={action}
      pending={pending}
      back={back}
      locale={locale}
      employees={employees}
    />
  );
}

function CustodyFields({
  start,
  state,
  action,
  pending,
  back,
  locale,
  employees,
}: {
  start: CustodyValues;
  state: CustodyFormState;
  action: (form: FormData) => void;
  pending: boolean;
  back: string;
  locale: string;
  employees: EmployeeOption[];
}) {
  const t = useTranslations("web.business.entriesCustody");
  const [cash, setCash] = useState(start.cash);
  const [isHr, setIsHr] = useState(start.isHr);
  const [items, setItems] = useState<Item[]>(() =>
    start.items.map((values, key) => ({ key, values })),
  );
  const [nextKey, setNextKey] = useState(start.items.length);
  // Fields edited since the last answer: their errors are hidden.
  const [edited, setEdited] = useState<Set<string>>(() => new Set());
  const [itemsChanged, setItemsChanged] = useState(false);

  const errorOf = (name: string): CustodyFieldError | undefined => {
    if (edited.has(name)) return undefined;
    if (name.startsWith("items.") && itemsChanged) return undefined;
    return state.fieldErrors?.[name];
  };
  const described = (name: string) =>
    errorOf(name)
      ? { "aria-invalid": true as const, "aria-describedby": `custody-${name}-error` }
      : {};
  // Field checks show next to the fields; the banner is for everything else.
  const visible =
    Boolean(state.error) &&
    state.error !== "invalid" &&
    !(state.error === "backend" && !state.message);

  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    if (!target.name || edited.has(target.name)) return;
    setEdited(new Set(edited).add(target.name));
  };

  const field = (name: string, label: string, control: ReactNode, wide = false) => (
    <div className={cn("flex min-w-0 flex-col gap-2", wide && "sm:col-span-2")} data-field={name}>
      <label htmlFor={`custody-${name}`} className={labelClass}>
        {label}
      </label>
      {control}
      <ErrorText id={`custody-${name}-error`} error={errorOf(name)} />
    </div>
  );

  const text = (name: string, defaultValue: string, placeholder: string, extra = {}) => (
    <input
      id={`custody-${name}`}
      name={name}
      type="text"
      maxLength={255}
      autoComplete="off"
      defaultValue={defaultValue}
      placeholder={placeholder}
      {...described(name)}
      {...extra}
      className={fieldClass}
    />
  );

  const addItem = () => {
    if (items.length >= CUSTODY_ITEMS_MAX) return;
    setItems([...items, { key: nextKey, values: emptyCustodyItem() }]);
    setNextKey(nextKey + 1);
    setItemsChanged(true);
  };
  const removeItem = (key: number) => {
    setItems(items.filter((item) => item.key !== key));
    setItemsChanged(true);
  };

  // An employee no longer listed keeps its id (the list is the first 100).
  const employeeOptions = employees.map((e) => ({ value: e.id, label: e.name }));
  if (start.employeeId && !employees.some((e) => e.id === start.employeeId)) {
    employeeOptions.unshift({ value: start.employeeId, label: start.employeeId });
  }

  return (
    <form
      action={action}
      noValidate
      onChange={onChange}
      className="flex flex-col"
      data-custody-form="true"
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="back" value={back} />

      <div className="flex flex-col gap-4 px-5 py-6 sm:px-6">
        <Failure state={state} visible={visible} />

        <section className={sectionClass} data-switch-card="cash">
          <div className="flex items-center justify-between gap-4">
            <span id="custody-cash-title" className="text-sm font-bold text-foreground">
              {t("custody.form.cash")}
            </span>
            <Switch
              name="cash"
              on={cash}
              labelledBy="custody-cash-title"
              onToggle={() => setCash(!cash)}
            />
          </div>
          {cash
            ? field(
                "amount",
                t("custody.form.amount"),
                <div className="flex h-11 w-full min-w-0 items-center rounded-lg border border-border bg-card text-sm text-foreground focus-within:ring-2 focus-within:ring-ring has-[[aria-invalid=true]]:border-destructive">
                  <input
                    id="custody-amount"
                    name="amount"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={start.amount}
                    placeholder="0"
                    {...described("amount")}
                    className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                  />
                  <span className="pe-3 text-xs font-bold text-foreground" aria-hidden="true">
                    {t("common.currency")}
                  </span>
                </div>,
              )
            : null}
        </section>

        <section className={sectionClass} data-switch-card="isHr">
          <div className="flex items-center justify-between gap-4">
            <span id="custody-isHr-title" className="text-sm font-bold text-foreground">
              {t("custody.form.isHr")}
            </span>
            <Switch
              name="isHr"
              on={isHr}
              labelledBy="custody-isHr-title"
              onToggle={() => setIsHr(!isHr)}
            />
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {isHr ? (
            field(
              "employeeId",
              t("custody.form.employee"),
              <>
                <div className="relative">
                  <select
                    id="custody-employeeId"
                    name="employeeId"
                    defaultValue={start.employeeId}
                    {...described("employeeId")}
                    className={cn(fieldClass, "appearance-none pe-9")}
                  >
                    <option value="" disabled>
                      {t("custody.form.employeePlaceholder")}
                    </option>
                    {employeeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                </div>
                {employees.length === 0 ? (
                  <p className="text-xs text-muted-foreground" data-no-employees="true">
                    {t("custody.form.noEmployees")}
                  </p>
                ) : null}
              </>,
              true,
            )
          ) : (
            <>
              {field(
                "employeeName",
                t("custody.form.employeeName"),
                text("employeeName", start.employeeName, t("custody.form.employeeName")),
              )}
              {field(
                "jobTitle",
                t("custody.form.jobTitle"),
                text("jobTitle", start.jobTitle, t("custody.form.jobTitle")),
              )}
            </>
          )}
          {field(
            "date",
            t("custody.form.date"),
            <input
              id="custody-date"
              name="date"
              type="date"
              dir="ltr"
              defaultValue={start.date}
              {...described("date")}
              className={cn(fieldClass, "text-end")}
            />,
          )}
          {field(
            "place",
            t("custody.form.place"),
            text("place", start.place, t("custody.form.place")),
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <h3 className="text-base font-bold text-foreground">{t("custody.form.items")}</h3>
          <button
            type="button"
            onClick={addItem}
            disabled={items.length >= CUSTODY_ITEMS_MAX}
            data-add-item="true"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <PlusIcon className="size-4" />
            {t("custody.form.addItem")}
          </button>
        </div>
        {errorOf("items") ? <ErrorText id="custody-items-error" error={errorOf("items")} /> : null}

        <ol className="flex flex-col gap-3">
          {items.map((item, index) => {
            const n = index + 1;
            const name = (f: keyof CustodyItemValues) => `items.${index}.${f}`;
            return (
              <li key={item.key} className={sectionClass} data-custody-item={n}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold text-foreground">
                    {t.rich("custody.form.item", {
                      n,
                      // "#1" reads left to right inside the Arabic label, like the design.
                      num: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    aria-label={t("custody.form.removeItem", { n })}
                    data-remove-item={n}
                    className="flex size-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <TrashIcon className="size-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {field(
                    name("title"),
                    t("custody.form.itemTitle"),
                    text(name("title"), item.values.title, t("custody.form.itemTitle")),
                  )}
                  {field(
                    name("quantity"),
                    t("custody.form.quantity"),
                    text(name("quantity"), item.values.quantity, t("custody.form.quantity"), {
                      inputMode: "numeric",
                      maxLength: 10,
                    }),
                  )}
                  {field(
                    name("description"),
                    t("custody.form.description"),
                    text(
                      name("description"),
                      item.values.description,
                      t("custody.form.description"),
                    ),
                  )}
                  {field(
                    name("notes"),
                    t("custody.form.notes"),
                    text(name("notes"), item.values.notes, t("custody.form.notes")),
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          data-save-custody="true"
          className="inline-flex h-11 min-w-24 items-center justify-center rounded-lg bg-primary px-8 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {pending ? t("common.dialog.saving") : t("common.dialog.save")}
        </button>
        <Link
          href={back}
          scroll={false}
          className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-muted px-5 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("common.dialog.cancel")}
        </Link>
      </div>
    </form>
  );
}
