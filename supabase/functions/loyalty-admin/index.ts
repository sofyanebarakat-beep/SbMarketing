import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { accessEmail } from "./email.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const clean = (v: unknown, max = 200) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const SITE = "https://stamup.app";
const FROM = "Stamup <admin@partners.sbmarketing.fr>";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function getClient(admin: SupabaseClient, id: string) {
  const { data: profile, error } = await admin.from("butcher_profiles").select(
    "id,business_name,contact_name",
  ).eq("id", id).maybeSingle();
  if (error || !profile) throw error || new Error("Commerce introuvable");
  const { data, error: userError } = await admin.auth.admin.getUserById(id);
  if (userError || !data.user?.email) {
    throw userError || new Error("Compte introuvable");
  }
  return { ...profile, email: data.user.email };
}
async function magic(admin: SupabaseClient, email: string) {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: { redirectTo: `${SITE}/loyalty/dashboard/` },
  });
  if (error || !data.properties?.hashed_token) {
    throw error || new Error("Lien de connexion impossible");
  }
  return data.properties;
}
// The dashboard exchanges the one-time token itself, so no Supabase redirect address is involved.
const accessUrl = (token: string) =>
  `${SITE}/loyalty/dashboard/#access=${encodeURIComponent(token)}`;
async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)].map((byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}
function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll(
    "/",
    "_",
  ).replaceAll("=", "");
}
async function sendViaResend(payload: {
  from: string;
  to: string[];
  cc?: string[];
  reply_to?: string[];
  subject: string;
  html: string;
  text?: string;
}) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY non configurée");
  const send = async (fromAddr: string) => {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...payload, from: fromAddr }),
    });
    const out = await r.json().catch(() => ({}));
    return { r, out };
  };
  let res = await send(payload.from || FROM);
  if (!res.r.ok && payload.from && payload.from !== FROM && (res.r.status === 403 || /domain|verified/i.test(String(res.out?.message || "")))) {
    res = await send(FROM);
  }
  if (!res.r.ok) {
    throw new Error(res.out?.message || `Envoi impossible (${res.r.status})`);
  }
  return res.out;
}
async function emailAccess(
  to: string,
  business: string,
  contact: string,
  url: string,
  welcome = false,
) {
  const { subject, html } = accessEmail({ business, contact, url, welcome });
  return await sendViaResend({
    from: FROM,
    to: [to],
    reply_to: ["contact@sbmarketing.fr"],
    subject,
    html,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!,
      auth = req.headers.get("Authorization") || "";
    const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const [{ data: who }, { data: isAdmin }] = await Promise.all([
      caller.auth.getUser(),
      caller.rpc("is_platform_admin"),
    ]);
    if (!who.user || isAdmin !== true) return json({ error: "Accès refusé" }, 403);
    const admin = createClient(
        url,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        { auth: { persistSession: false } },
      ),
      body = await req.json().catch(() => ({}));

    if (body.action === "create_client") {
      const email = clean(body.email, 254).toLowerCase(),
        business = clean(body.business_name, 120),
        city = clean(body.city, 100),
        contact = clean(body.contact_name, 120);
      if (!EMAIL_RE.test(email)) {
        return json({ error: "Adresse e-mail invalide" }, 400);
      }
      if (business.length < 2 || contact.length < 2 || city.length < 2) {
        return json({ error: "Nom du commerce, contact et ville requis" }, 400);
      }
      const { data: created, error } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        app_metadata: { created_by_admin: true },
        user_metadata: {
          business_name: business,
          category: "Boucherie traditionnelle",
          city,
          created_by_admin: true,
        },
      });
      let id = created?.user?.id, reused = false;
      if (error) {
        if (!/already/i.test(error.message)) {
          return json({ error: error.message }, 400);
        }
        // Same e-mail as an SB Localy business account: reuse it, so one login opens both spaces.
        const { data: lx } = await admin.from("localy_listings").select(
          "owner_id",
        ).eq("account_email", email).maybeSingle();
        const { data: has } = lx
          ? await admin.from("butcher_profiles").select("id").eq(
            "id",
            lx.owner_id,
          ).maybeSingle()
          : { data: null };
        if (!lx || has) {
          return json({ error: "Un compte existe déjà avec cet e-mail" }, 400);
        }
        id = lx.owner_id;
        reused = true;
      }
      const { error: profileError } = await admin.from("butcher_profiles")
        .upsert({
          id,
          business_name: business,
          contact_name: contact,
          city,
          phone: clean(body.phone, 40) || null,
          address: clean(body.address, 200) || null,
          postal_code: clean(body.postal_code, 12) || null,
          category: "Boucherie traditionnelle",
        }, { onConflict: "id" });
      if (profileError) {
        if (!reused) await admin.auth.admin.deleteUser(id!);
        throw profileError;
      }
      if (body.send_email !== false) {
        const p = await magic(admin, email), verify = accessUrl(p.hashed_token);
        await emailAccess(email, business, contact, verify, true);
      }
      return json({ ok: true, id, reused });
    }

    if (body.action === "send_access" || body.action === "open_dashboard") {
      const client = await getClient(admin, clean(body.client_id, 50)),
        p = await magic(admin, client.email);
      if (body.action === "send_access") {
        // Welcome e-mail until the shop's card is online, then the short one.
        const { data: program } = await admin.from("loyalty_programs").select(
          "status",
        ).eq("establishment_id", client.id).maybeSingle();
        await emailAccess(
          client.email,
          client.business_name,
          client.contact_name || "",
          accessUrl(p.hashed_token),
          program?.status !== "active",
        );
        return json({ ok: true, email: client.email });
      }
      return json({ ok: true, hashed_token: p.hashed_token });
    }

    if (body.action === "create_simple_access") {
      const client = await getClient(admin, clean(body.client_id, 50));
      const { data: profile, error: profileError } = await admin.from(
        "butcher_profiles",
      ).select("phone").eq("id", client.id).maybeSingle();
      if (
        profileError || !profile?.phone ||
        String(profile.phone).replace(/\D/g, "").length < 9
      ) {
        return json({
          error:
            "Ajoutez d’abord un numéro de téléphone valide dans le profil du commerce.",
        }, 400);
      }
      const token = randomToken(),
        expires = new Date(Date.now() + 10 * 365.25 * 24 * 60 * 60 * 1000)
          .toISOString();
      const { error } = await admin.from("butcher_access_links").insert({
        butcher_id: client.id,
        token_hash: await sha256(token),
        purpose: "access",
        redirect_path: "/dashboard/",
        expires_at: expires,
        created_by: who.user.id,
      });
      if (error) throw error;
      return json({
        ok: true,
        url: `${SITE}/loyalty/access/?t=${encodeURIComponent(token)}`,
        business_name: client.business_name,
        expires_at: expires,
      });
    }

    if (body.action === "send_custom_email") {
      const target = clean(body.target, 30) || "custom";
      const subject = clean(body.subject, 200);
      const textBody = typeof body.body === "string"
        ? body.body.trim().slice(0, 8000)
        : "";
      const html = typeof body.html === "string" && body.html.trim()
        ? body.html
        : `<p>${textBody.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\n", "<br>")}</p>`;
      if (subject.length < 2) {
        return json({ error: "Objet requis" }, 400);
      }
      let recipients: string[] = [];
      if (target === "single_shop") {
        const client = await getClient(admin, clean(body.establishment_id, 50));
        recipients = [client.email.toLowerCase()];
      } else if (target === "all_shops") {
        const [{ data: shops }, { data: usersRes }] = await Promise.all([
          admin.from("butcher_profiles").select("id"),
          admin.auth.admin.listUsers({ perPage: 1000 }),
        ]);
        const shopIds = new Set((shops || []).map((s: { id: string }) => s.id));
        recipients = (usersRes?.users || [])
          .filter((u) => shopIds.has(u.id) && u.email && EMAIL_RE.test(u.email))
          .map((u) => u.email!.toLowerCase());
      } else {
        const rawTo = Array.isArray(body.to) ? body.to : [];
        recipients = rawTo
          .map((x: unknown) => clean(x, 254).toLowerCase())
          .filter((x: string) => EMAIL_RE.test(x));
      }
      recipients = [...new Set(recipients)];
      if (!recipients.length) {
        return json({ error: "Aucun destinataire valide trouvé" }, 400);
      }
      const replyTo = clean(body.reply_to, 254).toLowerCase();
      const rawCc = Array.isArray(body.cc) ? body.cc : [];
      const ccList = [...new Set(
        rawCc.map((x: unknown) => clean(x, 254).toLowerCase()).filter((x: string) =>
          EMAIL_RE.test(x)
        ),
      )];
      const reqFrom = clean(body.from, 160) || FROM;
      let sent = 0;
      for (const toAddr of recipients) {
        const ccFiltered = ccList.filter((c) => c !== toAddr);
        await sendViaResend({
          from: reqFrom,
          to: [toAddr],
          cc: ccFiltered.length ? ccFiltered : undefined,
          reply_to: EMAIL_RE.test(replyTo) ? [replyTo] : undefined,
          subject,
          html,
          text: textBody || undefined,
        });
        sent++;
      }
      return json({ ok: true, sent });
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Erreur serveur" },
      500,
    );
  }
});