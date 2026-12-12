// Creates or refreshes one Google Wallet loyalty pass for a customer.
// The public card tokens authorize the request; Google credentials never leave this server.
import { createClient } from "npm:@supabase/supabase-js@2";
import { importPKCS8, SignJWT } from "npm:jose@6";

const cors = {
  "Access-Control-Allow-Origin": "https://www.sbmarketing.fr",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const SITE = "https://www.sbmarketing.fr";
const WALLET_API = "https://walletobjects.googleapis.com/walletobjects/v1";
const PUSH_FN = "https://juoyoqcmpqkcwsdtanhv.supabase.co/functions/v1/loyalty-push";

type Credentials = { client_email: string; private_key: string };

function safeId(value: unknown) {
  return String(value || "").replace(/[^A-Za-z0-9._-]/g, "_");
}
function color(value: unknown) {
  return /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : "#111827";
}
function credentials(): Credentials {
  const encoded = Deno.env.get("GOOGLE_WALLET_CREDENTIALS_B64") || "";
  if (!encoded) throw new Error("wallet_credentials_missing");
  const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))));
  if (!parsed.client_email || !parsed.private_key) throw new Error("wallet_credentials_invalid");
  return parsed;
}
async function googleAccessToken(creds: Credentials, key: CryptoKey) {
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/wallet_object.issuer" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(creds.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) throw new Error(`google_auth_${response.status}`);
  return String(body.access_token);
}
async function upsert(kind: "loyaltyClass" | "loyaltyObject", id: string, value: Record<string, unknown>, accessToken: string) {
  const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
  const itemUrl = `${WALLET_API}/${kind}/${encodeURIComponent(id)}`;
  const existing = await fetch(itemUrl, { headers });
  const updateValue = { ...value };
  delete updateValue.reviewStatus;
  const response = existing.status === 404
    ? await fetch(`${WALLET_API}/${kind}`, { method: "POST", headers, body: JSON.stringify(value) })
    : await fetch(itemUrl, { method: "PATCH", headers, body: JSON.stringify(updateValue) });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    console.error("Google Wallet", kind, response.status, detail);
    throw new Error(`google_wallet_${kind}_${response.status}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.token || ""), memberToken = String(body.member || "");
    if (!/^[\w-]{8,100}$/.test(token) || !/^[\w-]{8,200}$/.test(memberToken)) return json({ error: "invalid_request" }, 400);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data: program } = await db.from("loyalty_programs")
      .select("id,establishment_id,name,primary_color,butcher_profiles(business_name,logo_url)")
      .eq("public_token", token).eq("status", "active").maybeSingle();
    if (!program) return json({ error: "not_found" }, 404);
    const { data: membership } = await db.from("loyalty_memberships")
      .select("id,first_name,last_name,points_balance,status")
      .eq("establishment_id", program.establishment_id).eq("member_token", memberToken).eq("status", "active").maybeSingle();
    if (!membership) return json({ error: "not_found" }, 404);
    const { data: version } = await db.from("loyalty_program_versions")
      .select("points_required,reward_description,terms").eq("program_id", program.id)
      .order("version", { ascending: false }).limit(1).maybeSingle();

    // Supabase returns a single related profile for this one-to-one relationship.
    const profile = (program.butcher_profiles || {}) as { business_name?: string; logo_url?: string };
    const business = String(profile.business_name || program.name || "Stamup").slice(0, 60);
    const points = Math.max(0, Number(membership.points_balance) || 0);
    const required = Math.max(1, Number(version?.points_required) || 10);
    const reward = String(version?.reward_description || "Votre récompense fidélité").slice(0, 500);
    const issuerId = Deno.env.get("GOOGLE_WALLET_ISSUER_ID") || "";
    if (!/^\d+$/.test(issuerId)) throw new Error("wallet_issuer_missing");
    const classId = `${issuerId}.merchant_${safeId(program.id)}`;
    const objectId = `${issuerId}.member_${safeId(membership.id)}`;
    const icon = `${PUSH_FN}?icon=1&token=${encodeURIComponent(token)}&s=512`;
    const cardUrl = `${SITE}/loyalty/card/?token=${encodeURIComponent(token)}&view=1&m=${encodeURIComponent(memberToken)}`;
    const image = (uri: string, description: string) => ({
      sourceUri: { uri },
      contentDescription: { defaultValue: { language: "fr-FR", value: description } },
    });
    const loyaltyClass = {
      id: classId,
      issuerName: business,
      reviewStatus: "UNDER_REVIEW",
      programName: String(program.name || "Carte de fidélité").slice(0, 60),
      programLogo: image(icon, `Logo ${business}`),
      hexBackgroundColor: color(program.primary_color),
      homepageUri: { uri: cardUrl, description: business },
    };
    const fullName = [membership.first_name, membership.last_name].filter(Boolean).join(" ").trim() || "Client";
    const loyaltyObject = {
      id: objectId,
      classId,
      state: "ACTIVE",
      accountId: safeId(membership.id),
      accountName: fullName.slice(0, 60),
      loyaltyPoints: { label: "Tampons", balance: { string: String(points) } },
      barcode: { type: "QR_CODE", value: memberToken, alternateText: `${points} / ${required}` },
      textModulesData: [
        { id: "progress", header: "Votre progression", body: `${points} tampon${points > 1 ? "s" : ""} sur ${required}` },
        { id: "reward", header: "Votre récompense", body: reward },
      ],
      linksModuleData: { uris: [{ id: "card", uri: cardUrl, description: "Ouvrir ma carte Stamup" }] },
    };

    const creds = credentials();
    const key = await importPKCS8(creds.private_key, "RS256");
    const accessToken = await googleAccessToken(creds, key);
    await upsert("loyaltyClass", classId, loyaltyClass, accessToken);
    await upsert("loyaltyObject", objectId, loyaltyObject, accessToken);
    const now = Math.floor(Date.now() / 1000);
    const saveJwt = await new SignJWT({
      typ: "savetowallet",
      origins: [SITE],
      payload: { loyaltyObjects: [loyaltyObject] },
    }).setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(creds.client_email).setAudience("google").setIssuedAt(now).sign(key);
    return json({ saveUrl: `https://pay.google.com/gp/v/save/${saveJwt}` });
  } catch (error) {
    console.error("loyalty-wallet", String((error as Error)?.message || error).slice(0, 300));
    return json({ error: "wallet_unavailable" }, 500);
  }
});
