import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  ArrowEndIcon,
  ChevronEndIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
} from "@/components/business/icons";
import { Panel, PanelHeader } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import {
  editPropertyHref,
  editUnitHref,
  addWizardHref,
  noPropertyFilters,
  propertiesHref,
  propertyHref,
  type PropertyDetails,
  type UnitSummary,
} from "@/lib/business/properties";
import { iconLink, joined, outlineLink, primaryLink, UnitStatePill, UnitThumb } from "./parts";

/** "← All properties" (or another way back) above the title of the property pages and forms. */
export function BackToList({
  href = propertiesHref(noPropertyFilters),
  label,
}: {
  href?: string;
  label?: string;
}) {
  const t = useTranslations("web.business.properties");
  return (
    <Link
      href={href}
      className="inline-flex max-w-full items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ChevronEndIcon className="size-4 shrink-0 rotate-180 rtl:rotate-0" />
      <span className="truncate">{label ?? t("back")}</span>
    </Link>
  );
}

/** Title block of the form pages. */
export function FormPageHeader({
  title,
  subtitle,
  backHref,
  backLabel,
}: {
  title: string;
  subtitle: string;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <header className="flex flex-col gap-2">
      <BackToList href={backHref} label={backLabel} />
      <h1 className="text-2xl font-extrabold text-foreground lg:text-3xl">{title}</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </header>
  );
}

function Row({ label, children, ltr }: { label: string; children: ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd dir={ltr ? "ltr" : undefined} className="min-w-0 break-words text-end text-foreground">
        {children || "-"}
      </dd>
    </div>
  );
}

function UnitItem({ propertyId, unit: u }: { propertyId: string; unit: UnitSummary }) {
  const t = useTranslations("web.business.properties");
  const draft = u.state === "draft";
  const meta = joined([
    u.category,
    u.hosting,
    u.guests !== null ? t("guests", { count: u.guests }) : null,
    t("amenityCount", { count: u.amenities }),
  ]);
  return (
    <li
      data-unit={u.id}
      className="relative flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-center gap-3">
        <UnitThumb src={u.cover} width={56} className="size-14" />
        <div className="flex min-w-0 flex-col gap-1">
          {draft ? (
            <span className="text-sm font-bold text-foreground">{u.title}</span>
          ) : (
            <Link
              href={propertyHref(propertyId, { unit: u.id })}
              scroll={false}
              className="text-sm font-bold text-foreground hover:text-primary"
            >
              {u.title}
            </Link>
          )}
          <span className="text-xs text-muted-foreground">{meta}</span>
          {u.unitNumber || u.code ? (
            <span className="flex flex-wrap gap-x-2 text-[0.6875rem] text-muted-foreground">
              {u.unitNumber ? (
                <span data-unit-number={u.unitNumber}>
                  {t("unitNumber", { number: u.unitNumber })}
                </span>
              ) : null}
              {u.code ? <span dir="ltr">#{u.code}</span> : null}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <UnitStatePill state={u.state} />
        {draft ? null : (
          <>
            <Link
              href={editUnitHref(propertyId, u.id)}
              aria-label={t("editUnitOf", { name: u.title })}
              className={iconLink}
            >
              <PencilIcon className="size-4" />
            </Link>
            <Link
              href={propertyHref(propertyId, { unit: u.id })}
              scroll={false}
              aria-label={t("viewUnit", { name: u.title })}
              className={iconLink}
            >
              <ArrowEndIcon className="size-4 rtl:rotate-180" />
            </Link>
          </>
        )}
      </div>
    </li>
  );
}

/** The property page: its data and location, and its units (each opens the unit drawer). */
export function PropertyView({ property: p }: { property: PropertyDetails }) {
  const t = useTranslations("web.business.properties");
  const f = useTranslations("web.business.properties.property.fields");
  const l = p.location;
  const place = joined([l.city, l.neighborhood]);
  const coordinates = l.lat && l.lng ? `${l.lat}, ${l.lng}` : null;

  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6" data-property-details={p.id}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <BackToList />
          <h1 className="text-2xl font-extrabold break-words text-foreground lg:text-3xl">
            {p.name}
          </h1>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {place ? (
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="size-4 shrink-0" />
                {place}
              </span>
            ) : null}
            {p.code ? <span dir="ltr">#{p.code}</span> : null}
            <span>{t("unitCount", { count: p.units.length })}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={editPropertyHref(p.id)} className={outlineLink}>
            <PencilIcon className="size-4" />
            {t("editProperty")}
          </Link>
          <Link href={addWizardHref(p.id)} className={primaryLink}>
            <PlusIcon className="size-4" />
            {t("addUnit")}
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Panel aria-labelledby="property-info" className="flex flex-col gap-4 self-start">
          <PanelHeader
            id="property-info"
            title={t("property.info")}
            subtitle={t("property.infoHint")}
          />
          <dl className="flex flex-col divide-y divide-border">
            <Row label={f("name")}>{p.name}</Row>
            <Row label={f("code")} ltr>
              {p.code ? `#${p.code}` : null}
            </Row>
            <Row label={f("city")}>{l.city}</Row>
            <Row label={f("neighborhood")}>{l.neighborhood}</Row>
            <Row label={f("street")}>{l.street}</Row>
            <Row label={f("building")}>{l.building}</Row>
            <Row label={f("zipCode")} ltr>
              {l.zipCode}
            </Row>
            <Row label={f("coordinates")} ltr>
              {coordinates}
            </Row>
          </dl>
          {p.description ? (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              <h3 className="text-sm font-bold text-foreground">{f("description")}</h3>
              <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {p.description}
              </p>
            </div>
          ) : null}
        </Panel>

        <Panel aria-labelledby="property-units" className="flex flex-col gap-2 self-start">
          <PanelHeader
            id="property-units"
            title={`${t("property.units")} (${p.units.length})`}
            subtitle={t("property.unitsHint")}
            action={
              <Link href={addWizardHref(p.id)} className={cn(outlineLink, "h-9 px-3")}>
                <PlusIcon className="size-4" />
                <span className="hidden sm:inline">{t("addUnit")}</span>
                <span className="sr-only sm:hidden">{t("addUnit")}</span>
              </Link>
            }
          />
          {p.units.length === 0 ? (
            <p data-state="empty" className="py-6 text-sm text-muted-foreground">
              {t("noUnits")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {p.units.map((unit) => (
                <UnitItem key={unit.id} propertyId={p.id} unit={unit} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

/**
 * The property (or a unit, with `kind="unit"`) could not be read: not the owner's (or gone),
 * or the backend failed.
 */
export function PropertyProblem({
  state,
  retryHref,
  kind = "property",
}: {
  state: "not_found" | "error";
  retryHref: string;
  kind?: "property" | "unit";
}) {
  const t = useTranslations(`web.business.properties.${kind}`);
  return (
    <div className="mx-auto flex max-w-[77.5rem] flex-col gap-6">
      <BackToList />
      <section
        role={state === "error" ? "alert" : undefined}
        data-state={state}
        className={cn(
          "flex flex-col items-center gap-3 rounded-xl border px-6 py-16 text-center",
          state === "error"
            ? "border-destructive/30 bg-destructive/5"
            : "border-dashed border-border bg-card",
        )}
      >
        <p className={cn("font-bold", state === "error" ? "text-destructive" : "text-foreground")}>
          {state === "error" ? t("error") : t("notFound")}
        </p>
        {state === "error" ? (
          <Link href={retryHref} className={cn(primaryLink, "mt-2")}>
            {t("retry")}
          </Link>
        ) : kind === "property" ? (
          <p className="text-sm text-muted-foreground">{t("notFoundBody")}</p>
        ) : null}
      </section>
    </div>
  );
}
