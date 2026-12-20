import "server-only";
import { readSession } from "@withu/auth";
import { defaultLocale, isLocale } from "@withu/i18n";
import { env } from "@/env";
import { sessionConfig } from "@/lib/auth";
import { PRODUCTS_EXPORT_API } from "@/lib/business/products";

/**
 * Streams the owner's products Excel export (GET business/exportProduct) from the backend with the
 * signed-in owner's bearer, as a same-origin attachment download. The business area is already
 * guarded by the proxy (session cookie) and by this check; the token never reaches the browser.
 */

const TIMEOUT_MS = 20_000;
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const empty = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const lang = isLocale(locale) ? locale : defaultLocale;
  const session = await readSession(sessionConfig());
  if (session?.actor !== "business") return empty(401);

  try {
    const upstream = await fetch(`${env().API_URL.replace(/\/+$/, "")}${PRODUCTS_EXPORT_API}`, {
      headers: { Authorization: `Bearer ${session.accessToken}`, lang },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return empty(upstream.status === 401 ? 401 : 502);
    }
    const bytes = await upstream.arrayBuffer();
    return new Response(bytes, {
      headers: {
        "Content-Type": XLSX,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": 'attachment; filename="products.xlsx"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return empty(502);
  }
}
