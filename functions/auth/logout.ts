import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookie,
  deleteSession,
  parseCookies,
} from "../_lib/auth";
import type { PagesContext } from "../_lib/types";

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const cookies = parseCookies(request.headers.get("Cookie"));

  await deleteSession(env.DB, cookies[SESSION_COOKIE_NAME]);

  const clearCookie = buildClearSessionCookie(url);
  const logoutUrl = "/cdn-cgi/access/logout";

  if (request.method === "POST") {
    return new Response(JSON.stringify({ ok: true, logoutUrl }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Set-Cookie": clearCookie,
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: logoutUrl,
      "Set-Cookie": clearCookie,
      "Cache-Control": "no-store",
    },
  });
}
