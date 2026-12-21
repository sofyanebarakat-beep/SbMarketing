// Guard shared by send-client-report and send-devis: only an administrator may send, and only a well-formed e-mail.
// The public key of the website is accepted by Supabase's own "verify_jwt" check, so the check must be made here.
export class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export type Guard = {
  token: string;
  userId: (token: string) => Promise<string | null>; // checked by Supabase Auth
  isAdmin: () => Promise<boolean>; // is_platform_admin(), run as the caller
  quota: (userId: string) => Promise<{ allowed: boolean; retry_after?: number }>; // counts one e-mail
};
/** Refuses visitors and shops. Run before anything is read from the request. */
export async function requireAdmin(g: Guard): Promise<string> {
  const id = g.token ? await g.userId(g.token) : null;
  if (!id) throw new Refused(401, "Sign in as an administrator to send emails.");
  if (!await g.isAdmin()) throw new Refused(403, "Only an administrator can send emails.");
  return id;
}
export async function countEmail(g: Guard, userId: string) {
  const q = await g.quota(userId);
  if (!q.allowed) throw new Refused(429, `Too many emails sent. Try again in ${Math.max(1, Math.ceil((q.retry_after ?? 60) / 60))} min.`);
}

/** The JSON body, refused as soon as it is larger than the limit. */
export async function readBody(req: Request, maxBytes: number): Promise<Record<string, any>> {
  const parts: Uint8Array[] = []; let size = 0;
  const reader = req.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { await reader.cancel(); throw new Refused(413, "The email is too large."); }
    parts.push(value);
  }
  let body: unknown;
  try { body = JSON.parse(await new Blob(parts as BlobPart[]).text()); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Refused(400, "Invalid request.");
  return body as Record<string, any>;
}

// One address only: no list, no name, no line break, nothing that could add another recipient.
const ADDRESS = /^[^\s@,;:<>()[\]"\\]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z][a-z0-9-]*[a-z0-9]$/i;
export const isAddress = (v: unknown): v is string => typeof v === "string" && v.length <= 254 && ADDRESS.test(v);

const LIMITS: Record<string, number> = {
  to: 254, reply_to: 254, business_name: 200, contact_name: 200, language: 5, client_id: 60, month_label: 80, subject: 300, headline: 300,
  cta_label: 120, filename: 180, body: 50_000, summary: 50_000, html: 1_000_000, pdf_base64: 8 * 1024 * 1024,
};
const SCHEMES = ["http", "https", "mailto", "tel"];

function walk(value: unknown, key: string, depth: number) {
  if (depth > 6) throw new Refused(400, "Invalid request.");
  if (typeof value === "string") {
    if (value.length > (depth === 1 ? LIMITS[key] ?? 5_000 : 5_000)) throw new Refused(400, `The field “${key}” is too long.`);
    if (/url$/i.test(key)) {
      // Browsers ignore spaces and control characters inside a scheme ("java\nscript:").
      const scheme = value.replace(/[\u0000-\u0020]/g, "").match(/^([a-z][a-z0-9+.-]*):/i)?.[1].toLowerCase();
      if (scheme && !SCHEMES.includes(scheme)) throw new Refused(400, `The link in “${key}” is not allowed.`);
    }
  } else if (Array.isArray(value)) {
    if (value.length > 100) throw new Refused(400, `Too many items in “${key}”.`);
    for (const v of value) walk(v, key, depth + 1);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) walk(v, k, depth + 1);
  }
}
const TEXT = ["type", "to", "business_name", "contact_name", "language", "client_id", "reply_to", "subject", "headline", "body", "summary", "html", "month_label", "cta_label", "cta_url", "report_url", "view_online_url", "filename", "pdf_base64"];

/** Checks and cleans what the two functions have in common. A preview may still be incomplete. */
export function checkEmail(body: Record<string, any>) {
  for (const k of TEXT) {
    if (body[k] === null) delete body[k];
    if (body[k] !== undefined && typeof body[k] !== "string") throw new Refused(400, `The field “${k}” is invalid.`);
  }
  if (body.to) body.to = body.to.trim();
  if (body.reply_to) body.reply_to = body.reply_to.trim();
  walk(body, "", 0);
  if (body.subject) body.subject = body.subject.replace(/[\r\n]+/g, " ").trim();
  if (body.preview) return;
  if (!body.to || !body.business_name) throw new Refused(400, "Missing to or business_name");
  if (!isAddress(body.to)) throw new Refused(400, "The recipient’s email address is invalid.");
  if (body.reply_to && !isAddress(body.reply_to)) throw new Refused(400, "The reply address is invalid.");
}

export function checkPdf(base64: string) {
  if (!base64.startsWith("JVBERi") || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Refused(400, "The attached document is not a PDF.");
}

const MAX_FILE = 15 * 1024 * 1024;
const publicHost = (url: URL) => url.protocol === "https:" && !url.username && !url.port && !url.hostname.startsWith("[") &&
  !/^[\d.]+$/.test(url.hostname) && url.hostname.includes(".") && !/\.(internal|local|localhost)$/i.test(url.hostname);
/** Fetches a file to attach, from a public https address only. */
export async function attachment(file: { filename?: unknown; url?: unknown }, get: typeof fetch = fetch): Promise<{ filename: string; content: string }> {
  if (typeof file.url !== "string" || typeof file.filename !== "string") throw new Refused(400, "Invalid attachment.");
  const name = file.filename.replace(/[\u0000-\u001f/\\]/g, "-").slice(0, 180);
  let url: URL;
  try { url = new URL(file.url); } catch { throw new Refused(400, `The link of ${name} is invalid.`); }
  let res: Response | null = null;
  for (let hop = 0; hop < 5; hop++) { // redirects are followed here, so each address is checked
    if (!publicHost(url)) throw new Refused(400, `Attachment must be a public https link: ${name}`);
    res = await get(url, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) break;
    await res.body?.cancel();
    url = new URL(next, url); res = null;
  }
  if (!res?.ok) throw new Refused(400, `Could not fetch attachment ${name}`);
  let binary = "";
  const reader = res.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (binary.length + value.length > MAX_FILE) { await reader.cancel(); throw new Refused(400, `Attachment too large: ${name}`); }
    for (let i = 0; i < value.length; i += 8192) binary += String.fromCharCode(...value.subarray(i, i + 8192));
  }
  return { filename: name, content: btoa(binary) };
}
