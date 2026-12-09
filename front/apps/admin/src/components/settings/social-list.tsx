import { useTranslations } from "next-intl";
import { PlusIcon, GlobeIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { footerHref, type SocialLink } from "@/lib/settings/footer";
import { LinkIcon, PencilIcon, TrashIcon } from "./settings-icons";

const iconButton =
  "flex size-[1.875rem] shrink-0 items-center justify-center rounded-lg border border-border bg-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** "وسائل التواصل الاجتماعي" card: icon and name of each link, edit, delete and "اضافة". */
export function SocialList({ socials }: { socials: SocialLink[] }) {
  const t = useTranslations("admin.footer.social");
  return (
    <section
      aria-labelledby="footer-social-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      data-footer-social="true"
    >
      <div className="flex items-center gap-3">
        <h2
          id="footer-social-title"
          className="flex flex-1 items-center gap-2 text-base font-bold text-foreground"
        >
          <GlobeIcon className="size-4 text-primary" />
          {t("title")}
        </h2>
        <Link
          href={footerHref({ social: "new" })}
          scroll={false}
          data-action="add-social"
          className="inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-6 text-xs font-bold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" />
          {t("add")}
        </Link>
      </div>
      {socials.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {socials.map((social) => (
            <li
              key={social.id}
              data-social-row={social.id}
              className="flex items-center gap-3 rounded-xl border border-border px-4 py-3"
            >
              {social.icon ? (
                // eslint-disable-next-line @next/next/no-img-element -- same-origin /media URL
                <img
                  src={social.icon}
                  alt=""
                  className="size-7 shrink-0 rounded-md object-contain"
                />
              ) : (
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <LinkIcon className="size-4" />
                </span>
              )}
              <a
                href={social.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("open", { name: social.name })}
                className="min-w-0 flex-1 truncate text-sm font-bold text-foreground hover:underline"
                dir="auto"
                data-social-name
              >
                {social.name}
              </a>
              <Link
                href={footerHref({ social: social.id })}
                scroll={false}
                aria-label={t("edit", { name: social.name })}
                data-action="edit-social"
                className={`${iconButton} text-info hover:bg-info/10`}
              >
                <PencilIcon className="size-4" />
              </Link>
              <Link
                href={footerHref({ deleteSocial: social.id })}
                scroll={false}
                aria-label={t("delete", { name: social.name })}
                data-action="delete-social"
                className={`${iconButton} text-destructive hover:bg-destructive/10`}
              >
                <TrashIcon className="size-4" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
