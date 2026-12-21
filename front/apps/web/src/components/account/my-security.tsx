import { cn } from "@withu/ui";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  PhoneChangeForm,
  PHONE_FIRST_FIELD,
} from "@/components/business/account-settings/phone-change-form";
import { settingsCard } from "@/components/business/account-settings/settings-parts";
import { CustomerDialogHeader } from "@/components/business/customers/customer-form";
import { CloseIcon, PencilIcon } from "@/components/business/icons";
import { tones } from "@/components/business/panel";
import { PromoOverlay } from "@/components/business/pricing/promo-list";
import { MobileIcon, PowerIcon } from "@/components/business/warehouses/warehouse-icons";
import { Link } from "@/i18n/navigation";
import { deactivateMyAccountAction, myPhoneChangeAction } from "@/lib/account/actions";
import { mySecurityHref, passwordDay, type MySecurityDialog } from "@/lib/account/profile";
import { PadlockIcon } from "./account-icons";
import { PASSWORD_FIRST_FIELD, PasswordForm } from "./password-form";

/**
 * "تسجيل الدخول والامان" (design user-dashboard login & security 00-03): the password (last
 * change, "تحديث" -> dialog), the login phone ("تحديث" -> new phone + code) and "تعطيل الحساب".
 */

const updateLink =
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function SecurityRow({
  id,
  icon,
  title,
  dialog,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  dialog: MySecurityDialog;
  children: ReactNode;
}) {
  const t = useTranslations("web.userDashboard.security");
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn(settingsCard, "flex flex-col gap-4 lg:flex-row lg:items-center")}
      data-security={id}
    >
      <div className="flex items-center gap-3 lg:flex-1">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
          {icon}
        </span>
        <h2 id={`${id}-title`} className="text-sm font-bold text-foreground">
          {title}
        </h2>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:flex-[1.6]">
        <div className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
          {children}
        </div>
        <Link
          href={mySecurityHref({ dialog })}
          scroll={false}
          data-action={`update-${dialog}`}
          className={updateLink}
        >
          {t("update")}
          <PencilIcon className="size-4" />
        </Link>
      </div>
    </section>
  );
}

export function SecurityCards({
  phone,
  passwordUpdatedAt,
}: {
  phone: string | null;
  passwordUpdatedAt: string | null;
}) {
  const t = useTranslations("web.userDashboard.security");
  const day = passwordDay(passwordUpdatedAt);
  return (
    <>
      <SecurityRow
        id="password"
        icon={<PadlockIcon className="size-5" />}
        title={t("passwordTitle")}
        dialog="password"
      >
        <p
          className="text-xs text-muted-foreground"
          data-password-updated={passwordUpdatedAt ?? ""}
        >
          {day ? (
            <>
              {t("passwordUpdated")} <span dir="ltr">{day}</span>
            </>
          ) : (
            t("passwordNever")
          )}
        </p>
      </SecurityRow>
      <SecurityRow
        id="phone"
        icon={<MobileIcon className="size-5" />}
        title={t("phoneTitle")}
        dialog="phone"
      >
        <MobileIcon className="size-5 shrink-0 text-primary" />
        <div className="flex min-w-0 flex-col" data-current-phone={phone ?? ""}>
          <span className="text-xs text-muted-foreground">{t("phoneLabel")}</span>
          <span dir="ltr" className="truncate text-end text-sm font-bold text-foreground">
            {phone ?? "-"}
          </span>
        </div>
      </SecurityRow>
      <div>
        <Link
          href={mySecurityHref({ dialog: "deactivate" })}
          scroll={false}
          data-action="deactivate"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-destructive px-6 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("deactivate")}
        </Link>
      </div>
    </>
  );
}

/** "تعديل كلمة المرور" over the page (`?dialog=password`, design 00). */
export function PasswordDialog() {
  const t = useTranslations("web.userDashboard.security.passwordDialog");
  const closeHref = mySecurityHref();
  return (
    <PromoOverlay closeHref={closeHref} focusId={PASSWORD_FIRST_FIELD} dialog="password">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[32.5rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="password-dialog-title"
          title={t("title")}
          subtitle={t("subtitle")}
          editing
          closeHref={closeHref}
        />
        <PasswordForm back={closeHref} />
      </div>
    </PromoOverlay>
  );
}

/** "تعديل رقم الجوال" over the page (`?dialog=phone`, designs 01-02). */
export function MyPhoneDialog({ phone }: { phone: string | null }) {
  const t = useTranslations("web.userDashboard.security.phoneDialog");
  const closeHref = mySecurityHref();
  return (
    <PromoOverlay closeHref={closeHref} focusId={PHONE_FIRST_FIELD} dialog="phone">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="phone-dialog-title"
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-[28rem] flex-col overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-xl"
      >
        <CustomerDialogHeader
          titleId="phone-dialog-title"
          title={t("title")}
          subtitle={t("subtitle")}
          editing
          closeHref={closeHref}
        />
        <PhoneChangeForm
          current={phone}
          back={closeHref}
          change={myPhoneChangeAction}
          messages="web.userDashboard.security.phoneDialog"
          countryPrefix={false}
        />
      </div>
    </PromoOverlay>
  );
}

const DEACTIVATE_CANCEL_ID = "deactivate-cancel";

/** "Deactivate your account?" (`?dialog=deactivate`); confirming posts to the action. */
export function MyDeactivateDialog() {
  const t = useTranslations("web.userDashboard.security.deactivateDialog");
  const tc = useTranslations("web.business.pricing.common.dialog");
  const locale = useLocale();
  const closeHref = mySecurityHref();
  return (
    <PromoOverlay closeHref={closeHref} focusId={DEACTIVATE_CANCEL_ID} dialog="deactivate">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deactivate-title"
        aria-describedby="deactivate-body"
        className="relative flex w-full max-w-sm flex-col items-center gap-3 rounded-xl bg-card p-6 text-center text-card-foreground shadow-xl"
      >
        <Link
          href={closeHref}
          scroll={false}
          aria-label={tc("close")}
          className="absolute end-4 top-4 flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CloseIcon className="size-4" />
        </Link>
        <span
          className={cn(
            "flex size-12 items-center justify-center rounded-lg border border-destructive/20",
            tones.danger,
          )}
        >
          <PowerIcon className="size-6" />
        </span>
        <h2 id="deactivate-title" className="text-lg font-bold text-foreground">
          {t("title")}
        </h2>
        <p id="deactivate-body" className="text-sm text-muted-foreground">
          {t("body")}
        </p>
        <form
          action={deactivateMyAccountAction}
          className="mt-2 flex w-full flex-col gap-2 sm:flex-row"
        >
          <input type="hidden" name="locale" value={locale} />
          <button
            type="submit"
            data-confirm-deactivate="true"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-destructive px-4 text-sm font-bold text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("confirm")}
          </button>
          <Link
            id={DEACTIVATE_CANCEL_ID}
            href={closeHref}
            scroll={false}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {tc("cancel")}
          </Link>
        </form>
      </div>
    </PromoOverlay>
  );
}
