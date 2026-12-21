import { isLocale } from "@withu/i18n";
import { notFound, redirect } from "next/navigation";
import { unitReviewsHref } from "@/lib/business/reviews";

type Props = { params: Promise<{ locale: string }> };

/** The reviews group opens on its first page, the unit reviews. */
export default async function BusinessReviewsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  redirect(`/${locale}${unitReviewsHref}`);
}
