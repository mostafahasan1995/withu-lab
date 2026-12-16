import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import { Item, Section } from "@/components/business/bookings/booking-drawer";
import { PencilIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/business/format";
import {
  editUnitHref,
  type FeatureGroup,
  type UnitDetails,
  type UnitResult,
} from "@/lib/business/properties";
import { PriceText, primaryLink, UnitStatePill, UnitThumb } from "./parts";

const GROUPS: FeatureGroup[] = ["feature", "exceptional_feature", "safety_element"];

function Note({ unit }: { unit: UnitDetails }) {
  const t = useTranslations("web.business.properties.unit");
  const note =
    unit.state === "wait"
      ? { text: t("pendingNote"), tone: tones.attention }
      : unit.state === "refuse"
        ? { text: t("refusedNote"), tone: tones.danger }
        : unit.state === "inactive"
          ? { text: t("inactiveNote"), tone: tones.info }
          : null;
  if (!note && !unit.adminMessage) return null;
  return (
    <div
      className={cn("flex flex-col gap-1 rounded-lg px-4 py-3 text-sm", note?.tone ?? tones.info)}
    >
      {note ? <p className="font-bold">{note.text}</p> : null}
      {unit.adminMessage ? (
        <p>
          <span className="font-bold">{t("adminMessage")}: </span>
          {unit.adminMessage}
        </p>
      ) : null}
    </div>
  );
}

/** The cover first, then the gallery photos; a note when the unit has none. */
function Photos({ unit: u }: { unit: UnitDetails }) {
  const t = useTranslations("web.business.properties.unit");
  const all = [...(u.cover ? [u.cover] : []), ...u.photos.map((photo) => photo.src)];
  const [first, ...rest] = all;
  if (!first) {
    return (
      <p
        data-photos="0"
        className="flex items-center gap-3 rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"
      >
        <UnitThumb src={null} width={40} className="size-10" />
        {t("noPhotos")}
      </p>
    );
  }
  return (
    <section data-photos={all.length} aria-label={t("photos")} className="flex flex-col gap-2">
      <UnitThumb
        src={first}
        width={432}
        height={240}
        sizes="(min-width: 1440px) 30vw, (min-width: 640px) 432px, 100vw"
        alt={u.title}
        className="aspect-[9/5] h-auto w-full"
      />
      {rest.length > 0 ? (
        <ul className="grid grid-cols-4 gap-2">
          {rest.map((src) => (
            <li key={src}>
              <UnitThumb src={src} width={96} className="aspect-square h-auto w-full" />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <p className="rounded-lg border border-border px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-foreground">
        {text}
      </p>
    </section>
  );
}

/** Everything about one unit: status, data, capacity, price, times, amenities and texts. */
export function UnitDetailsView({
  unit: u,
  propertyId,
  entryMethod,
}: {
  unit: UnitDetails;
  propertyId: string;
  /** Name of the entry method (the unit only has its id). */
  entryMethod: string | null;
}) {
  const t = useTranslations("web.business.properties");
  const f = useTranslations("web.business.properties.unit.fields");
  const s = useTranslations("web.business.properties.unit.sections");

  return (
    <div className="flex flex-col gap-6" data-unit-details={u.id}>
      <div className="flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-extrabold break-words text-foreground">{u.title}</span>
          {u.unitNumber || u.code ? (
            <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {u.unitNumber ? (
                <span data-unit-number={u.unitNumber}>
                  {f("unitNumber")}: <span dir="ltr">{u.unitNumber}</span>
                </span>
              ) : null}
              {u.code ? (
                <span>
                  {f("code")}: <span dir="ltr">#{u.code}</span>
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
        <UnitStatePill state={u.state} />
      </div>

      <Photos unit={u} />

      <Note unit={u} />

      <Section title={s("basics")}>
        <Item label={f("property")}>{u.propertyName}</Item>
        <Item label={f("category")}>{u.category}</Item>
        <Item label={f("unitType")}>{u.unitType}</Item>
        <Item label={f("hosting")}>{u.hosting}</Item>
        <Item label={f("entryMethod")}>{entryMethod}</Item>
      </Section>

      <Section title={s("capacity")}>
        <Item label={f("guests")}>
          {u.guests !== null ? t("guests", { count: u.guests }) : null}
        </Item>
        {u.rooms.map((room) => (
          <Item key={room.id} label={room.name}>
            {formatNumber(room.count)}
          </Item>
        ))}
      </Section>

      <Section title={s("pricing")}>
        <Item label={f("price")} strong>
          <PriceText price={u.price} rent={u.rent} />
        </Item>
        <Item label={f("rent")}>{u.rent ? t(`rent.${u.rent}`) : null}</Item>
        <Item label={f("reservationType")}>
          {u.reservationType ? t(`reservationType.${u.reservationType}`) : null}
        </Item>
        {/* `units.deposit` is a percent of the booking total (the backend price engine). */}
        <Item label={f("deposit")} ltr>
          {u.deposit !== null ? `${u.deposit}%` : null}
        </Item>
      </Section>

      <Section title={s("times")}>
        <Item label={f("checkIn")} ltr>
          {u.checkIn}
        </Item>
        <Item label={f("checkOut")} ltr>
          {u.checkOut}
        </Item>
      </Section>

      <section className="flex flex-col gap-3" data-amenities={u.amenities.length}>
        <h3 className="text-sm font-bold text-foreground">{s("amenities")}</h3>
        {u.amenities.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("unit.noAmenities")}</p>
        ) : (
          GROUPS.map((group) => {
            const items = u.amenities.filter((a) => a.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group} className="flex flex-col gap-2">
                <p className="text-xs font-medium text-muted-foreground">{t(`groups.${group}`)}</p>
                <ul className="flex flex-wrap gap-2">
                  {items.map((a) => (
                    <li
                      key={a.id}
                      className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-primary"
                    >
                      {a.name}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })
        )}
      </section>

      {u.houseRules ? <TextBlock title={s("rules")} text={u.houseRules} /> : null}
      {u.description ? <TextBlock title={s("description")} text={u.description} /> : null}

      <Link href={editUnitHref(propertyId, u.id)} className={cn(primaryLink, "w-full")}>
        <PencilIcon className="size-4" />
        {t("editUnit")}
      </Link>
    </div>
  );
}

/** Drawer body for each result of `getUnit`. */
export function UnitDrawerBody({
  result,
  propertyId,
  entryMethod,
  retryHref,
}: {
  result: UnitResult;
  propertyId: string;
  entryMethod: string | null;
  retryHref: string;
}) {
  const t = useTranslations("web.business.properties.unit");
  if (result.state === "ok") {
    return <UnitDetailsView unit={result.unit} propertyId={propertyId} entryMethod={entryMethod} />;
  }
  return (
    <div
      role={result.state === "error" ? "alert" : undefined}
      data-state={result.state}
      className="flex flex-col items-center gap-3 py-16 text-center"
    >
      <p className="font-bold text-foreground">
        {result.state === "error" ? t("error") : t("notFound")}
      </p>
      {result.state === "error" ? (
        <Link
          href={retryHref}
          scroll={false}
          className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          {t("retry")}
        </Link>
      ) : null}
    </div>
  );
}
