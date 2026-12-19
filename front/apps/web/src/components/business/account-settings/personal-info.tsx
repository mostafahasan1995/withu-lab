import { cn } from "@withu/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { PencilIcon } from "@/components/business/icons";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { Link } from "@/i18n/navigation";
import { displayPhone, personalHref, type AccountProfile } from "@/lib/business/account-settings";
import type { IconProps } from "@/components/business/icons";
import { PersonalForm, PERSONAL_FIRST_FIELD } from "./personal-form";
import { settingsCard } from "./settings-parts";

/**
 * "معلومات شخصية" (design business-account personal info): the read view of the owner's profile —
 * a profile card (avatar, name, account type, contact), a "بيانات الحساب" card (identity and
 * establishment data) and a "نبذة" card. "تعديل المعلومات" opens the edit modal (`?dialog=edit`).
 * A server component: every value comes from the profile and the edit button is a link.
 */

function Line({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

const MailIcon = (props: IconProps) => (
  <Line {...props}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
    <path d="m4 7 8 5 8-5" />
  </Line>
);
const PhoneIcon = (props: IconProps) => (
  <Line {...props}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M10.5 18.5h3" />
  </Line>
);
const CityIcon = (props: IconProps) => (
  <Line {...props}>
    <path d="M4 20h16M6 20V7l6-3 6 3v13M9.5 10h5M9.5 13.5h5M9.5 17h5" />
  </Line>
);
const IdIcon = (props: IconProps) => (
  <Line {...props}>
    <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
    <circle cx="8.5" cy="11" r="1.75" />
    <path d="M6 15.5c.5-1.2 1.4-1.8 2.5-1.8s2 .6 2.5 1.8M13.5 9.5h4M13.5 12.5h4M13.5 15.5h2.5" />
  </Line>
);
const BuildingIcon = (props: IconProps) => (
  <Line {...props}>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
    <path d="M9 7h2M13 7h2M9 10.5h2M13 10.5h2M9 14h2M13 14h2M10.5 20.5v-3h3v3" />
  </Line>
);
const UserTileIcon = (props: IconProps) => (
  <Line {...props}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5.5 19c.9-3.1 3.4-4.75 6.5-4.75s5.6 1.65 6.5 4.75" />
  </Line>
);

function EditButton() {
  const t = useTranslations("web.business.accountSettings.personal");
  return (
    <Link
      href={personalHref({ dialog: "edit" })}
      scroll={false}
      data-action="edit-personal"
      className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <PencilIcon className="size-4" />
      {t("edit")}
    </Link>
  );
}

/** One `icon · label / value` row of the profile card. */
function ContactRow({
  icon,
  label,
  value,
  field,
  dir,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  field: string;
  dir?: "ltr";
}) {
  return (
    <div className="flex items-start gap-3 border-t border-border px-5 py-3.5 first:border-t-0">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          dir={dir}
          data-field={field}
          className={cn("truncate text-sm font-bold text-foreground", dir === "ltr" && "text-end")}
        >
          {value}
        </span>
      </div>
    </div>
  );
}

function ProfileCard({ profile }: { profile: AccountProfile }) {
  const t = useTranslations("web.business.accountSettings.personal");
  const name = profile.username ?? profile.companyName ?? t("empty");
  const typeKey = profile.typeAccount ?? "business";
  const typeLabel = t(`typeAccount.${typeKey}`);
  const empty = t("empty");
  return (
    <section
      aria-labelledby="personal-profile-title"
      className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm"
      data-card="profile"
    >
      <h2 id="personal-profile-title" className="sr-only">
        {t("title")}
      </h2>
      <div className="relative flex flex-col items-center gap-3 bg-primary/80 px-5 pb-5 pt-10">
        <span className="flex size-20 items-center justify-center overflow-hidden rounded-2xl border-4 border-card bg-card text-primary shadow-sm">
          {profile.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- a same-origin /media avatar; next/image would add style=""
            <img
              src={profile.image}
              alt={t("avatarAlt")}
              data-field="avatar"
              className="size-full object-cover"
            />
          ) : (
            <UserTileIcon className="size-10" data-field="avatar-placeholder" />
          )}
        </span>
      </div>
      <div className="flex flex-col items-center gap-2 px-5 pb-4 pt-3">
        <h3 data-field="username" className="text-base font-bold text-foreground">
          {name}
        </h3>
        <span
          data-field="typeAccountBadge"
          className="inline-flex items-center rounded-md bg-accent px-3 py-1 text-xs font-bold text-primary"
        >
          {typeLabel}
        </span>
      </div>
      <ContactRow
        icon={<BuildingIcon className="size-4" />}
        label={t("profile.typeAccount")}
        value={typeLabel}
        field="typeAccount"
      />
      <ContactRow
        icon={<MailIcon className="size-4" />}
        label={t("profile.email")}
        value={profile.email ?? empty}
        field="email"
        dir="ltr"
      />
      <ContactRow
        icon={<PhoneIcon className="size-4" />}
        label={t("profile.phone")}
        value={displayPhone(profile.phone)}
        field="phone"
        dir="ltr"
      />
      <ContactRow
        icon={<CityIcon className="size-4" />}
        label={t("profile.city")}
        value={profile.city ?? empty}
        field="city"
      />
    </section>
  );
}

/** One label / value pair of the "بيانات الحساب" card. */
function DataField({ label, value, field }: { label: string; value: string; field: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-e-2 border-primary/60 ps-0 pe-4">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span data-field={field} className="truncate text-sm font-bold text-foreground">
        {value}
      </span>
    </div>
  );
}

function AccountDataCard({ profile }: { profile: AccountProfile }) {
  const t = useTranslations("web.business.accountSettings.personal");
  const empty = t("empty");
  const identityLabel = profile.identityType ? t(`identityType.${profile.identityType}`) : empty;
  return (
    <section
      aria-labelledby="personal-data-title"
      className={cn(settingsCard, "flex flex-col gap-5")}
      data-card="account-data"
    >
      <h2 id="personal-data-title" className="text-base font-bold text-foreground">
        {t("accountData.title")}
      </h2>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <IdIcon className="size-5 text-primary" />
          <h3 className="text-sm font-bold text-foreground">{t("accountData.identitySection")}</h3>
        </div>
        <div className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-2">
          <DataField
            label={t("accountData.identityType")}
            value={identityLabel}
            field="identityType"
          />
          <DataField
            label={t("accountData.identityResidence")}
            value={profile.identityResidence ?? empty}
            field="identityResidence"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <BuildingIcon className="size-5 text-primary" />
          <h3 className="text-sm font-bold text-foreground">
            {t("accountData.establishmentSection")}
          </h3>
        </div>
        <div className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-3">
          <DataField
            label={t("accountData.companyName")}
            value={profile.companyName ?? empty}
            field="companyName"
          />
          <DataField
            label={t("accountData.commercialRegistrationNo")}
            value={profile.commercialRegistrationNo ?? empty}
            field="commercialRegistrationNo"
          />
          <DataField
            label={t("accountData.taxNumber")}
            value={profile.taxNumber ?? empty}
            field="taxNumber"
          />
        </div>
      </div>
    </section>
  );
}

function AboutCard({ about }: { about: string | null }) {
  const t = useTranslations("web.business.accountSettings.personal");
  return (
    <section
      aria-labelledby="personal-about-title"
      className={cn(settingsCard, "flex flex-col gap-2")}
      data-card="about"
    >
      <h2 id="personal-about-title" className="text-xs text-muted-foreground">
        {t("about.title")}
      </h2>
      <p data-field="about" className="whitespace-pre-line text-sm text-foreground">
        {about ?? t("empty")}
      </p>
    </section>
  );
}

export function PersonalInfo({ profile }: { profile: AccountProfile }) {
  return (
    <div className="flex flex-col gap-4" data-page="business-personal">
      <div>
        <EditButton />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ProfileCard profile={profile} />
        <div className="lg:col-span-2">
          <AccountDataCard profile={profile} />
        </div>
      </div>
      <AboutCard about={profile.about} />
    </div>
  );
}

/** "تعديل المعلومات" over the page (`?dialog=edit`). */
export function PersonalEditDialog({ profile }: { profile: AccountProfile }) {
  const t = useTranslations("web.business.accountSettings.personal.dialog");
  const closeHref = personalHref();
  return (
    <PromoOverlay closeHref={closeHref} focusId={PERSONAL_FIRST_FIELD} dialog="edit">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="personal-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[44rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="personal-dialog-title"
          title={t("title")}
          subtitle={t("subtitle")}
          editing
          closeHref={closeHref}
        />
        <PersonalForm profile={profile} back={closeHref} />
      </div>
    </PromoOverlay>
  );
}
