import { isLocale } from "@withu/i18n";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ContactPage } from "@/components/content/contact-page";
import { ContentError } from "@/components/content/policy-page";
import { policyMetadata, type RouteProps } from "@/components/content/routes";
import { getSitePage } from "@/lib/content/data";

export const generateMetadata = policyMetadata("contact");

/** Contact us (design A-04): the hero, the message form and the saved contact details. */
export default async function ContactRoute({ params }: RouteProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getSitePage(locale, "contact");
  if (result.state === "error") return <ContentError page="contact" />;
  return <ContactPage page={result.page} locale={locale} />;
}
