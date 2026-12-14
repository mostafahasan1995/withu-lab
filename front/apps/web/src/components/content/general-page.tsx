import { cn } from "@withu/ui";
import { getTranslations } from "next-intl/server";
import { contractEditorHtml } from "@/lib/business/contract-html";
import type { GeneralPage } from "@/lib/content/site-content";
import { ContentHero, contentContainer, SavedTitle } from "./content-hero";
import { ContentCard, UpdatedChip } from "./policy-page";

const bodyClass = cn(
  "mt-7 text-sm leading-7 break-words text-muted-foreground",
  "[&_h1]:my-3 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-primary [&_h2]:my-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-primary [&_h3]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-primary [&_h4]:font-bold [&_p]:my-2",
  "[&_ul]:my-2 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:ps-6 [&_li]:marker:text-highlight",
  "[&_blockquote]:my-3 [&_blockquote]:border-s-4 [&_blockquote]:border-highlight [&_blockquote]:ps-3",
  "[&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:text-xs [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:text-xs",
  "[&_mark]:rounded-sm [&_mark]:bg-highlight/40 [&_mark]:text-foreground [&_strong]:text-foreground",
);

/**
 * A general page (`/pages/{id}`, the `pages` table): the content pages' layout without the
 * clause list: the hero (title and subtitle) and the white card with the body. The body is
 * HTML or plain text; it is rebuilt from the contracts allow list (no script, style or event
 * attributes) before it is shown.
 */
export async function GeneralPageView({ page }: { page: GeneralPage }) {
  const t = await getTranslations("web.content");
  const html = page.body.trim() ? contractEditorHtml(page.body) : "";
  return (
    <main
      className="flex-1 pb-16 lg:pb-[3.75rem]"
      data-content-page="general"
      data-page-id={page.id}
    >
      <ContentHero
        badge={t("badge")}
        title={<SavedTitle title={page.title || page.name} />}
        description={page.subTitle}
        colorFrom={null}
        colorTo={null}
      />
      <div className={cn(contentContainer, "relative -mt-6")}>
        <ContentCard title={page.name || page.title} aside={<UpdatedChip at={page.updatedAt} />}>
          {html ? (
            <div
              dir="auto"
              className={bodyClass}
              data-page-body
              // Clean HTML only: rebuilt from the contracts allow list, no style or event attributes.
              dangerouslySetInnerHTML={{ __html: html }}
            />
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
