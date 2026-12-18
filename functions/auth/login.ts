import {
  SESSION_COOKIE_NAME,
  buildSessionCookie,
  createSession,
  deleteSession,
  parseCookies,
  sanitizeNextPath,
  verifyAccessJwt,
} from "../_lib/auth";
import type { PagesContext } from "../_lib/types";

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const nextPath = sanitizeNextPath(url.searchParams.get("next"));
  const cookies = parseCookies(request.headers.get("Cookie"));

  // Allow local dev sign-in when DEV_BYPASS_AUTH=true on localhost
  if (
    env.DEV_BYPASS_AUTH === "true" &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1")
  ) {
    const email = env.ALLOWED_EMAIL || "dev@localhost";
    const session = await createSession(
      env.DB,
      email,
      request.headers.get("User-Agent"),
    );
    return new Response(null, {
      status: 302,
      headers: {
        Location: nextPath,
        "Set-Cookie": buildSessionCookie(session.token, url),
        "Cache-Control": "no-store",
      },
    });
  }

  const accessJwt =
    request.headers.get("Cf-Access-Jwt-Assertion") ?? cookies["CF_Authorization"];

  const verified = await verifyAccessJwt(accessJwt, env);
  if (!verified) {
    return new Response(
      `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sign in required · Notepad</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #23252a; color: #e8e6e3; font-family: system-ui, sans-serif; }
    main { max-width: 24rem; padding: 1.75rem; background: #2c2e33; border: 1px solid #3f424a; border-radius: 10px; text-align: center; }
    h1 { margin: 0 0 0.5rem; font-size: 1.15rem; }
    p { margin: 0 0 1.25rem; color: #8b8f98; font-size: 0.9rem; line-height: 1.5; }
    a { display: inline-block; padding: 0.55rem 1rem; border-radius: 6px; background: #c4784a; color: #1a1b1f; font-weight: 600; text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <h1>Sign in required</h1>
    <p>Cloudflare Access verification did not succeed for this account.</p>
    <a href="/auth/login">Try again</a>
  </main>
</body>
</html>`,
      {
        status: 403,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      },
    );
  }

  // Rotate any previous session cookie so old tokens don't linger
  if (cookies[SESSION_COOKIE_NAME]) {
    await deleteSession(env.DB, cookies[SESSION_COOKIE_NAME]);
  }

  const session = await createSession(
    env.DB,
    verified.email,
    request.headers.get("User-Agent"),
  );

  return new Response(null, {
    status: 302,
    headers: {
      Location: nextPath,
      "Set-Cookie": buildSessionCookie(session.token, url),
      "Cache-Control": "no-store",
    },
  });
}
