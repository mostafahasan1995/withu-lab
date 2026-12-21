import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { ListingCard } from "@/components/cards/listing-card";
import { ChevronEndIcon, StarIcon } from "@/components/site/icons";
import { routes } from "@/components/site/nav";
import { ClockIcon } from "@/components/stay/stay-icons";
import { Link } from "@/i18n/navigation";
import { initialOf } from "@/lib/business/format";
import type { StaysPage } from "@/lib/catalog/types";
import { hostPageHref, type HostPageState, type HostProfile } from "@/lib/hosts/host-profile";
import { formatRating } from "@/lib/stays/format";
import { HostPagination } from "./host-pagination";
import { HostReviews } from "./host-reviews";
import { HostUnitsSearch } from "./host-units-search";

type Props = {
  host: HostProfile;
  units: StaysPage;
  state: HostPageState;
};

const tile =
  "flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent-strong/60 text-primary [&_svg]:size-5";

/**
 * The public host profile (design A-03): breadcrumb, the host card (photo, name, rating, response
 * time, «نبذة عن المضيف»), «عقارات المضيف» (search by name, the site's stay cards, pages) and the
 * side card «تقييمات الضيوف». The rating is the host's one average, in the card and the side card.
 */
export async function HostPage({ host, units, state }: Props) {
  const t = await getTranslations("web.host");
  const ts = await getTranslations("web.stay.host");
  const path = `${routes.hosts}/${encodeURIComponent(host.id)}`;
  const hasRating = host.reviewCount > 0;

  return (
    <article data-host={host.id} className="pt-6 pb-24 lg:pt-10 lg:pb-[7.5rem]">
      <nav aria-label={t("breadcrumb.label")}>
        <ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <li>
            <Link href={routes.home} className="hover:text-primary">
              {t("breadcrumb.home")}
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronEndIcon className="size-3.5" />
          </li>
          <li>
            <Link href={routes.stays} className="hover:text-primary">
              {t("breadcrumb.stays")}
            </Link>
          </li>
          {state.stay ? (
            <>
              <li aria-hidden="true">
                <ChevronEndIcon className="size-3.5" />
              </li>
              <li>
                <Link
                  href={`${routes.stays}/${encodeURIComponent(state.stay)}`}
                  className="hover:text-primary"
                  data-breadcrumb-stay
                >
                  {t("breadcrumb.stay")}
                </Link>
              </li>
            </>
          ) : null}
          <li aria-hidden="true">
            <ChevronEndIcon className="size-3.5" />
          </li>
          <li aria-current="page">{t("breadcrumb.current")}</li>
        </ol>
      </nav>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26.75rem)] lg:items-start lg:gap-6">
        <div className="min-w-0">
          <section
            data-host-card
            aria-labelledby="host-name"
            className="overflow-hidden rounded-2xl border border-border bg-card"
          >
            <div className="flex flex-col gap-6 bg-linear-to-b from-accent/70 to-accent/20 px-6 py-6 md:flex-row md:items-center md:justify-between md:px-8">
              <div className="flex min-w-0 items-center gap-4">
                {host.photo ? (
                  <Image
                    src={host.photo}
                    alt={t("photo", { name: host.name })}
                    width={80}
                    height={80}
                    data-host-photo
                    className="size-20 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    data-host-initial
                    className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-accent-strong text-3xl font-bold text-primary"
                  >
                    {initialOf(host.name)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground">{t("role")}</p>
                  <h1
                    id="host-name"
                    className="mt-1 text-2xl font-bold break-words sm:text-[2rem] sm:leading-tight"
                    data-host-name
                  >
                    {host.name}
                  </h1>
                </div>
              </div>

              {hasRating || host.responseTime ? (
                <div className="flex flex-wrap items-center gap-5" data-host-stats>
                  {hasRating ? (
                    <div className="flex items-center gap-3" data-host-stat="rating">
                      <span className={tile}>
                        <StarIcon fill="none" stroke="currentColor" strokeWidth={1.75} />
                      </span>
                      <div>
                        <p className="text-xs text-muted-foreground" data-host-review-count>
                          {t("reviewCount", { count: host.reviewCount })}
                        </p>
                        <p
                          className="mt-1 flex items-center gap-1 text-base font-bold"
                          role="img"
                          aria-label={t("ratingOutOf", { rating: formatRating(host.rating) })}
                        >
                          <span dir="ltr" data-host-rating>
                            {formatRating(host.rating)}
                          </span>
                          <StarIcon className="size-4 text-highlight" />
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {hasRating && host.responseTime ? (
                    <span aria-hidden="true" className="hidden h-12 w-px bg-border sm:block" />
                  ) : null}
                  {host.responseTime ? (
                    <div className="flex items-center gap-3" data-host-stat="response">
                      <span className={tile}>
                        <ClockIcon />
                      </span>
                      <div>
                        <p className="text-xs text-muted-foreground">{t("responseLabel")}</p>
                        <p className="mt-1 text-base font-bold" data-host-response>
                          {ts(`responseTime.${host.responseTime}`)}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {host.about ? (
              <div className="border-t border-border px-6 py-6 md:px-8" data-host-about>
                <h2 className="text-lg font-bold">{t("about")}</h2>
                <p className="mt-3 text-sm leading-7 whitespace-pre-line text-muted-foreground">
                  {host.about}
                </p>
              </div>
            ) : null}
          </section>

          <section aria-labelledby="host-units" data-host-units className="mt-10">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 id="host-units" className="text-2xl font-bold">
                {t("units.title")}
              </h2>
              <HostUnitsSearch state={state} />
            </div>

            <div className="mt-6">
              {units.source === "error" ? (
                <div
                  role="alert"
                  data-host-units-state="error"
                  className="rounded-3xl border border-dashed border-border px-6 py-16 text-center"
                >
                  <p className="text-base font-bold">{t("units.error")}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{t("units.errorHint")}</p>
                  <Link
                    href={hostPageHref(path, state)}
                    className="mt-5 inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-bold text-primary hover:bg-accent-strong"
                  >
                    {t("units.retry")}
                  </Link>
                </div>
              ) : units.stays.length === 0 ? (
                <div
                  data-host-units-state="empty"
                  className="rounded-3xl border border-dashed border-border px-6 py-16 text-center"
                >
                  <p className="text-base font-bold">
                    {state.search ? t("units.noMatch") : t("units.empty")}
                  </p>
                </div>
              ) : (
                <ul
                  data-host-units-grid
                  className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 xl:gap-[1.1875rem]"
                >
                  {units.stays.map((stay, i) => (
                    <li key={stay.id} className="flex" data-host-unit={stay.id}>
                      <ListingCard stay={stay} className="w-full" priority={i < 3} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <HostPagination
              path={path}
              state={{ ...state, page: units.page }}
              count={units.pageCount}
            />
          </section>
        </div>

        <aside className="lg:sticky lg:top-28">
          <HostReviews rating={host.rating} count={host.reviewCount} reviews={host.reviews} />
        </aside>
      </div>
    </article>
  );
}
