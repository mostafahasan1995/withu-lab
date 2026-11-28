import { readSession } from "@withu/auth";
import { isLocale } from "@withu/i18n";
import { Button } from "@withu/ui";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { sessionConfig } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";

type Props = { params: Promise<{ locale: string }> };

/** Placeholder for the user dashboard; protected by ./layout.tsx and src/proxy.ts. */
export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const session = await readSession(sessionConfig());
  const t = await getTranslations("web.account");
  const ta = await getTranslations("common.auth");

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-10">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-muted-foreground">{t("subtitle")}</p>
      {session ? (
        <p className="text-sm">{ta("signedInAs", { actor: ta(`actors.${session.actor}`) })}</p>
      ) : null}
      <form action={logoutAction}>
        <input type="hidden" name="locale" value={locale} />
        <Button type="submit" variant="outline">
          {ta("signOut")}
        </Button>
      </form>
    </main>
  );
}
