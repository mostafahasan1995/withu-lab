import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  clauseAnchor,
  formatDay,
  textBlocks,
  type Clause,
  type SitePage,
} from "@/lib/content/site-content";
import { ClauseNav } from "./clause-nav";
import { ContentHero, contentContainer, SavedTitle } from "./content-hero";

/** «آخر تحديث : 10/10/2026», at the far end of the card's head. Nothing before the first save. */
export async function UpdatedChip({ at }: { at: string | null }) {
  const t = await getTranslations("web.content");
  const day = formatDay(at);
  if (!day) return null;
  return (
    <p
      data-updated={day}
      className="inline-flex shrink-0 items-center rounded-md bg-muted px-3 py-1.5 text-[0.6875rem] text-muted-foreground"
    >
      {t.rich("updated", {
        date: day,
        b: (chunks) => (
          <bdi dir="ltr" className="ms-1 font-bold text-primary">
            {chunks}
          </bdi>
        ),
      })}
    </p>
  );
}

/** The white card of a content page: title, subtitle, the end chip, a rule, then the content. */
export function ContentCard({
  title,
  subtitle,
  aside,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8 lg:px-9 lg:pt-8 lg:pb-10",
        className,
      )}
    >
      <header className="flex flex-col items-start gap-3 border-b border-border pb-5 sm:flex-row sm:justify-between lg:pb-6">
        <div className="min-w-0">
          <h2 className="text-xl font-extrabold text-foreground md:text-2xl">{title}</h2>
          {subtitle ? (
            <p className="mt-2 text-[0.8125rem] leading-6 text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {aside}
      </header>
      {children}
    </article>
  );
}

/** A clause body as the admin typed it: paragraphs (line breaks kept) and bullet lists. */
function ClauseBody({ text }: { text: string }) {
  const blocks = textBlocks(text);
  if (!blocks.length) return null;
  return (
    <div
      dir="auto"
      className="mt-3 flex flex-col gap-2 ps-4 text-sm leading-7 text-muted-foreground"
    >
      {blocks.map((block, index) =>
        block.type === "paragraph" ? (
          <p key={index} className="whitespace-pre-line">
            {block.text}
          </p>
        ) : (
          <ul key={index} className="flex list-disc flex-col gap-1 ps-5 marker:text-highlight">
            {block.items.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

function ClauseItem({ clause }: { clause: Clause }) {
  const headingId = `${clauseAnchor(clause.number)}-title`;
  return (
    <section
      id={clauseAnchor(clause.number)}
      data-clause={clause.number}
      aria-labelledby={headingId}
      tabIndex={-1}
      className="scroll-mt-6 focus:outline-none"
    >
      <h3
        id={headingId}
        className="flex items-start gap-3 text-base leading-7 font-bold text-primary md:text-[1.0625rem]"
      >
        <span aria-hidden="true" className="mt-1.5 h-4 w-1 shrink-0 rounded-full bg-highlight" />
        <span dir="auto">
          {clause.number}. {clause.title}
        </span>
      </h3>
      <ClauseBody text={clause.description} />
    </section>
  );
}

/**
 * Terms and conditions / privacy policy (design A-04): the hero, the side list of clauses (it
 * jumps to a clause and follows the one in view; above the content on phones) and the white
 * card with the title, «آخر تحديث» and the numbered clauses.
 */
export async function PolicyPage({ page }: { page: SitePage & { key: "terms" | "privacy" } }) {
  const t = await getTranslations("web.content");
  const tp = await getTranslations(`web.content.${page.key}`);
  const hl = (chunks: ReactNode) => <span className="text-highlight">{chunks}</span>;

  return (
    <main className="flex-1 pb-16 lg:pb-[3.75rem]" data-content-page={page.key}>
      <ContentHero
        badge={page.heroBadge || t("badge")}
        title={
          page.heroTitle ? <SavedTitle title={page.heroTitle} /> : tp.rich("heroTitle", { hl })
        }
        description={page.heroDescription || tp("heroDescription")}
        colorFrom={page.colorFrom}
        colorTo={page.colorTo}
      />
      <div
        className={cn(
          contentContainer,
          "relative -mt-6 grid items-start gap-6 lg:grid-cols-[21.125rem_minmax(0,1fr)]",
        )}
      >
        {page.clauses.length ? (
          <ClauseNav
            label={t("contents")}
            items={page.clauses.map(({ number, title }) => ({ number, title }))}
          />
        ) : null}
        <ContentCard
          title={tp("title")}
          subtitle={tp("subtitle")}
          aside={<UpdatedChip at={page.updatedAt} />}
          className={page.clauses.length ? undefined : "lg:col-span-2"}
        >
          {page.clauses.length ? (
            <div className="mt-7 flex flex-col gap-7">
              {page.clauses.map((clause) => (
                <ClauseItem key={clause.id} clause={clause} />
              ))}
            </div>
          ) : (
            <p data-state="empty" className="mt-7 text-sm text-muted-foreground">
              {t("empty")}
            </p>
          )}
        </ContentCard>
      </div>
    </main>
  );
}

/** The backend did not answer: the hero (the page's default texts) and a short note. */
export async function ContentError({ page }: { page?: "terms" | "privacy" | "contact" }) {
  const t = await getTranslations("web.content");
  const hl = (chunks: ReactNode) => <span className="text-highlight">{chunks}</span>;
  const tp = page ? await getTranslations(`web.content.${page}`) : null;
  return (
    <main className="flex-1 pb-16 lg:pb-[3.75rem]" data-content-page={page ?? "general"}>
      <ContentHero
        badge={t("badge")}
        title={tp ? tp.rich("heroTitle", { hl }) : t("errorTitle")}
        description={tp ? tp("heroDescription") : ""}
        colorFrom={null}
        colorTo={null}
      />
      <div className={cn(contentContainer, "relative -mt-6")}>
        <p
          role="alert"
          data-state="error"
          className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-sm"
        >
          {t("error")}
        </p>
      </div>
    </main>
  );
}
