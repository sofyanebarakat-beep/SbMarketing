import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const clean = (v: unknown, max: number) => String(v == null ? '' : v).trim().slice(0, max);

function randomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceKey);

  const body = await req.json().catch(() => ({}));
  const business = clean(body.business_name, 120);
  const email = clean(body.email, 160).toLowerCase();
  const phone = clean(body.phone, 40);
  const location = clean(body.location, 160);
  const source = clean(body.source, 80) || 'self_register';
  const lat = typeof body.latitude === 'number' && Math.abs(body.latitude) <= 90 ? Number(body.latitude.toFixed(6)) : null;
  const lng = typeof body.longitude === 'number' && Math.abs(body.longitude) <= 180 ? Number(body.longitude.toFixed(6)) : null;

  if (business.length < 2) return json({ error: 'Veuillez indiquer le nom de votre commerce.' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Adresse e-mail invalide.' }, 400);
  if (phone.length < 6) return json({ error: 'Numéro de téléphone invalide.' }, 400);
  if (location.length < 2) return json({ error: 'Veuillez indiquer votre ville ou localisation.' }, 400);

  // Create merchant account with must_change_password = true so they set their password once on first dashboard open.
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: randomPassword(),
    email_confirm: true,
    user_metadata: {
      role: 'client',
      business_name: business,
      must_change_password: true,
    },
  });

  if (createErr || !created?.user) {
    const msg = String(createErr?.message || '');
    if (/already|registered|exists/i.test(msg)) {
      return json({ error: 'Un compte existe déjà avec cet e-mail. Connectez-vous dans l’onglet Connexion.' }, 409);
    }
    return json({ error: msg || 'Création du compte impossible.' }, 400);
  }

  const userId = created.user.id;

  const profilePayload: Record<string, unknown> = {
    id: userId,
    business_name: business,
    contact_name: business,
    city: location,
    phone,
    category: 'Commerce local',
  };
  if (lat !== null && lng !== null) {
    profilePayload.latitude = lat;
    profilePayload.longitude = lng;
  }

  const { error: profileErr } = await admin.from('butcher_profiles').upsert(profilePayload, { onConflict: 'id' });
  if (profileErr) {
    await admin.auth.admin.deleteUser(userId);
    return json({ error: 'Création du profil impossible : ' + profileErr.message }, 500);
  }

  await admin.from('client_feature_access').upsert(
    { client_id: userId, loyalty: true, updated_at: new Date().toISOString() },
    { onConflict: 'client_id' },
  );

  // Record in leads table as converted so Super Admin sees every self-registered business
  await admin.from('loyalty_access_leads').insert({
    business_name: business,
    full_name: business,
    email,
    phone,
    location,
    language: 'fr',
    status: 'converted',
    source,
  });

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });

  if (linkErr || !linkData?.properties?.hashed_token) {
    return json({ error: 'Session initiale impossible. Essayez de vous connecter.' }, 500);
  }

  return json({
    ok: true,
    user_id: userId,
    hashed_token: linkData.properties.hashed_token,
  });
});
