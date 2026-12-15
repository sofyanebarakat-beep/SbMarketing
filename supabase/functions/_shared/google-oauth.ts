// Google Business Profile sign-in: every rule, without Supabase or Deno imports, so test/db/google-oauth.test.mjs can run it.
// Google tokens never leave this file except to Google and, for the refresh token, to Supabase Vault. No answer and no log contains one.

export const SCOPE = "https://www.googleapis.com/auth/business.manage";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const ACCOUNTS_URL = "https://mybusinessaccountmanagement.googleapis.com/v1/accounts";
const LOCATIONS_URL = "https://mybusinessbusinessinformation.googleapis.com/v1";
const REVIEWS_URL = "https://mybusiness.googleapis.com/v4";
const METRICS_URL = "https://businessprofileperformance.googleapis.com/v1";
const METRICS = ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
  "CALL_CLICKS", "WEBSITE_CLICKS", "BUSINESS_DIRECTION_REQUESTS"];
// The return page is the only accepted address: a Supabase address or a missing final "/" is reported as a wrong setting.
const REDIRECT = /^(https:\/\/stamup\.app|http:\/\/localhost(:\d+)?)\/loyalty\/google\/callback\/$/;

export type Deps = {
  env: (name: string) => string | undefined;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  rpc: (name: string, args: Record<string, unknown>) => Promise<any>; // with the service role
  isAdmin: () => Promise<boolean>;
  email: (to: string, subject: string, heading: string, text: string) => Promise<boolean>;
  mayRead: () => Promise<boolean>; // false in "Ouvrir l'espace" when the shop does not share its figures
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
  // "Client ID" and "Client secret": the names first used in Supabase. Accepted until the secrets are created again with the right names.
  const id = value("GOOGLE_CLIENT_ID") || value("Client ID"), secret = value("GOOGLE_CLIENT_SECRET") || value("Client secret"), redirect = value("GOOGLE_REDIRECT_URI");
  const missing: string[] = [];
  if (!id.endsWith(".apps.googleusercontent.com")) missing.push("GOOGLE_CLIENT_ID");
  if (!secret) missing.push("GOOGLE_CLIENT_SECRET");
  if (!REDIRECT.test(redirect)) missing.push("GOOGLE_REDIRECT_URI");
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
// The Super Admin may name a shop. For anybody else the shop always comes from the session, whatever the request says.
async function target(d: Deps): Promise<string> {
  const id = d.body.client_id;
  if (typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) && d.userId && await d.isAdmin()) return id;
  return owner(d);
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
  // The Super Admin may name a shop and use Stamup's own Google account. The module is checked by the database in both cases.
  const clientId = await target(d), c = ready(d), state = random(), verifier = random();
  await d.rpc("google_server_oauth_begin", { p_client_id: clientId, p_state_hash: hex(await sha256(state)), p_code_verifier: verifier, p_actor: d.userId });
  const url = new URL(AUTH_URL);
  for (const [key, value] of Object.entries({
    client_id: c.id, redirect_uri: c.redirect, response_type: "code", scope: `openid email ${SCOPE}`, state,
    access_type: "offline", prompt: "consent select_account", // consent: Google then always gives a refresh token
    code_challenge: base64url(await sha256(verifier)), code_challenge_method: "S256",
  })) url.searchParams.set(key, value);
  return { url: url.href };
}

// ---------- google-oauth-callback ----------
// Called by stamup.app/loyalty/google/callback/ with the Stamup session: the person who comes back from Google must be the one
// who started, so nobody can attach their Google account to another shop, or a victim's account to their own.
// A shop finishes for itself; the Super Admin for the shop named when starting, which the database remembers.
export async function callback(d: Deps) {
  if (!d.userId) throw new Refused("auth_required", 401);
  const text = (value: unknown) => typeof value === "string" && value.length <= 2048 ? value : "";
  const state = text(d.body.state), code = text(d.body.code);
  const hash = hex(await sha256(state)), started = state ? await d.rpc("google_server_oauth_client", { p_actor: d.userId, p_state_hash: hash }) : null;
  const byStamup = started ? started !== d.userId : await d.isAdmin();
  if (byStamup && !started) throw new Refused("invalid_state");
  if (byStamup && !await d.isAdmin()) throw new Refused("forbidden", 403); // no longer Super Admin
  const clientId: string = byStamup ? started : await owner(d), c = ready(d);
  const verifier = started ? await d.rpc("google_server_oauth_consume", { p_client_id: clientId, p_state_hash: hash }) : null;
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
    await d.rpc("google_server_save_connection", { p_client_id: clientId, p_account_id: account.id, p_account_email: account.email, p_scopes: scopes, p_refresh_token: r.data.refresh_token, p_by_stamup: byStamup });
  } catch (error) {
    // Not saved (module switched off meanwhile…): do not leave an access open that nobody can see. A shop already connected
    // with this account keeps it.
    if (!previous || changed) await revoke(d, clientId, account.id, r.data.refresh_token);
    throw error;
  }
  if (changed) await revoke(d, clientId, previous.account_id, oldToken);
  await d.rpc("google_server_log", { p_client_id: clientId, p_actor: d.userId, p_event: "google_connected" });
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

// ---------- Businesses of the Google account ----------
// Why Google refused, as a code. Before Google approves Stamup's access request, the quota is 0: that is neither the shop's
// fault nor a passing overload, so it has its own code.
export function apiFailure(status: number, data: any): string {
  const details: any[] = Array.isArray(data?.error?.details) ? data.error.details : [];
  const reasons = details.map((x) => x?.reason);
  if (reasons.includes("SERVICE_DISABLED")) return "api_disabled";
  if (reasons.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT")) return "scope_missing";
  if (status === 429) return details.some((x) => String(x?.metadata?.quota_limit_value) === "0") ? "api_approval_pending" : "google_rate_limited";
  if (status === 403) return "permission_denied";
  return status === 0 || status >= 500 ? "google_unavailable" : "google_error";
}
async function get(d: Deps, token: string, url: URL, count: { calls: number }): Promise<any> {
  count.calls++;
  let status = 0, data: any = {};
  try {
    const r = await d.fetch(url.href, { method: "GET", headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    data = await r.json().catch(() => ({})); status = r.status;
  } catch { /* status 0: no answer */ }
  if (status !== 200) throw new Refused(apiFailure(status, data), 502);
  return data;
}
async function pages(d: Deps, token: string, address: string, key: string, count: { calls: number }, limit = 60) {
  const items: any[] = [];
  let next = "", first: any = null;
  do {
    if (count.calls >= limit) return { items, first, complete: false }; // a very large account: nothing is deleted from a partial list
    const url = new URL(address); if (next) url.searchParams.set("pageToken", next);
    const data = await get(d, token, url, count);
    first ??= data;
    items.push(...(Array.isArray(data[key]) ? data[key] : []));
    next = typeof data.nextPageToken === "string" ? data.nextPageToken : "";
  } while (next);
  return { items, first, complete: true };
}
const line = (parts: unknown[]) => parts.filter(Boolean).join(", ") || null;
function business(account: string, x: any) {
  return {
    google_account_name: account, google_location_name: x.name, title: x.title ?? null,
    address: line([...(x.storefrontAddress?.addressLines ?? []), [x.storefrontAddress?.postalCode, x.storefrontAddress?.locality].filter(Boolean).join(" ")]),
    is_service_area: x.serviceArea?.businessType === "CUSTOMER_LOCATION_ONLY",
    service_area: line((x.serviceArea?.places?.placeInfos ?? []).map((p: any) => p.placeName)),
    phone: x.phoneNumbers?.primaryPhone ?? null, website_url: x.websiteUri ?? null, category: x.categories?.primaryCategory?.displayName ?? null,
    place_id: x.metadata?.placeId ?? null, maps_url: x.metadata?.mapsUri ?? null, review_url: x.metadata?.newReviewUri ?? null,
    is_verified: x.metadata?.hasVoiceOfMerchant === true,
  };
}
// Only Google decides which businesses a shop gets: the list is asked with that shop's own token and saved under that shop.
async function syncLocations(d: Deps, clientId: string, source: "manual" | "schedule"): Promise<"done" | "failed" | "too_soon"> {
  const sync = await d.rpc("google_server_locations_begin", { p_client_id: clientId, p_source: source });
  if (!sync) return "too_soon";
  const count = { calls: 0 };
  try {
    const token = await accessToken(d, clientId), found = new Map<string, unknown>();
    const accounts = await pages(d, token, `${ACCOUNTS_URL}?pageSize=20`, "accounts", count);
    let complete = accounts.complete;
    for (const { name } of accounts.items) {
      if (!/^accounts\/\d+$/.test(name)) continue;
      const list = await pages(d, token, `${LOCATIONS_URL}/${name}/locations?pageSize=100&readMask=name,title,storefrontAddress,serviceArea,phoneNumbers,websiteUri,categories,metadata`, "locations", count);
      complete = complete && list.complete;
      for (const x of list.items) if (/^locations\/\d+$/.test(x?.name) && !found.has(x.name)) found.set(x.name, business(name, x));
    }
    await d.rpc("google_server_locations_save", { p_client_id: clientId, p_connected_at: sync.connected_at, p_log_id: sync.log_id, p_locations: [...found.values()], p_complete: complete, p_api_calls: count.calls });
  } catch (error) {
    let code = error instanceof Refused ? error.code : "server_error";
    if (code === "invalid_grant") code = "token_refused"; // accessToken() already marked this authorization, and only this one
    await d.rpc("google_server_finish_sync", { p_log_id: sync.log_id, p_items: 0, p_api_calls: count.calls, p_error_code: code });
    if (code === "scope_missing") await d.rpc("google_server_token_checked", { p_client_id: clientId, p_connected_at: sync.connected_at, p_error_code: code });
    if (!(error instanceof Refused)) console.error("google locations", error instanceof Error ? error.message : "");
    return "failed";
  }
  return "done";
}

// ---------- Reviews, rating and statistics of the main business ----------
const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
function review(x: any) {
  const state = String(x.reviewReply?.reviewReplyState ?? "").toLowerCase();
  return {
    google_review_id: x.reviewId, reviewer_name: x.reviewer?.displayName ?? null, is_anonymous: x.reviewer?.isAnonymous === true,
    star_rating: STARS[x.starRating], comment: x.comment ?? null, review_created_at: x.createTime, review_updated_at: x.updateTime ?? x.createTime,
    reply_comment: x.reviewReply?.comment ?? null, reply_updated_at: x.reviewReply?.updateTime ?? null, reply_status: ["pending", "approved", "rejected"].includes(state) ? state : null,
  };
}
// Google gives the most recently changed first: "latest" reads only the first 50, every hour. Everything is read once a day.
async function readReviews(d: Deps, token: string, job: any, count: { calls: number }, latest = false) {
  const list = await pages(d, token, `${REVIEWS_URL}/${job.account}/${job.location}/reviews?pageSize=50`, "reviews", count, latest ? 1 : 60);
  const rows = list.items.filter((x) => x?.reviewId && STARS[x.starRating] && x.createTime).map(review);
  if (rows.length) await d.rpc("google_server_save_reviews", { p_location_id: job.location_id, p_reviews: rows });
  if (list.complete) await d.rpc("google_server_remove_missing_reviews", { p_location_id: job.location_id, p_full_sync_started_at: job.started_at });
  const total = Number(list.first?.totalReviewCount ?? 0), average = Number(list.first?.averageRating ?? 0);
  // Rating and total exactly as Google gives them, never calculated here.
  if (total === 0 || average >= 1) await d.rpc("google_server_save_reputation", { p_location_id: job.location_id, p_average_rating: total ? average : null, p_total_reviews: total });
  return rows.length;
}
// ---------- New reviews: alert, and automatic reply when the shop asked for it ----------
// The shop's own text. {prénom} becomes the first name, or disappears when Google gives none that looks like one.
export function replyText(texts: string[], name: string | null, seed: string) {
  const text = texts[[...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % texts.length], first = (name ?? "").trim().split(/\s+/)[0];
  return text.replace(/ ?\{pr[ée]nom\}/gi, /^\p{L}[\p{L}'’-]{1,20}$/u.test(first) ? (m) => (m[0] === " " ? " " : "") + first : "").replace(/ +([,.])/g, "$1").trim().slice(0, 4000);
}
async function publish(d: Deps, token: string, job: any, x: any): Promise<boolean> {
  const address = `${REVIEWS_URL}/${job.account}/${job.location}/reviews/${encodeURIComponent(x.google_review_id)}`;
  // Read again just before: a reply written on Google in the meantime is never replaced, and a removed or lowered rating gets none.
  const now = await get(d, token, new URL(address), { calls: 0 });
  if (now.reviewReply || !(STARS[now.starRating] >= 4)) return false;
  if (!await d.rpc("google_server_auto_reply_allowed", { p_review_id: x.id })) return false;
  const comment = replyText(x.texts, x.name, x.google_review_id);
  const r = await d.fetch(`${address}/reply`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ comment }), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Refused(apiFailure(r.status, await r.json().catch(() => ({}))), 502);
  await d.rpc("google_server_auto_reply_saved", { p_review_id: x.id, p_text: comment });
  return true;
}
async function newReviews(d: Deps, token: string, clientId: string, job: any) {
  const list: any[] = await d.rpc("google_server_take_new_reviews", { p_location_id: job.location_id });
  if (!list.length) return;
  let replied = 0, failed = 0;
  for (const x of list) if (x.auto) {
    try { if (await publish(d, token, job, x)) replied++; } catch (error) { failed++; console.error("google reply", error instanceof Refused ? error.code : "server_error"); } // one attempt only
  }
  const many = list.length > 1, title = many ? `${list.length} nouveaux avis Google` : "Nouvel avis Google";
  const body = [many ? `Vous avez reçu ${list.length} nouveaux avis sur votre fiche Google.` : "Vous avez reçu un nouvel avis sur votre fiche Google.",
    replied ? (replied > 1 ? `Stamup a publié ${replied} réponses automatiques avec vos textes.` : "Stamup a publié une réponse automatique avec votre texte.") : "",
    failed ? `${failed > 1 ? `${failed} réponses automatiques n’ont` : "Une réponse automatique n’a"} pas pu être publiée${failed > 1 ? "s" : ""} : répondez sur Google.` : ""].filter(Boolean).join(" ");
  const to = await d.rpc("google_server_notify_reviews", { p_client_id: clientId, p_title: title, p_body: body });
  if (to) await d.email(to, `${title} | Stamup`, title, body).catch(() => false); // never the review itself: e-mails leave Stamup
}
// Every hour: the latest reviews only.
async function syncLatest(d: Deps, clientId: string) {
  const job = await d.rpc("google_server_reviews_begin", { p_client_id: clientId }), count = { calls: 0 };
  if (!job) return;
  let items = 0, code: string | null = null;
  try {
    const token = await accessToken(d, clientId);
    items = await readReviews(d, token, job, count, true);
    await newReviews(d, token, clientId, job);
  } catch (error) {
    code = error instanceof Refused ? error.code : "server_error";
    if (code === "invalid_grant") code = "token_refused";
    if (!(error instanceof Refused)) console.error("google latest", error instanceof Error ? error.message : "");
  }
  await d.rpc("google_server_finish_sync", { p_log_id: job.log, p_items: items, p_api_calls: count.calls, p_error_code: code });
}
// Only the days Google really knows: nothing before its first figure, nor after its last one.
async function metrics(d: Deps, token: string, location: string, now: number, days: number, count: { calls: number }) {
  const url = new URL(`${METRICS_URL}/${location}:fetchMultiDailyMetricsTimeSeries`);
  for (const m of METRICS) url.searchParams.append("dailyMetrics", m);
  for (const [side, ago] of [["start_date", days - 1], ["end_date", 0]] as const) {
    const day = new Date(now - ago * 864e5);
    url.searchParams.set(`dailyRange.${side}.year`, String(day.getUTCFullYear())); url.searchParams.set(`dailyRange.${side}.month`, String(day.getUTCMonth() + 1)); url.searchParams.set(`dailyRange.${side}.day`, String(day.getUTCDate()));
  }
  const data = await get(d, token, url, count), rows: { metric_date: string; metric: string; value: number }[] = [];
  let first = "9", last = "";
  for (const group of data.multiDailyMetricTimeSeries ?? []) for (const series of group.dailyMetricTimeSeries ?? []) {
    if (!METRICS.includes(series.dailyMetric)) continue;
    for (const { date, value } of series.timeSeries?.datedValues ?? []) {
      const day = [date?.year, String(date?.month).padStart(2, "0"), String(date?.day).padStart(2, "0")].join("-");
      if (!/^\d{4}-\d\d-\d\d$/.test(day)) continue;
      if (value != null) { if (day > last) last = day; if (day < first) first = day; }
      rows.push({ metric_date: day, metric: series.dailyMetric, value: Number(value ?? 0) }); // Google leaves the value out when it is 0
    }
  }
  return { rows, first, last };
}
async function readMetrics(d: Deps, token: string, job: any, count: { calls: number }) {
  const { rows, last } = await metrics(d, token, job.location, Date.parse(job.started_at), 30, count);
  // Google publishes a few days late: the empty days at the end are not known yet, they are not zeros.
  const known = rows.filter((x) => x.metric_date <= last);
  if (known.length) await d.rpc("google_server_save_metrics", { p_location_id: job.location_id, p_metrics: known });
  return known.length;
}
// ---------- google-statistics ----------
// 18 months, the most Google keeps. One line per day: date, views, calls, website clicks, direction requests.
export async function statistics(d: Deps) {
  const clientId = await owner(d);
  if (!await d.mayRead()) throw new Refused("not_shared", 403);
  const location = await d.rpc("google_server_main_location", { p_client_id: clientId });
  if (!location) throw new Refused("location_required", 409);
  const { rows, first, last } = await metrics(d, await accessToken(d, clientId), location, Date.now(), 548, { calls: 0 }), days = new Map<string, number[]>();
  for (const x of rows) {
    if (x.metric_date < first || x.metric_date > last) continue;
    const line = days.get(x.metric_date) ?? [0, 0, 0, 0], i = ["CALL_CLICKS", "WEBSITE_CLICKS", "BUSINESS_DIRECTION_REQUESTS"].indexOf(x.metric) + 1;
    line[i] += x.value; days.set(x.metric_date, line); // the four kinds of views are added together
  }
  return { days: [...days].sort(([a], [b]) => a < b ? -1 : 1).map(([day, line]) => [day, ...line]) };
}
// Two separate Google services: one can fail without the other.
async function syncData(d: Deps, clientId: string, source: "manual" | "schedule"): Promise<boolean> {
  const job = await d.rpc("google_server_data_begin", { p_client_id: clientId, p_source: source });
  if (!job) return false;
  let token = "", refused: unknown = null;
  try { token = await accessToken(d, clientId); } catch (error) { refused = error; }
  for (const [log, read] of [[job.reviews_log, readReviews], [job.metrics_log, readMetrics]] as const) {
    const count = { calls: 0 };
    let items = 0, code: string | null = null;
    try { if (refused) throw refused; items = await read(d, token, job, count); if (read === readReviews) await newReviews(d, token, clientId, job); } catch (error) {
      code = error instanceof Refused ? error.code : "server_error";
      if (code === "invalid_grant") code = "token_refused"; // accessToken() already marked this authorization
      if (!(error instanceof Refused)) console.error("google data", error instanceof Error ? error.message : "");
    }
    await d.rpc("google_server_finish_sync", { p_log_id: log, p_items: items, p_api_calls: count.calls, p_error_code: code });
  }
  return true;
}
// ---------- google-locations ----------
export async function locations(d: Deps) {
  const clientId = await target(d);
  ready(d);
  const places = await syncLocations(d, clientId, "manual"), data = places !== "failed" && await syncData(d, clientId, "manual");
  if (places === "too_soon" && !data) throw new Refused("sync_too_soon", 429);
  return view(d, clientId); // a refusal by Google is in sync_error, with the businesses already known
}

// ---------- google-connection-status ----------
// Stamup's Google account manages several shops: a shop connected with it gets its own business only, and not that account's address.
async function view(d: Deps, clientId: string) {
  const con = await d.rpc("google_server_connection", { p_client_id: clientId });
  if (!con || con.status === "revoke_pending") return { status: "not_connected" };
  const state = await d.rpc("google_server_locations_state", { p_client_id: clientId }), hidden = con.by_stamup && d.userId === clientId;
  return { status: con.status, by_stamup: con.by_stamup, account_email: hidden ? null : con.account_email, connected_at: con.connected_at, last_error_code: con.last_error_code,
    ...state, locations: hidden ? state.locations.filter((l: any) => l.is_selected) : state.locations };
}
export async function status(d: Deps) {
  if (d.body.scope === "admin") { // is the platform configured? Names of missing settings, never the secret
    if (!d.userId || !await d.isAdmin()) throw new Refused("forbidden", 403);
    const c = config(d.env);
    // Both are public (they are in the address of Google's page). They let the Super Admin compare with Google Cloud.
    return { configured: c.ready, missing: c.missing, project_number: /^(\d+)-/.exec(c.id)?.[1] ?? null, redirect_uri: REDIRECT.test(c.redirect) ? c.redirect : null };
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
      else { await accessToken(d, row.client_id); done.checked++; if (await syncLocations(d, row.client_id, "schedule") !== "failed") await syncData(d, row.client_id, "schedule"); }
    } catch { done.failed++; } // recorded on the connection; the next shops continue
  }
  for (const row of await d.rpc("google_server_reviews_due", { p_limit: 50 })) await syncLatest(d, row).catch(() => {});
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
  const clientId = await target(d), existed = await d.rpc("google_server_connection", { p_client_id: clientId });
  // Google unreachable: the token and the data are deleted here anyway, and the shop is told where to remove the access itself.
  const result = await end(d, clientId, true);
  if (existed) await d.rpc("google_server_log", { p_client_id: clientId, p_actor: d.userId, p_event: "google_disconnected" });
  return { result: "disconnected", google_access: result };
}

// ---------- Errors sent to the browser: a code, never a detail ----------
export function refusal(error: unknown): { code: string; status: number } {
  if (error instanceof Refused) return { code: error.code, status: error.status };
  const message = error instanceof Error ? error.message : "";
  if (message === "owner_required" || message === "feature_not_enabled") return { code: message, status: 403 };
  if (message === "google_not_connected" || message === "google_access_not_active" || message === "google_connection_changed" || message === "connected_by_shop") return { code: message, status: 409 };
  return { code: "server_error", status: 500 };
}
