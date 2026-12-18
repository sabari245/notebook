export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }>;
  run(): Promise<{ success: boolean; meta?: Record<string, unknown> }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
  ACCESS_AUD: string;
  ACCESS_ISSUER: string;
  ALLOWED_EMAIL: string;
  DEV_BYPASS_AUTH?: string;
}

export interface SessionInfo {
  token: string;
  tokenHash: string;
  email: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  needsRefresh: boolean;
}

export interface AuthData {
  userEmail?: string;
  session?: SessionInfo;
}

export interface PagesContext<P extends Record<string, string> = Record<string, string>> {
  request: Request;
  env: Env;
  params: P;
  data: AuthData;
  next: () => Promise<Response>;
  waitUntil: (promise: Promise<unknown>) => void;
}

export interface NoteRow {
  id: string;
  filename: string;
  extension: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  deleted: number;
}
