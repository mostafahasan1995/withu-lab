import { readSession } from "@withu/auth";
import type { NextRequest } from "next/server";
import { env } from "@/env";
import { sessionConfig } from "@/lib/auth";

/**
 * Server-sent events proxy for the user's conversations (design A09 realtime). The backend's
 * `GET /realtime/stream` wants the token in the `Authorization` header, which a browser `EventSource`
 * cannot set; this same-origin route reads the signed-in ordinary user's session cookie, adds the
 * bearer token and pipes the upstream stream back. Only the user's own channels pass
 * (`private-conversation.<uuid>` and `private-user.<id>`), so it is not an open proxy.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHANNEL = /^private-(conversation|user)\.[\w-]{1,64}$/;

export async function GET(request: NextRequest): Promise<Response> {
  const session = await readSession(sessionConfig());
  if (session?.actor !== "ordinary") return new Response("Unauthorized", { status: 401 });

  const asked = (request.nextUrl.searchParams.get("channels") ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => CHANNEL.test(c));
  if (asked.length === 0) return new Response("No channels", { status: 400 });

  const upstream = `${env().API_URL.replace(/\/+$/, "")}/api/v1/realtime/stream?channels=${encodeURIComponent(
    asked.join(","),
  )}`;

  let response: Response;
  try {
    response = await fetch(upstream, {
      headers: { authorization: `Bearer ${session.accessToken}`, accept: "text/event-stream" },
      signal: request.signal,
      cache: "no-store",
    });
  } catch {
    return new Response("Upstream unavailable", { status: 502 });
  }
  if (!response.ok || !response.body) {
    return new Response("Upstream error", { status: 502 });
  }

  return new Response(response.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
