"use client";

import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { outlineLink } from "@/components/business/properties/parts";
import {
  FailureBox,
  Field,
  fieldIds,
  inputClass,
  invalidProps,
} from "@/components/business/purchases/form-fields";
import { Link } from "@/i18n/navigation";
import {
  saveCostCenterAction,
  type CostCenterFormState,
} from "@/lib/business/cost-centers-actions";
import {
  COST_CENTER_FIELDS,
  checkCostCenter,
  type CostCenterErrors,
  type CostCenterField,
  type CostCenterValues,
} from "@/lib/business/cost-centers";

/**
 * The add / edit cost-center dialog body (design A26 02-03), saved with a server action (works
 * without JavaScript). Two fields only — name and code — both required. A field's error goes as
 * soon as its value is valid again.
 */

const NS = "web.business.costCenters.form";
const PREFIX = "cost-center";

export function CostCenterForm({
  id,
  initial,
  back,
}: {
  /** Edit: the center's id. */
  id?: string;
  initial: CostCenterValues;
  back: string;
}) {
  const t = useTranslations(NS);
  const locale = useLocale();
  const [state, action, pending] = useActionState<CostCenterFormState, FormData>(
    saveCostCenterAction,
    {},
  );
  const seq = state.seq ?? 0;
  const start = state.values ?? initial;
  // Values typed since the last answer, to hide the errors of the fields fixed since.
  const [typed, setTyped] = useState<{ seq: number; values: Partial<CostCenterValues> }>({
    seq,
    values: {},
  });
  const changed = typed.seq === seq ? typed.values : {};
  const live = checkCostCenter({ ...start, ...changed });
  const errors = Object.fromEntries(
    Object.entries(state.errors ?? {}).filter(([field]) => !(field in changed) || field in live),
  ) as CostCenterErrors;
  const onChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    const target = event.target as unknown as HTMLInputElement;
    const name = target.name as CostCenterField;
    if (!COST_CENTER_FIELDS.includes(name)) return;
    setTyped((prev) => ({
      seq,
      values: { ...(prev.seq === seq ? prev.values : {}), [name]: target.value },
    }));
  };

  const field = (name: CostCenterField) => {
    const { id: inputId, errorId } = fieldIds(PREFIX, name);
    const error = errors[name] ? t(`errors.${errors[name]}`) : null;
    // The code is latin (e.g. "CC-01"): read it left to right.
    const code = name === "code";
    return (
      <Field id={inputId} errorId={errorId} label={t(`fields.${name}`)} error={error}>
        <input
          id={inputId}
          name={name}
          type="text"
          maxLength={255}
          defaultValue={start[name]}
          placeholder={code ? t("placeholders.code") : t(`fields.${name}`)}
          autoComplete="off"
          dir={code ? "ltr" : undefined}
          {...invalidProps(error, errorId)}
          className={cn(inputClass, code && "text-end")}
        />
      </Field>
    );
  };

  const showFailure = state.error && state.error !== "invalid";

  return (
    <form
      key={seq}
      action={action}
      noValidate
      onChange={onChange}
      data-cost-center-form={id ? "edit" : "add"}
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
          {field("name")}
          {field("code")}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-start gap-3 border-t border-border px-5 py-4 sm:px-6">
        <button
          type="submit"
          disabled={pending}
          data-save="cost-center"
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
