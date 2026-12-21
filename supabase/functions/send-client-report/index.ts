// SB Marketing — sends a client email (monthly report, marketing tip, or a
// custom message) via Resend, all through one branded template shell.
// Only an administrator can call it: _shared/admin-email.ts checks the session,
// the content and the sending limit. It only sends the email — the caller (admin.js) is
// responsible for logging it and patching clients.last_report_sent_at
// afterwards using its own authenticated session, so this function never
// needs elevated access.
//
// Pass "preview": true to get back { subject, html } without sending —
// used by the admin's live-preview pane so it never has to duplicate the
// template logic client-side.
import {
  renderReportEmail,
  renderTipEmail,
  renderCustomEmail,
  type MetricGroup,
  type CustomMetric,
  type Branding,
  type Referral,
  type EmailExtras,
} from "../_shared/email-template.ts";
import { attachment, checkEmail, countEmail, readBody, Refused, requireAdmin } from "../_shared/admin-email.ts";
import { guard } from "../_shared/admin-email-serve.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// partners.sbmarketing.fr is already a verified sending domain in Resend
// (confirmed via the Resend API: status "verified", sending enabled).
// Resend verifies at the domain level, so any local-part @ this domain
// works — using "admin" to match the inbox this is meant to read as.
const FROM = "SB Marketing <admin@partners.sbmarketing.fr>";
const REPLY_TO = "contact@sbmarketing.fr";
const ADMIN_COPY = "sofyanebarakat@gmail.com";

function replyRecipients(primary?: string) {
  return [...new Set([primary || REPLY_TO, ADMIN_COPY])];
}

interface RequestBody {
  preview?: boolean;
  type: "report" | "tip" | "custom" | "html";
  // html: a complete email document built by the admin's email builder
  // (Email marketing → templates/campaigns/automations), sent verbatim.
  html?: string;
  to: string;
  business_name: string;
  contact_name?: string;
  language?: "fr" | "en";
  client_id?: string; // used to build the unsubscribe link for tip/custom
  branding?: Branding;
  reply_to?: string;
  // optional "recommend us on WhatsApp" banner (any type)
  referral?: Referral;
  // optional rich content blocks (banner, image, video, before/after,
  // testimonial, link list, view-online link) — any type
  extras?: EmailExtras;
  // optional PDF attached via Resend — fetched server-side and base64-encoded
  attachment?: { filename: string; url: string };
  // report
  month_label?: string;
  groups?: MetricGroup[];
  custom_metrics?: CustomMetric[];
  summary?: string;
  report_url?: string;
  // tip
  headline?: string;
  body?: string;
  // custom
  subject?: string;
  // tip/custom shared
  cta_label?: string;
  cta_url?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const g = guard(req, "send-client-report"), adminId = await requireAdmin(g);
    const body = await readBody(req, 2 * 1024 * 1024) as RequestBody;
    checkEmail(body);
    const { type, to, business_name, contact_name, language = "fr", branding, client_id } = body || ({} as RequestBody);

    if (!type || !["report", "tip", "custom", "html"].includes(type)) {
      return new Response(JSON.stringify({ error: "type must be report, tip, custom or html" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!body.preview && (!to || !business_name)) {
      return new Response(JSON.stringify({ error: "Missing to or business_name" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const unsubscribeUrl =
      type !== "report" && client_id
        ? `https://www.sbmarketing.fr/unsubscribe/?client=${encodeURIComponent(client_id)}`
        : undefined;

    let rendered: { subject: string; html: string };

    if (type === "html") {
      if (!body.subject || !body.html) {
        return new Response(JSON.stringify({ error: "HTML emails need subject and html" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      rendered = { subject: body.subject, html: body.html };
    } else if (type === "report") {
      const groups = body.groups || [];
      const hasAnyMetric = groups.some((g) => g.metrics?.some((m) => m.metric?.value));
      const hasAnyCustom = (body.custom_metrics || []).some((m) => m.label?.trim() && m.value?.trim());
      if (!body.preview && (!body.month_label || (!hasAnyMetric && !hasAnyCustom && !body.summary?.trim()))) {
        return new Response(
          JSON.stringify({ error: "Report emails need a month and some report content" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      rendered = renderReportEmail({
        businessName: business_name,
        contactName: contact_name,
        language,
        monthLabel: body.month_label,
        groups,
        customMetrics: body.custom_metrics,
        summary: body.summary,
        reportUrl: body.report_url,
        branding,
        referral: body.referral,
        extras: body.extras,
      });
    } else if (type === "tip") {
      if (!body.preview && (!body.headline || !body.body)) {
        return new Response(JSON.stringify({ error: "Tip emails need headline and body" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      rendered = renderTipEmail({
        businessName: business_name,
        contactName: contact_name,
        language,
        headline: body.headline || "",
        body: body.body || "",
        ctaLabel: body.cta_label,
        ctaUrl: body.cta_url,
        branding,
        unsubscribeUrl,
        referral: body.referral,
        extras: body.extras,
      });
    } else {
      if (!body.preview && (!body.subject || !body.body)) {
        return new Response(JSON.stringify({ error: "Custom emails need subject and body" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      rendered = renderCustomEmail({
        businessName: business_name,
        contactName: contact_name,
        language,
        subject: body.subject || "",
        body: body.body || "",
        ctaLabel: body.cta_label,
        ctaUrl: body.cta_url,
        branding,
        unsubscribeUrl,
        referral: body.referral,
        extras: body.extras,
      });
    }

    if (body.preview) {
      return new Response(JSON.stringify(rendered), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
    if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");

    let attachments: { filename: string; content: string }[] | undefined;
    if (body.attachment?.url && body.attachment?.filename) {
      attachments = [await attachment(body.attachment)];
    }
    await countEmail(g, adminId);

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        cc: [ADMIN_COPY],
        subject: rendered.subject,
        html: rendered.html,
        reply_to: replyRecipients(body.reply_to),
        ...(attachments ? { attachments } : {}),
      }),
    });

    const resendBody = await resendRes.json().catch(() => ({}));
    if (!resendRes.ok) {
      throw new Error(resendBody?.message || `Resend request failed (${resendRes.status})`);
    }

    return new Response(JSON.stringify({ ok: true, id: resendBody?.id, html: rendered.html }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    if (e instanceof Refused) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: e.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    console.error("send-client-report error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
