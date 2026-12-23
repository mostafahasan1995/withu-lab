import { isLocale } from "@withu/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  PaymentDetailsView,
  PaymentMissing,
} from "@/components/business/payments/payments-details";
import { getPayment } from "@/lib/business/payments-data";

type Props = { params: Promise<{ locale: string; paymentId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "web.business.payments.details" });
  return { title: t("title"), robots: { index: false } };
}

/**
 * One customer payment of the owner (design A16 details): the summary and data cards, with the
 * copyable transfer reference and the "download notification" receipt. Another owner's or an
 * unknown id shows "not found". Guarded by the business layout.
 */
export default async function BusinessPaymentDetailsPage({ params }: Props) {
  const { locale, paymentId } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const result = await getPayment(locale, paymentId);
  return result.state === "ok" ? (
    <PaymentDetailsView payment={result.payment} />
  ) : (
    <PaymentMissing state={result.state} />
  );
}
