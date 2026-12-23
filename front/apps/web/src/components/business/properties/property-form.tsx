"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { savePropertyAction } from "@/lib/business/properties-actions";
import type { FormState, FormValues } from "@/lib/business/properties-form";
import { FormFailure, FormSection, SubmitBar, TextAreaField, TextField } from "./form-parts";

type Props = {
  /** The property being edited; none for a new one. */
  propertyId?: string;
  initial: FormValues;
  /** City names to suggest (backend cities list; may be empty). */
  cities: string[];
  cancelHref: string;
};

/** New or edited property: name, description and location. Works without JavaScript. */
export function PropertyForm({ propertyId, initial, cities, cancelHref }: Props) {
  const t = useTranslations("web.business.properties.form.property");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(savePropertyAction, {});
  const values = state.values ?? initial;
  const errors = state.fieldErrors;
  const field = (name: string) => ({ name, label: t(`fields.${name}`), values, errors });

  return (
    // A new key after each answer draws the fields again with the values the server returned.
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      {propertyId ? <input type="hidden" name="propertyId" value={propertyId} /> : null}
      <FormFailure state={state} />

      <FormSection id="property-basics" title={t("sections.basics")}>
        <TextField {...field("name")} required maxLength={255} wide />
        <TextAreaField
          {...field("description")}
          maxLength={5000}
          hint={t("hints.description")}
          wide
        />
      </FormSection>

      <FormSection id="property-location" title={t("sections.location")}>
        <TextField {...field("city")} required maxLength={100} list="property-cities" />
        {cities.length ? (
          <datalist id="property-cities">
            {cities.map((city) => (
              <option key={city} value={city} />
            ))}
          </datalist>
        ) : null}
        <TextField {...field("neighborhood")} maxLength={100} />
        <TextField {...field("street")} maxLength={255} />
        <TextField {...field("building")} maxLength={100} />
        <TextField {...field("zipCode")} maxLength={20} inputMode="numeric" dir="ltr" />
        <div className="hidden sm:block" aria-hidden="true" />
        <TextField
          {...field("lat")}
          inputMode="decimal"
          dir="ltr"
          maxLength={20}
          placeholder={t("placeholders.lat")}
          hint={t("hints.coordinates")}
        />
        <TextField
          {...field("lng")}
          inputMode="decimal"
          dir="ltr"
          maxLength={20}
          placeholder={t("placeholders.lng")}
        />
      </FormSection>

      <SubmitBar
        pending={pending}
        label={propertyId ? t("submitEdit") : t("submitNew")}
        cancelHref={cancelHref}
      />
    </form>
  );
}
