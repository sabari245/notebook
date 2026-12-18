import {
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  createSession,
  parseCookies,
  refreshSession,
  validateSession,
  verifyAccessJwt,
} from "./_lib/auth";
import type { PagesContext } from "./_lib/types";

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Auth endpoints handle their own verification / cookie lifecycle
  if (url.pathname === "/auth/login" || url.pathname === "/auth/logout") {
    return next();
  }

  // Local development bypass (never configured in production)
  if (
    env.DEV_BYPASS_AUTH === "true" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1")
  ) {
    context.data.userEmail = env.ALLOWED_EMAIL || "dev@localhost";
    return next();
  }

  const cookies = parseCookies(request.headers.get("Cookie"));
  const cookieToken = cookies[SESSION_COOKIE_NAME];

  let session = await validateSession(env.DB, cookieToken, env.ALLOWED_EMAIL);
  let setCookieHeader: string | null = null;

  // Seamless upgrade: if a valid Cloudflare Access JWT header is present, mint a 90-day session
  if (!session) {
    const accessJwt = request.headers.get("Cf-Access-Jwt-Assertion");
    if (accessJwt) {
      const verified = await verifyAccessJwt(accessJwt, env);
      if (verified) {
        session = await createSession(
          env.DB,
          verified.email,
          request.headers.get("User-Agent"),
        );
        setCookieHeader = buildSessionCookie(session.token, url);
      }
    }
  }

  if (!session) {
    if (url.pathname.startsWith("/api/")) {
      return new Response(
        JSON.stringify({ error: "unauthorized", loginUrl: "/auth/login" }),
        {
          status: 401,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const nextTarget = `${url.pathname}${url.search}`;
    const loginUrl =
      nextTarget && nextTarget !== "/"
        ? `/auth/login?next=${encodeURIComponent(nextTarget)}`
        : "/auth/login";

    return new Response(null, {
      status: 302,
      headers: {
        Location: loginUrl,
        "Cache-Control": "no-store",
      },
    });
  }

  // Slide the 90-day inactivity window forward (throttled to once per hour)
  if (session.needsRefresh) {
    session = await refreshSession(env.DB, session);
    setCookieHeader = buildSessionCookie(session.token, url);
  }

  context.data.userEmail = session.email;
  context.data.session = session;

  const upstream = await next();
  const contentType = upstream.headers.get("Content-Type") ?? "";
  const isImmutableImage =
    url.pathname.startsWith("/api/images/") && request.method === "GET";
  const isPrivateDoc =
    !isImmutableImage &&
    (url.pathname.startsWith("/api/") || contentType.includes("text/html"));

  if (!setCookieHeader && !isPrivateDoc) {
    return upstream;
  }

  const response = new Response(upstream.body, upstream);
  if (setCookieHeader) {
    response.headers.append("Set-Cookie", setCookieHeader);
  }
  if (isPrivateDoc) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}
