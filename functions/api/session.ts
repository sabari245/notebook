import { SESSION_TTL_DAYS } from "../_lib/auth";
import type { PagesContext } from "../_lib/types";

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { session, userEmail } = context.data;
  return new Response(
    JSON.stringify({
      email: session?.email ?? userEmail ?? null,
      createdAt: session?.createdAt ?? null,
      lastSeenAt: session?.lastSeenAt ?? null,
      expiresAt: session?.expiresAt ?? null,
      ttlDays: SESSION_TTL_DAYS,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
