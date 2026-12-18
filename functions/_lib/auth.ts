import type { D1Database, Env, SessionInfo } from "./types";

export const SESSION_COOKIE_NAME = "notebook_session";
export const SESSION_TTL_DAYS = 90;
export const SESSION_TTL_SECONDS = SESSION_TTL_DAYS * 24 * 60 * 60;
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
export const SESSION_REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

interface AccessJwk extends JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
}

interface JwksCacheEntry {
  issuer: string;
  keys: AccessJwk[];
  fetchedAt: number;
}

let jwksCache: JwksCacheEntry | null = null;
const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;

export function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (name) {
      cookies[name] = value;
    }
  }
  return cookies;
}

export function buildSessionCookie(token: string, requestUrl: URL): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (requestUrl.protocol === "https:") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(requestUrl: URL): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (requestUrl.protocol === "https:") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function sanitizeNextPath(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed.startsWith("/auth/login") || trimmed.startsWith("/auth/logout")) {
    return "/";
  }
  return trimmed;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToBytes(segment);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function generateSessionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function fetchJwks(issuer: string, forceRefresh = false): Promise<AccessJwk[]> {
  const normalizedIssuer = issuer.replace(/\/+$/, "");
  const now = Date.now();
  if (
    !forceRefresh &&
    jwksCache &&
    jwksCache.issuer === normalizedIssuer &&
    now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS
  ) {
    return jwksCache.keys;
  }

  const res = await fetch(`${normalizedIssuer}/cdn-cgi/access/certs`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudflare Access certs: ${res.status}`);
  }
  const body = (await res.json()) as { keys?: AccessJwk[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  jwksCache = { issuer: normalizedIssuer, keys, fetchedAt: now };
  return keys;
}

export async function verifyAccessJwt(
  jwt: string | null | undefined,
  env: Env,
): Promise<{ email: string } | null> {
  if (!jwt || !env.ACCESS_ISSUER || !env.ACCESS_AUD || !env.ALLOWED_EMAIL) {
    return null;
  }

  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (!headerSeg || !payloadSeg || !sigSeg) return null;

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeBase64UrlJson<{
    iss?: string;
    aud?: string | string[];
    exp?: number;
    nbf?: number;
    email?: string;
  }>(payloadSeg);

  if (!header || !payload) return null;
  if (header.alg !== "RS256" || !header.kid) return null;

  const expectedIssuer = env.ACCESS_ISSUER.replace(/\/+$/, "");
  const tokenIssuer = typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
  if (tokenIssuer !== expectedIssuer) return null;

  const audList = Array.isArray(payload.aud)
    ? payload.aud
    : typeof payload.aud === "string"
      ? [payload.aud]
      : [];
  if (!audList.includes(env.ACCESS_AUD)) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
  if (typeof payload.nbf === "number" && payload.nbf > nowSec + 60) return null;

  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  if (!email || email.toLowerCase() !== env.ALLOWED_EMAIL.trim().toLowerCase()) {
    return null;
  }

  let keys = await fetchJwks(expectedIssuer, false);
  let jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchJwks(expectedIssuer, true);
    jwk = keys.find(k => k.kid === header.kid);
  }
  if (!jwk) return null;

  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const signingInput = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
    const signature = base64UrlToBytes(sigSeg);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signature,
      signingInput,
    );
    if (!valid) return null;
    return { email };
  } catch {
    return null;
  }
}

export async function createSession(
  db: D1Database,
  email: string,
  userAgent: string | null,
): Promise<SessionInfo> {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const ua = userAgent ? userAgent.slice(0, 256) : null;

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, email, created_at, last_seen_at, expires_at, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(tokenHash, email, now, now, expiresAt, ua)
    .run();

  // Opportunistically purge expired sessions
  await db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now).run();

  return {
    token,
    tokenHash,
    email,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    needsRefresh: false,
  };
}

export async function validateSession(
  db: D1Database,
  token: string | undefined,
  allowedEmail: string,
): Promise<SessionInfo | null> {
  if (!token || token.length < 20) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT token_hash, email, created_at, last_seen_at, expires_at
       FROM sessions
       WHERE token_hash = ?`,
    )
    .bind(tokenHash)
    .first<{
      token_hash: string;
      email: string;
      created_at: number;
      last_seen_at: number;
      expires_at: number;
    }>();

  if (!row) return null;

  const now = Date.now();
  if (row.expires_at <= now) {
    await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
    return null;
  }

  if (row.email.trim().toLowerCase() !== allowedEmail.trim().toLowerCase()) {
    return null;
  }

  return {
    token,
    tokenHash: row.token_hash,
    email: row.email,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
    expiresAt: row.expires_at,
    needsRefresh: now - row.last_seen_at >= SESSION_REFRESH_INTERVAL_MS,
  };
}

export async function refreshSession(
  db: D1Database,
  session: SessionInfo,
): Promise<SessionInfo> {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await db
    .prepare(
      `UPDATE sessions
       SET last_seen_at = ?, expires_at = ?
       WHERE token_hash = ?`,
    )
    .bind(now, expiresAt, session.tokenHash)
    .run();

  await db.prepare(`DELETE FROM sessions WHERE expires_at < ?`).bind(now).run();

  return {
    ...session,
    lastSeenAt: now,
    expiresAt,
    needsRefresh: false,
  };
}

export async function deleteSession(db: D1Database, token: string | undefined): Promise<void> {
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(tokenHash).run();
}
