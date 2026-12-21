// Issues Google Wallet loyalty passes and automatically refreshes saved passes.
import { createClient } from "npm:@supabase/supabase-js@2";
import { importPKCS8, SignJWT } from "npm:jose@6";

const ALLOWED_ORIGINS = new Set([
  "https://stamup.app",
  "https://www.stamup.app",
  "https://www.sbmarketing.fr",
  "https://sbmarketing.fr",
  "capacitor://localhost",
  "http://localhost",
]);
const corsFor = (req: Request) => {
  const origin = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin)
      ? origin
      : "https://stamup.app",
    "Access-Control-Allow-Headers":
      "content-type, authorization, apikey, x-client-info, x-cron-secret",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};
const json = (req: Request, data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsFor(req),
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
const SITE = "https://stamup.app",
  API = "https://walletobjects.googleapis.com/walletobjects/v1";
const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
type Credentials = { client_email: string; private_key: string };
type QueueItem = {
  membership_id: string;
  reason: string;
  notify: boolean;
  attempts: number;
};
const safeId = (v: unknown) => String(v || "").replace(/[^A-Za-z0-9._-]/g, "_");
const rasterUrl = (v: unknown) => {
  const s = String(v || "").trim();
  return /^https:\/\/[^\s]+\.(png|jpe?g|webp)(\?.*)?$/i.test(s) ? s : "";
};

function credentials(): Credentials {
  const encoded = Deno.env.get("GOOGLE_WALLET_CREDENTIALS_B64") || "";
  if (!encoded) throw new Error("wallet_credentials_missing");
  const parsed = JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    ),
  );
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("wallet_credentials_invalid");
  }
  return parsed;
}
async function accessToken(creds: Credentials, key: CryptoKey) {
  const now = Math.floor(Date.now() / 1000),
    assertion = await new SignJWT({
      scope: "https://www.googleapis.com/auth/wallet_object.issuer",
    }).setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(
      creds.client_email,
    ).setAudience("https://oauth2.googleapis.com/token").setIssuedAt(now)
      .setExpirationTime(now + 3600).sign(key),
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    }),
    body = await response.json();
  if (!response.ok || !body.access_token) {
    throw new Error(`google_auth_${response.status}`);
  }
  return String(body.access_token);
}
async function upsert(
  kind: "loyaltyClass" | "loyaltyObject",
  id: string,
  value: Record<string, unknown>,
  token: string,
) {
  const headers = {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },


    url = `${API}/${kind}/${encodeURIComponent(id)}`,
    existing = await fetch(url, { headers });
  const response = existing.status === 404
    ? await fetch(`${API}/${kind}`, {
      method: "POST",
      headers,
      body: JSON.stringify(value),
    })
    : await fetch(url, {
      method: "PATCH",
      headers,
      body: JSON.stringify(value),
    });

  if (!response.ok) {
    console.error(
      "Google Wallet",
      kind,
      response.status,
      (await response.text()).slice(0, 500),
    );
    throw new Error(`google_wallet_${kind}_${response.status}`);
  }
}
async function meaningfulMessage(
  objectId: string,
  message: { header: string; body: string; kind: string },
  token: string,
) {
  const response = await fetch(
    `${API}/loyaltyObject/${encodeURIComponent(objectId)}/addMessage`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          header: message.header,
          body: message.body,
          id: `${message.kind}_${Date.now()}`,
          messageType: "TEXT_AND_NOTIFY",
        },
      }),
    },
  );
  if (!response.ok) {
    console.error(
      "Wallet message",
      response.status,
      (await response.text()).slice(0, 300),
    );
    return false;
  }
  return true;
}

async function passData(id: string) {
  const { data: m } = await db.from("loyalty_memberships").select(
    "id,establishment_id,member_token,first_name,last_name,points_balance,status",
  ).eq("id", id).maybeSingle();
  if (!m) throw new Error("membership_not_found");
  const { data: p } = await db.from("loyalty_programs").select(
    "id,establishment_id,public_token,name,primary_color,status,butcher_profiles(business_name,logo_url,image_url,latitude,longitude)",
  ).eq("establishment_id", m.establishment_id).maybeSingle();
  if (!p) throw new Error("program_not_found");
  const { data: v } = await db.from("loyalty_program_versions").select(
      "points_required,reward_description,terms",
    ).eq("program_id", p.id).order("version_number", { ascending: false })
      .limit(1).maybeSingle(),
    { data: s } = await db.from("loyalty_wallet_settings").select(
      "enabled,notify_points,notify_rewards",
    ).eq("establishment_id", m.establishment_id).maybeSingle(),
    { count: r } = await db.from("loyalty_rewards").select("id", {
      count: "exact",
      head: true,
    }).eq("membership_id", m.id).eq("status", "available").eq("is_test", false);
  return {
    membership: m,
    program: p,
    version: v,
    settings: s || { enabled: true, notify_points: true, notify_rewards: true },
    rewards: r || 0,
  };
}
function resources(data: Awaited<ReturnType<typeof passData>>) {
  const { membership: m, program: p, version: v, rewards } = data,
    profile = (p.butcher_profiles || {}) as {
      business_name?: string;
      logo_url?: string | null;
      image_url?: string | null;
      latitude?: number | string | null;
      longitude?: number | string | null;
    },
    business = String(profile.business_name || p.name || "Stamup").slice(0, 60),
    points = Math.max(0, Number(m.points_balance) || 0),
    required = Math.max(1, Number(v?.points_required) || 10),
    latitude = Number(profile.latitude),
    longitude = Number(profile.longitude),
    issuer = Deno.env.get("GOOGLE_WALLET_ISSUER_ID") || "";
  if (!/^\d+$/.test(issuer)) throw new Error("wallet_issuer_missing");
  const classId = `${issuer}.merchant_${safeId(p.id)}`,
    objectId = `${issuer}.member_${safeId(m.id)}`,
    cardUrl = `${SITE}/loyalty/card/?token=${
      encodeURIComponent(p.public_token)
    }&view=1&m=${encodeURIComponent(m.member_token)}`,
    logoUri = rasterUrl(profile.logo_url) ||
      `${SITE}/images/stamup-brand/wallet/stamup-wallet-icon.png`,
    heroUri = rasterUrl(profile.image_url) ||
      `${SITE}/images/stamup-brand/wallet/stamup-wallet-hero.png`,
    image = (uri: string, description: string) => ({
      sourceUri: { uri },
      contentDescription: {
        defaultValue: { language: "fr-FR", value: description },
      },
    }),
    loyaltyClass: Record<string, unknown> = {
      id: classId,
      issuerName: business,
      reviewStatus: "UNDER_REVIEW",
      programName: String(p.name || "Carte de fidélité").slice(0, 60),
      programLogo: image(logoUri, `Logo ${business}`),
      hexBackgroundColor: "#171717",
      homepageUri: { uri: cardUrl, description: business },
    },
    fullName = [m.first_name, m.last_name].filter(Boolean).join(" ").trim() ||
      "Client",
    textModulesData = [
      {
        id: "progress",
        header: "Votre progression",
        body: `${points} tampon${points > 1 ? "s" : ""} sur ${required}`,
      },
      {
        id: "reward",
        header: rewards ? "Récompense disponible" : "Votre récompense",
        body: rewards
          ? `${rewards} récompense${rewards > 1 ? "s" : ""} à utiliser · ${
            String(v?.reward_description || "")
          }`
          : String(v?.reward_description || "Votre récompense fidélité").slice(
            0,
            500,
          ),
      },
    ];
  if (v?.terms && String(v.terms).trim()) {
    textModulesData.push({
      id: "terms",
      header: "Conditions",
      body: String(v.terms).trim().slice(0, 500),
    });
  }
  const loyaltyObject: Record<string, unknown> = {
    id: objectId,
    classId,
    state: m.status === "active" ? "ACTIVE" : "INACTIVE",
    accountId: safeId(m.id),
    accountName: fullName.slice(0, 60),
    heroImage: image(heroUri, `Carte de fidélité ${business}`),
    loyaltyPoints: {
      label: "Tampons",
      balance: { string: `${points} / ${required}` },
    },
    barcode: {
      type: "QR_CODE",
      value: m.member_token,
      alternateText: `${points} / ${required}`,
    },
    textModulesData,
    linksModuleData: {
      uris: [{
        id: "card",
        uri: cardUrl,
        description: "Ouvrir ma carte Stamup",
      }],
    },
  };
  if (rewards > 0) {
    loyaltyObject.secondaryLoyaltyPoints = {
      label: "Récompenses disponibles",
      balance: { string: `${rewards} disponible${rewards > 1 ? "s" : ""}` },
    };
  }
  if (
    profile.latitude != null && profile.longitude != null &&
    Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
  ) {
    loyaltyClass.merchantLocations = [{ latitude, longitude }];
  }
  return {
    loyaltyClass,
    loyaltyObject,
    classId,
    objectId,
    points,
    required,
    rewards,
    business,
  };
}
async function syncOne(
  id: string,
  reason: string,
  wantsNotify: boolean,
  token: string,
) {
  const data = await passData(id);
  if (!data.settings.enabled) {
    return {
      skipped: true,
      objectId: "",
      points: 0,
      rewards: 0,
      notified: false,
      times: [] as string[],
    };
  }
  const { data: pass } = await db.from("loyalty_wallet_passes").select(
      "notification_times,last_points,last_rewards",
    ).eq("membership_id", id).eq("provider", "google").maybeSingle(),
    cutoff = Date.now() - 86400000,
    times = ((pass?.notification_times || []) as string[]).filter((x) =>
      new Date(x).getTime() > cutoff
    ),
    built = resources(data),
    oldPoints = pass?.last_points == null ? null : Number(pass.last_points),
    oldRewards = pass?.last_rewards == null ? null : Number(pass.last_rewards);
  await upsert("loyaltyClass", built.classId, built.loyaltyClass, token);
  await upsert("loyaltyObject", built.objectId, built.loyaltyObject, token);
  let message: { header: string; body: string; kind: string } | null = null;
  if (
    wantsNotify && reason === "reward_changed" && oldRewards != null &&
    data.settings.notify_rewards && times.length < 3
  ) {
    if (built.rewards > oldRewards) {
      message = {
        header: "Votre récompense est prête 🎁",
        body:
          `Elle vous attend chez ${built.business}. Présentez votre carte pour en profiter.`,
        kind: "reward_ready",
      };
    } else if (built.rewards < oldRewards) {
      message = {
        header: "Votre récompense a été utilisée ✓",
        body:
          `Votre carte ${built.business} est à jour. Continuez vos visites pour gagner la prochaine.`,
        kind: "reward_redeemed",
      };
    }
  } else if (
    wantsNotify && reason === "points_changed" && oldPoints != null &&
    built.points > oldPoints && data.settings.notify_points && times.length < 3
  ) {
    const remaining = Math.max(0, built.required - built.points);
    message = remaining === 1
      ? {
        header: "Plus qu’une visite ⭐",
        body: `Encore un tampon chez ${built.business} avant votre récompense.`,
        kind: "one_visit_left",
      }
      : {
        header: "Vous avez gagné un tampon ✓",
        body:
          `Votre solde chez ${built.business} est maintenant de ${built.points} tampon${
            built.points > 1 ? "s" : ""
          }.`,
        kind: "stamp_earned",
      };
  }
  const notified = message
    ? await meaningfulMessage(built.objectId, message, token)
    : false;
  return {
    skipped: false,
    objectId: built.objectId,
    points: built.points,
    rewards: built.rewards,
    notified,
    times,
  };
}
async function processQueue() {
  const creds = credentials(),
    key = await importPKCS8(creds.private_key, "RS256"),
    token = await accessToken(creds, key),
    { data, error } = await db.rpc("_loyalty_wallet_claim", { p_limit: 25 });
  if (error) throw error;
  let synced = 0, failed = 0;
  for (const item of (data || []) as QueueItem[]) {
    try {
      const out = await syncOne(
          item.membership_id,
          item.reason,
          item.notify,
          token,
        ),
        now = new Date().toISOString();
      if (!out.skipped) {
        await db.from("loyalty_wallet_passes").update({
          external_id: out.objectId,
          status: "active",
          last_points: out.points,
          last_rewards: out.rewards,
          last_synced_at: now,
          last_error: null,
          notification_times: out.notified ? [...out.times, now] : out.times,
          updated_at: now,
        }).eq("membership_id", item.membership_id).eq("provider", "google");
      }
      await db.from("loyalty_wallet_sync_queue").delete().eq(
        "membership_id",
        item.membership_id,
      );
      synced++;
    } catch (error) {
      const message = String((error as Error)?.message || error).slice(0, 300),
        delay = Math.min(3600, 30 * Math.pow(2, Math.min(item.attempts, 7)));
      await db.from("loyalty_wallet_sync_queue").update({
        locked_at: null,
        last_error: message,
        available_at: new Date(Date.now() + delay * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      }).eq("membership_id", item.membership_id);
      await db.from("loyalty_wallet_passes").update({
        status: "error",
        last_error: message,
        updated_at: new Date().toISOString(),
      }).eq("membership_id", item.membership_id).eq("provider", "google");
      failed++;
    }
  }
  return { ok: true, synced, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsFor(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "process") {
      const supplied = req.headers.get("x-cron-secret") || "",
        expected = Deno.env.get("LOYALTY_WALLET_CRON_SECRET") || "";
      if (!expected || supplied !== expected) {
        return json(req, { error: "unauthorized" }, 401);
      }
      return json(req, await processQueue());
    }
    const token = String(body.token || ""), member = String(body.member || "");
    if (!/^[\w-]{8,100}$/.test(token) || !/^[\w-]{8,200}$/.test(member)) {
      return json(req, { error: "invalid_request" }, 400);
    }
    const { data: p } = await db.from("loyalty_programs").select(
      "id,establishment_id",
    ).eq("public_token", token).eq("status", "active").maybeSingle();
    if (!p) return json(req, { error: "not_found" }, 404);
    const { data: m } = await db.from("loyalty_memberships").select("id").eq(
      "establishment_id",
      p.establishment_id,
    ).eq("member_token", member).eq("status", "active").maybeSingle();
    if (!m) return json(req, { error: "not_found" }, 404);
    const { data: previousIssue } = await db.from("loyalty_wallet_passes")
      .select("last_issued_at,issued_count").eq("membership_id", m.id)
      .eq("provider", "google").maybeSingle();
    if (
      previousIssue?.last_issued_at &&
      Date.now() - new Date(previousIssue.last_issued_at).getTime() < 10000
    ) {
      return json(req, { error: "too_many_requests" }, 429);
    }
    const creds = credentials(),
      key = await importPKCS8(creds.private_key, "RS256"),
      googleToken = await accessToken(creds, key),
      out = await syncOne(m.id, "customer_save", false, googleToken);
    if (out.skipped) return json(req, { error: "wallet_disabled" }, 403);
    const now = new Date().toISOString();
    await db.from("loyalty_wallet_passes").upsert({
      membership_id: m.id,
      provider: "google",
      external_id: out.objectId,
      status: "active",
      last_points: out.points,
      last_rewards: out.rewards,
      last_synced_at: now,
      last_issued_at: now,
      issued_count: Number(previousIssue?.issued_count || 0) + 1,
      last_error: null,
      updated_at: now,
    }, { onConflict: "membership_id,provider" });
    const built = resources(await passData(m.id)),
      issued = Math.floor(Date.now() / 1000),
      jwt = await new SignJWT({
        typ: "savetowallet",
        origins: [SITE, "https://www.stamup.app"],
        payload: { loyaltyObjects: [built.loyaltyObject] },
      }).setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(
        creds.client_email,
      ).setAudience("google").setIssuedAt(issued).sign(key);
    return json(req, { saveUrl: `https://pay.google.com/gp/v/save/${jwt}` });
  } catch (error) {
    console.error(
      "loyalty-wallet",
      String((error as Error)?.message || error).slice(0, 300),
    );
    return json(req, { error: "wallet_unavailable" }, 500);
  }
});