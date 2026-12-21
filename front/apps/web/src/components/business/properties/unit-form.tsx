"use client";

import { useLocale, useTranslations } from "next-intl";
import { useActionState } from "react";
import { ROOM_PREFIX, type FeatureGroup, type UnitLookups } from "@/lib/business/properties";
import { saveUnitAction } from "@/lib/business/properties-actions";
import type { FormState, FormValues } from "@/lib/business/properties-form";
import type { UnitPhoto } from "@/lib/media";
import {
  ErrorText,
  FormFailure,
  FormSection,
  listOf,
  RadioField,
  SelectField,
  SubmitBar,
  TextAreaField,
  TextField,
  valueOf,
} from "./form-parts";
import { UnitPhotosSection } from "./unit-photos-field";

type Props = {
  propertyId: string;
  /** The unit being edited; none for a new one. */
  unitId?: string;
  initial: FormValues;
  lookups: UnitLookups;
  cancelHref: string;
  /** Saved cover and gallery photos of the edited unit. */
  cover?: string | null;
  photos?: UnitPhoto[];
  /** The unit was just added but its photos could not be saved (`?photos=failed`). */
  photosFailed?: boolean;
};

const GROUPS: FeatureGroup[] = ["feature", "exceptional_feature", "safety_element"];

/**
 * New or edited unit: data, photos, capacity and rooms, price and booking mode, times and rules,
 * amenities. A new unit waits for an admin's approval. Works without JavaScript (the photos
 * post as multipart/form-data).
 */
export function UnitForm({
  propertyId,
  unitId,
  initial,
  lookups,
  cancelHref,
  cover = null,
  photos = [],
  photosFailed = false,
}: Props) {
  const t = useTranslations("web.business.properties.form.unit");
  const tp = useTranslations("web.business.properties");
  const locale = useLocale();
  const [state, action, pending] = useActionState<FormState, FormData>(saveUnitAction, {});
  const values = state.values ?? initial;
  const errors = state.fieldErrors;
  /** `label`: key under `form.unit.fields` when it differs from the field name. */
  const field = (name: string, label = name) => ({
    name,
    label: t(`fields.${label}`),
    values,
    errors,
  });
  const checked = new Set(listOf(values, "features"));

  return (
    <form key={state.seq ?? 0} action={action} noValidate className="flex flex-col gap-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="propertyId" value={propertyId} />
      {unitId ? <input type="hidden" name="unitId" value={unitId} /> : null}
      <FormFailure state={state} />
      {photosFailed && !state.error ? (
        <p
          role="alert"
          data-photos-failed="true"
          className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"
        >
          {t("photosFailed")}
        </p>
      ) : null}

      <FormSection
        id="unit-basics"
        title={t("sections.basics")}
        hint={unitId ? undefined : t("hints.approval")}
      >
        <TextField {...field("title")} required maxLength={255} wide />
        <TextField {...field("unitNumber")} required maxLength={100} />
        <SelectField {...field("categoryId", "category")} options={lookups.categories} />
        {/* The wizard never asks the unit type: it stays as saved, and room counts of a unit
            without one are saved with the type that has every room (properties-form.ts). */}
        <input type="hidden" name="unitTypeId" value={valueOf(values, "unitTypeId")} />
        {lookups.roomsTypeId ? (
          <input type="hidden" name="roomsTypeId" value={lookups.roomsTypeId} />
        ) : null}
        <SelectField {...field("hostingId", "hosting")} options={lookups.hostings} />
        <SelectField {...field("entryMethodId", "entryMethod")} options={lookups.entryMethods} />
        <TextAreaField {...field("description")} maxLength={5000} wide />
      </FormSection>

      <UnitPhotosSection cover={cover} photos={photos} values={values} errors={errors} />

      <FormSection id="unit-capacity" title={t("sections.capacity")} hint={t("hints.rooms")}>
        <TextField
          {...field("guests")}
          required
          type="number"
          inputMode="numeric"
          min={1}
          max={1000}
          step={1}
          dir="ltr"
        />
        {lookups.rooms.map((room) => (
          <TextField
            key={room.id}
            name={`${ROOM_PREFIX}${room.id}`}
            label={room.name}
            values={values}
            errors={errors}
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            dir="ltr"
          />
        ))}
        <div className="sm:col-span-2">
          <ErrorText id="field-rooms-error" error={errors?.rooms} />
        </div>
      </FormSection>

      <FormSection id="unit-pricing" title={t("sections.pricing")}>
        <TextField
          {...field("price")}
          required
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          dir="ltr"
          hint={t("hints.price")}
        />
        <TextField
          {...field("deposit")}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          dir="ltr"
        />
        <RadioField
          name="rent"
          label={t("fields.rent")}
          values={values}
          errors={errors}
          choices={[
            { value: "day", label: tp("rent.day") },
            { value: "hour", label: tp("rent.hour") },
          ]}
        />
        <RadioField
          name="reservationType"
          label={t("fields.reservationType")}
          values={values}
          errors={errors}
          choices={[
            { value: "auto", label: tp("reservationType.auto") },
            { value: "request", label: tp("reservationType.request") },
          ]}
        />
      </FormSection>

      <FormSection id="unit-times" title={t("sections.times")}>
        <TextField {...field("checkIn")} required type="time" dir="ltr" />
        <TextField {...field("checkOut")} required type="time" dir="ltr" />
        <TextAreaField {...field("houseRules")} maxLength={5000} wide />
      </FormSection>

      <FormSection id="unit-amenities" title={t("sections.amenities")}>
        {GROUPS.map((group) => {
          const items = lookups.amenities.filter((a) => a.group === group);
          if (items.length === 0) return null;
          return (
            <fieldset key={group} className="flex min-w-0 flex-col gap-2 sm:col-span-2">
              <legend className="mb-2 text-sm font-medium text-foreground">
                {tp(`groups.${group}`)}
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((amenity) => (
                  <label
                    key={amenity.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground has-checked:border-primary has-checked:bg-accent"
                  >
                    <input
                      type="checkbox"
                      name="features"
                      value={amenity.id}
                      defaultChecked={checked.has(amenity.id)}
                      className="size-4 shrink-0 accent-primary"
                    />
                    <span className="min-w-0 break-words">{amenity.name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
        <div className="sm:col-span-2">
          <ErrorText id="field-features-error" error={errors?.features} />
        </div>
      </FormSection>

      <SubmitBar
        pending={pending}
        label={unitId ? t("submitEdit") : t("submitNew")}
        cancelHref={cancelHref}
      />
    </form>
  );
}
