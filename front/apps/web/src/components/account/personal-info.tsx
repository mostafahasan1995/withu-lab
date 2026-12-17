import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { FileIcon, UserIcon } from "@/components/business/bookings/booking-icons";
import { IdCardIcon, MailIcon } from "@/components/business/customers/customer-icons";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { PencilIcon } from "@/components/business/icons";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { MobileIcon } from "@/components/business/warehouses/warehouse-icons";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/business/format";
import { personalHref, profileValues, type MyProfile } from "@/lib/account/profile";
import { PROFILE_FIRST_FIELD, ProfileForm } from "./profile-form";

/**
 * "معلومات شخصية" (design user-dashboard personal info 00): the profile card (name, account
 * type, e-mail, phone) and "بيانات الحساب" (ID type and number, birth date, nationality), with
 * "تعديل المعلومات" opening the edit dialog (`?dialog=edit`, design 01).
 */

export function EditProfileLink() {
  const t = useTranslations("web.userDashboard.personal");
  return (
    <Link
      href={personalHref({ edit: true })}
      scroll={false}
      data-action="edit-profile"
      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {t("edit")}
      <PencilIcon className="size-4" />
    </Link>
  );
}

function ContactRow({
  icon,
  label,
  children,
  field,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
  field: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-border py-4" data-field={field}>
      <span className="mt-0.5 shrink-0 text-muted-foreground">{icon}</span>
      <dl className="flex min-w-0 flex-1 flex-col gap-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="truncate text-sm font-bold text-foreground">{children}</dd>
      </dl>
    </div>
  );
}

function FactPair({
  items,
}: {
  items: { label: string; value: ReactNode; field: string; ltr?: boolean }[];
}) {
  return (
    <div className="relative grid overflow-hidden rounded-xl border border-border sm:grid-cols-2">
      <span
        aria-hidden="true"
        className="absolute inset-y-4 start-0 w-[0.1875rem] rounded-full bg-primary"
      />
      {items.map((item, i) => (
        <dl
          key={item.field}
          className={cn(
            "flex flex-col gap-2 px-5 py-5",
            i > 0 && "border-t border-border sm:border-s sm:border-t-0",
          )}
          data-field={item.field}
        >
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="text-lg font-bold text-foreground">
            {item.ltr ? <span dir="ltr">{item.value}</span> : item.value}
          </dd>
        </dl>
      ))}
    </div>
  );
}

export function PersonalInfoView({ profile: p }: { profile: MyProfile }) {
  const t = useTranslations("web.userDashboard.personal");
  return (
    <div className="grid gap-4 lg:grid-cols-[17.5rem_minmax(0,1fr)]" data-personal-info="true">
      <section
        aria-labelledby="profile-name-title"
        className="overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
      >
        <div className="relative flex flex-col items-center gap-2 overflow-hidden bg-primary/40 px-4 pb-5 pt-6 text-center">
          <span
            aria-hidden="true"
            className="absolute -start-10 top-6 size-40 rounded-t-full border-2 border-card/25"
          />
          <span
            aria-hidden="true"
            className="absolute -end-12 top-10 size-44 rounded-t-full border-2 border-card/25"
          />
          <span className="relative flex size-16 items-center justify-center rounded-2xl bg-card text-primary shadow-sm">
            <UserIcon className="size-7" />
          </span>
          <span className="relative text-xs text-foreground/70">{t("fields.name")}</span>
          <h2
            id="profile-name-title"
            className="relative text-xl font-extrabold text-foreground"
            data-field="name"
          >
            {p.name ?? "-"}
          </h2>
        </div>
        <div className="flex flex-col px-5 pb-4">
          <ContactRow icon={<FileIcon className="size-4" />} label={t("fields.type")} field="type">
            {p.type ? t(`accountTypes.${p.type}`) : "-"}
          </ContactRow>
          <ContactRow
            icon={<MailIcon className="size-4" />}
            label={t("fields.email")}
            field="email"
          >
            <span dir="ltr">{p.email ?? "-"}</span>
          </ContactRow>
          <ContactRow
            icon={<MobileIcon className="size-4" />}
            label={t("fields.phone")}
            field="phone"
          >
            <span dir="ltr">{p.phone ?? "-"}</span>
          </ContactRow>
        </div>
      </section>

      <section
        aria-labelledby="account-data-title"
        className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-sm lg:p-6"
      >
        <header className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <h2 id="account-data-title" className="text-lg font-bold text-foreground">
            {t("accountData")}
          </h2>
          <FileIcon className="size-5 text-primary" />
        </header>
        <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-primary">
            <IdCardIcon className="size-4" />
          </span>
          {t("identityInfo")}
        </h3>
        <FactPair
          items={[
            {
              label: t("fields.identityType"),
              value: p.identityType ? t(`identityTypes.${p.identityType}`) : "-",
              field: "identityType",
            },
            {
              label: t("fields.identityNumber"),
              value: p.identityNumber ?? "-",
              field: "identityNumber",
              ltr: true,
            },
          ]}
        />
        <FactPair
          items={[
            {
              label: t("fields.birthDate"),
              value: formatDay(p.birthDate),
              field: "birthDate",
              ltr: true,
            },
            { label: t("fields.nationality"), value: p.nationality ?? "-", field: "nationality" },
          ]}
        />
      </section>
    </div>
  );
}

/** "تعديل المعلومات" over the page (`?dialog=edit`). */
export function EditProfileDialog({ profile }: { profile: MyProfile }) {
  const t = useTranslations("web.userDashboard.personal");
  const closeHref = personalHref();
  return (
    <PromoOverlay closeHref={closeHref} focusId={PROFILE_FIRST_FIELD} dialog="edit-profile">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-profile-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[43rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="edit-profile-title"
          title={t("dialogTitle")}
          subtitle={t("dialogSubtitle")}
          editing
          closeHref={closeHref}
        />
        <ProfileForm initial={profileValues(profile)} phone={profile.phone} back={closeHref} />
      </div>
    </PromoOverlay>
  );
}
