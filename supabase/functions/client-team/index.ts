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

function randomTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'unauthorized' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const admin = createClient(supabaseUrl, serviceKey);

  const { data: userRes, error: userErr } = await caller.auth.getUser();
  if (userErr || !userRes?.user) return json({ error: 'unauthorized' }, 401);
  const actor = userRes.user;

  const { data: isAdmin } = await caller.rpc('is_platform_admin');
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');
  const ownerId = isAdmin && body.owner_client_id ? String(body.owner_client_id) : actor.id;

  if (!isAdmin) {
    const { data: hasTeam } = await caller.rpc('client_has_feature', {
      p_client_id: actor.id,
      p_feature: 'team',
    });
    if (!hasTeam) return json({ error: 'team_feature_not_enabled' }, 403);
  }

  if (action === 'invite') {
    const email = String(body.email || '').trim().toLowerCase();
    const fullName = String(body.full_name || '').trim();
    const role = body.role === 'manager' ? 'manager' : 'cashier';
    const tempPassword = String(body.password || '').trim() || randomTempPassword();

    if (!email || !email.includes('@')) return json({ error: 'invalid_email' }, 400);
    if (fullName.length < 2) return json({ error: 'invalid_name' }, 400);
    if (tempPassword.length < 8) return json({ error: 'password_too_short' }, 400);

    // Prevent inviting the owner themselves
    if (email === (actor.email || '').toLowerCase()) {
      return json({ error: 'cannot_invite_owner' }, 400);
    }

    // Create or reuse auth user for this staff email
    let staffUserId: string | null = null;
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        role: 'staff',
        full_name: fullName,
        owner_client_id: ownerId,
        must_change_password: true,
      },
    });

    if (created?.user) {
      staffUserId = created.user.id;
    } else {
      // Look up existing user by email if already registered
      const { data: listed } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      const existing = listed?.users?.find((u) => (u.email || '').toLowerCase() === email);
      if (!existing) return json({ error: createErr?.message || 'create_user_failed' }, 400);
      staffUserId = existing.id;
    }

    const { data: row, error: rowErr } = await admin
      .from('client_staff_members')
      .upsert(
        {
          owner_client_id: ownerId,
          staff_user_id: staffUserId,
          email,
          full_name: fullName,
          role,
          status: 'active',
          created_by: actor.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'owner_client_id,email' },
      )
      .select()
      .single();

    if (rowErr) return json({ error: rowErr.message }, 400);

    return json({
      ok: true,
      staff: row,
      temporary_password: created?.user ? tempPassword : null,
      login_url: 'https://stamup.sbmarketing.fr/loyalty/',
    });
  }

  if (action === 'update') {
    const id = String(body.id || '');
    const role = body.role === 'manager' ? 'manager' : 'cashier';
    const status = body.status === 'suspended' ? 'suspended' : 'active';
    const { data, error } = await admin
      .from('client_staff_members')
      .update({ role, status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('owner_client_id', ownerId)
      .select()
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, staff: data });
  }

  if (action === 'remove') {
    const id = String(body.id || '');
    const { error } = await admin
      .from('client_staff_members')
      .delete()
      .eq('id', id)
      .eq('owner_client_id', ownerId);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: 'unknown_action' }, 400);
});
