// Google Business Profile sign-in: every rule, without Supabase or Deno imports, so test/db/google-oauth.test.mjs can run it.
// Google tokens never leave this file except to Google and, for the refresh token, to Supabase Vault. No answer and no log contains one.

export const SCOPE = "https://www.googleapis.com/auth/business.manage";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

export type Deps = {
  env: (name: string) => string | undefined;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  rpc: (name: string, args: Record<string, unknown>) => Promise<any>; // with the service role
  isAdmin: () => Promise<boolean>;
  userId: string | null; // checked by Supabase Auth, never read from the request body
  cronSecret: string | null;
  body: Record<string, unknown>;
};
export class Refused extends Error {
  code: string; status: number;
  constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; }
}

// ---------- Configuration ----------
export function config(env: Deps["env"]) {
  const value = (name: string) => (env(name) || "").trim();
  const id = value("GOOGLE_CLIENT_ID"), secret = value("GOOGLE_CLIENT_SECRET"), redirect = value("GOOGLE_REDIRECT_URI");
  const missing: string[] = [];
  if (!id.endsWith(".apps.googleusercontent.com")) missing.push("GOOGLE_CLIENT_ID");
  if (!secret) missing.push("GOOGLE_CLIENT_SECRET");
  if (!/^(https:\/\/|http:\/\/localhost(:\d+)?\/)/.test(redirect)) missing.push("GOOGLE_REDIRECT_URI");
  return { id, secret, redirect, missing, ready: !missing.length };
}
function ready(d: Deps) {
  const c = config(d.env);
  if (!c.ready) throw new Refused("configuration_required", 503);
  return c;
}

// ---------- Small tools ----------
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const errorCode = (value: unknown) => typeof value === "string" && /^[a-z0-9_]{1,60}$/.test(value) ? value : "google_error";

async function owner(d: Deps): Promise<string> {
  if (!d.userId) throw new Refused("auth_required", 401);
  await d.rpc("google_server_authorize", { p_client_id: d.userId }); // owner of the shop, paid module on
  return d.userId;
}
async function post(d: Deps, url: string, form: Record<string, string>): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const r = await d.fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form), signal: AbortSignal.timeout(10000) });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
  } catch { return { ok: false, status: 0, data: { error: "google_unavailable" } }; }
}
const failure = (r: { status: number; data: any }) => r.status === 0 || r.status === 429 || r.status >= 500 ? "google_unavailable" : errorCode(r.data?.error);

// True when Google no longer accepts this token. Another shop using the same Google account keeps its access.
async function revoke(d: Deps, clientId: string, accountId: string, token: string | null): Promise<"revoked" | "kept" | "failed"> {
  if (await d.rpc("google_server_account_shared", { p_account_id: accountId, p_client_id: clientId })) return "kept";
  if (!token) return "revoked";
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await post(d, REVOKE_URL, { token });
    if (r.ok || (r.status === 400 && r.data?.error === "invalid_token")) return "revoked"; // invalid: already revoked by the shop
  }
  return "failed";
}

// The ID token comes straight from Google over HTTPS, so its content is checked but not its signature (OpenID Connect 3.1.3.7).
function identity(idToken: unknown, clientId: string): { id: string; email: string | null } {
  try {
    const part = String(idToken).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (x) => x.charCodeAt(0))));
    if (c.aud === clientId && /^(https:\/\/)?accounts\.google\.com$/.test(c.iss) && c.exp * 1000 > Date.now() && c.sub) return { id: String(c.sub), email: c.email ? String(c.email).slice(0, 254) : null };
  } catch { /* refused below */ }
  throw new Refused("invalid_identity", 502);
}

// ---------- google-oauth-start ----------
export async function start(d: Deps) {
  const clientId = await owner(d), c = ready(d), state = random(), verifier = random();
  await d.rpc("google_server_oauth_begin", { p_client_id: clientId, p_state_hash: hex(await sha256(state)), p_code_verifier: verifier });
  const url = new URL(AUTH_URL);
  for (const [key, value] of Object.entries({
    client_id: c.id, redirect_uri: c.redirect, response_type: "code", scope: `openid email ${SCOPE}`, state,
    access_type: "offline", prompt: "consent select_account", // consent: Google then always gives a refresh token
    code_challenge: base64url(await sha256(verifier)), code_challenge_method: "S256",
  })) url.searchParams.set(key, value);
  return { url: url.href };
}

// ---------- google-oauth-callback ----------
// Called by stamup.app/loyalty/google/callback/ with the shop's Stamup session: the account that comes back from Google must be
// the one that started, so nobody can attach their Google account to another shop, or a victim's account to their own.
export async function callback(d: Deps) {
  const clientId = await owner(d), c = ready(d);
  const text = (value: unknown) => typeof value === "string" && value.length <= 2048 ? value : "";
  const state = text(d.body.state), code = text(d.body.code);
  const verifier = state ? await d.rpc("google_server_oauth_consume", { p_client_id: clientId, p_state_hash: hex(await sha256(state)) }) : null;
  if (!verifier) throw new Refused("invalid_state");
  if (d.body.error === "access_denied") return { result: "cancelled" };
  if (d.body.error || !code) throw new Refused(errorCode(d.body.error));

  const r = await post(d, TOKEN_URL, { grant_type: "authorization_code", code, client_id: c.id, client_secret: c.secret, redirect_uri: c.redirect, code_verifier: verifier });
  if (!r.ok) throw new Refused(failure(r), 502);
  const scopes = String(r.data.scope || "").split(" ").filter(Boolean);
  if (!scopes.includes(SCOPE)) throw new Refused("scope_missing"); // the box was left unticked on Google's page
  if (!r.data.refresh_token) throw new Refused("refresh_token_missing", 502);
  const account = identity(r.data.id_token, c.id);

  const previous = await d.rpc("google_server_connection", { p_client_id: clientId });
  const changed = previous && previous.account_id !== account.id;
  const oldToken = changed ? await d.rpc("google_server_refresh_token", { p_client_id: clientId, p_for_revocation: true }) : null;
  try {
    await d.rpc("google_server_save_connection", { p_client_id: clientId, p_account_id: account.id, p_account_email: account.email, p_scopes: scopes, p_refresh_token: r.data.refresh_token });
  } catch (error) {
    // Not saved (module switched off meanwhile…): do not leave an access open that nobody can see. A shop already connected
    // with this account keeps it.
    if (!previous || changed) await revoke(d, clientId, account.id, r.data.refresh_token);
    throw error;
  }
  if (changed) await revoke(d, clientId, previous.account_id, oldToken);
  await d.rpc("google_server_log", { p_client_id: clientId, p_actor: clientId, p_event: "google_connected" });
  return { result: "connected" };
}

// ---------- Access token (server only: the synchronization of the next step uses this) ----------
export async function accessToken(d: Deps, clientId: string): Promise<string> {
  const c = ready(d), con = await d.rpc("google_server_connection", { p_client_id: clientId });
  if (!con) throw new Refused("google_not_connected", 409);
  const token = await d.rpc("google_server_refresh_token", { p_client_id: clientId }); // refused when the module is off
  const r = await post(d, TOKEN_URL, { grant_type: "refresh_token", refresh_token: token || "", client_id: c.id, client_secret: c.secret });
  let error: string | null = r.ok && r.data.access_token ? null : failure(r);
  if (!error && r.data.scope && !String(r.data.scope).split(" ").includes(SCOPE)) error = "scope_missing";
  await d.rpc("google_server_token_checked", { p_client_id: clientId, p_connected_at: con.connected_at, p_error_code: error });
  if (error) throw new Refused(error, 502);
  return r.data.access_token;
}

// ---------- google-connection-status ----------
async function view(d: Deps, clientId: string) {
  const con = await d.rpc("google_server_connection", { p_client_id: clientId });
  if (!con || con.status === "revoke_pending") return { status: "not_connected" };
  return { status: con.status, account_email: con.account_email, connected_at: con.connected_at, last_error_code: con.last_error_code };
}
export async function status(d: Deps) {
  if (d.body.scope === "admin") { // is the platform configured? Names of missing settings only, never a value
    if (!d.userId || !await d.isAdmin()) throw new Refused("forbidden", 403);
    const c = config(d.env);
    return { configured: c.ready, missing: c.missing };
  }
  const clientId = await owner(d);
  if (!config(d.env).ready) return { status: "configuration_required" };
  const con = await d.rpc("google_server_connection", { p_client_id: clientId });
  // An access removed on Google's side shows here at the latest one hour later.
  if (con?.status === "connected" && Date.parse(con.last_checked_at || con.connected_at) < Date.now() - 36e5) await accessToken(d, clientId).catch(() => {});
  return view(d, clientId);
}

// ---------- google-token-refresh ----------
// A shop checks its own connection; the hourly job (x-cron-secret) checks them all. The access token is never in the answer.
export async function refresh(d: Deps) {
  if (d.cronSecret === null) {
    const clientId = await owner(d);
    ready(d);
    await accessToken(d, clientId).catch((error) => { if (!(error instanceof Refused)) throw error; });
    return view(d, clientId);
  }
  const expected = d.env("GOOGLE_CRON_SECRET") || "";
  if (expected.length < 20 || hex(await sha256(d.cronSecret)) !== hex(await sha256(expected))) throw new Refused("forbidden", 403);
  ready(d);
  const done = { checked: 0, failed: 0, revoked: 0 };
  for (const row of await d.rpc("google_server_connections_to_check", { p_limit: 50 })) {
    try {
      if (row.status === "revoke_pending") { if ((await end(d, row.client_id)) !== "failed") done.revoked++; else done.failed++; }
      else { await accessToken(d, row.client_id); done.checked++; }
    } catch { done.failed++; } // recorded on the connection; the next shops continue
  }
  return done;
}

// ---------- google-disconnect ----------
async function end(d: Deps, clientId: string, force = false) {
  const con = await d.rpc("google_server_connection", { p_client_id: clientId });
  if (!con) return "revoked";
  const result = await revoke(d, clientId, con.account_id, await d.rpc("google_server_refresh_token", { p_client_id: clientId, p_for_revocation: true }));
  if (result !== "failed" || force) await d.rpc("google_server_disconnect", { p_client_id: clientId });
  return result;
}
export async function disconnect(d: Deps) {
  const clientId = await owner(d), existed = await d.rpc("google_server_connection", { p_client_id: clientId });
  // Google unreachable: the token and the data are deleted here anyway, and the shop is told where to remove the access itself.
  const result = await end(d, clientId, true);
  if (existed) await d.rpc("google_server_log", { p_client_id: clientId, p_actor: clientId, p_event: "google_disconnected" });
  return { result: "disconnected", google_access: result };
}

// ---------- Errors sent to the browser: a code, never a detail ----------
export function refusal(error: unknown): { code: string; status: number } {
  if (error instanceof Refused) return { code: error.code, status: error.status };
  const message = error instanceof Error ? error.message : "";
  if (message === "owner_required" || message === "feature_not_enabled") return { code: message, status: 403 };
  if (message === "google_not_connected" || message === "google_access_not_active") return { code: message, status: 409 };
  return { code: "server_error", status: 500 };
}
