// Super Admin modules for Stamup: Client Features, Content Calendar, and SEO/GEO & Social Media reporting.
window.StamupAdminWorkspace = (function () {
  'use strict';
  var PLATFORMS = [
    ['instagram', 'Instagram'],
    ['facebook', 'Facebook'],
    ['linkedin', 'LinkedIn'],
    ['tiktok', 'TikTok'],
    ['google_business', 'Google Business Profile'],
    ['other', 'Autre'],
  ];
  var TYPES = [
    ['post', 'Post'],
    ['story', 'Story'],
    ['reel', 'Reel'],
    ['video', 'Vidéo'],
    ['article', 'Article'],
    ['other', 'Autre'],
  ];
  var STATUSES = [
    ['draft', 'Brouillon'],
    ['ready_for_review', 'Prêt pour validation'],
    ['changes_requested', 'Modifications demandées'],
    ['approved', 'Approuvé'],
    ['rejected', 'Refusé'],
    ['scheduled', 'Programmé'],
    ['published', 'Publié'],
  ];
  var ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'];
  var MAX_FILE_BYTES = 50 * 1024 * 1024;

  function e(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function labelOf(list, val) {
    var f = list.find(function (x) { return x[0] === val; });
    return f ? f[1] : val || '—';
  }
  function fmtDate(v) {
    return v ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v)) : '—';
  }
  function toLocalInput(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return '';
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function monthStart(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
  }

  // ---------- 1. Client Features ----------
  function renderFeatures(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state;
    var byClient = {};
    (state.features || []).forEach(function (f) { byClient[f.client_id] = f; });
    var cols = [
      ['loyalty', 'Loyalty'],
      ['analytics', 'Analytics'],
      ['seo_geo', 'SEO / GEO'],
      ['social_media', 'Social Media'],
      ['content_calendar', 'Content Calendar'],
      ['credits', 'Credits'],
      ['google_reviews', 'Avis Google'],
      ['ads', 'Publicité'],
      ['team', 'Équipe'],
      ['support_chat', 'Messagerie'],
    ];
    var rows = (state.profiles || []).map(function (p) {
      var f = byClient[p.id] || { loyalty: true, analytics: false, seo_geo: false, social_media: false, content_calendar: false, credits: false, google_reviews: false, ads: false, team: false, support_chat: false };
      return '<tr data-client-id="' + e(p.id) + '"><td><strong>' + e(p.business_name || 'Commerce') + '</strong><br><small>' + e(p.city || p.contact_name || p.id.slice(0, 8)) + '</small></td>' +
        cols.map(function (c) {
          var on = c[0] === 'loyalty' ? f.loyalty !== false : !!f[c[0]];
          return '<td style="text-align:center"><label class="ws-switch"><input type="checkbox" data-feat="' + c[0] + '"' + (on ? ' checked' : '') + ' aria-label="' + e(c[1]) + ' pour ' + e(p.business_name || '') + '"><span></span></label></td>';
        }).join('') +
        '<td><span class="ws-muted" data-feat-status>—</span></td></tr>';
    }).join('');

    box.innerHTML = ctx.head('ACCÈS CLIENTS', 'Client features', 'Activez ou désactivez chaque module par client. Les permissions sont appliquées côté base de données (RLS).') +
      '<section class="panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>Client</th>' +
      cols.map(function (c) { return '<th style="text-align:center">' + e(c[1]) + '</th>'; }).join('') +
      '<th>Statut</th></tr></thead><tbody>' + (rows || '<tr><td colspan="12"><div class="empty-state">Aucun client.</div></td></tr>') + '</tbody></table></div></section>';

    box.querySelectorAll('tr[data-client-id]').forEach(function (tr) {
      tr.addEventListener('change', async function () {
        var cid = tr.dataset.clientId;
        var st = tr.querySelector('[data-feat-status]');
        var payload = { client_id: cid, updated_at: new Date().toISOString() };
        cols.forEach(function (c) { payload[c[0]] = !!tr.querySelector('[data-feat="' + c[0] + '"]').checked; });
        var sess = (await db.auth.getSession()).data.session;
        if (sess && sess.user) payload.updated_by = sess.user.id;
        st.textContent = 'Enregistrement…';
        var r = await db.from('client_feature_access').upsert(payload, { onConflict: 'client_id' });
        if (r.error) {
          st.textContent = 'Erreur : ' + r.error.message;
          st.style.color = '#c53939';
          return;
        }
        st.textContent = 'Enregistré ✓';
        st.style.color = '#15803D';
        byClient[cid] = payload;
        var idx = state.features.findIndex(function (x) { return x.client_id === cid; });
        if (idx >= 0) state.features[idx] = payload; else state.features.push(payload);
      });
    });
  }

  // ---------- 2. Super Admin Content Calendar ----------
  var calState = { mode: 'list', date: new Date(), client: '', platform: '', status: '' };

  function renderContent(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state;
    var items = (state.content || []).filter(function (x) {
      return (!calState.client || x.client_id === calState.client) &&
        (!calState.platform || x.platform === calState.platform) &&
        (!calState.status || x.status === calState.status);
    });
    var month = calState.date.getMonth(), year = calState.date.getFullYear();
    var monthItems = items.filter(function (x) {
      var dt = new Date(x.scheduled_at || x.approval_deadline || x.created_at);
      return dt.getMonth() === month && dt.getFullYear() === year;
    });
    var shopName = function (id) {
      var s = (state.profiles || []).find(function (p) { return p.id === id; });
      return (s && s.business_name) || 'Client';
    };

    var controls = '<div class="ws-cal-controls">' +
      '<button class="small-btn" type="button" data-prev aria-label="Mois précédent">‹</button>' +
      '<button class="small-btn" type="button" data-today>Aujourd’hui</button>' +
      '<button class="small-btn" type="button" data-next aria-label="Mois suivant">›</button>' +
      '<strong>' + new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(calState.date) + '</strong>' +
      '<select data-f-client aria-label="Client"><option value="">Tous les clients</option>' +
      (state.profiles || []).map(function (p) { return '<option value="' + e(p.id) + '"' + (calState.client === p.id ? ' selected' : '') + '>' + e(p.business_name || 'Client') + '</option>'; }).join('') + '</select>' +
      '<select data-f-platform aria-label="Plateforme"><option value="">Toutes plateformes</option>' +
      PLATFORMS.map(function (p) { return '<option value="' + p[0] + '"' + (calState.platform === p[0] ? ' selected' : '') + '>' + e(p[1]) + '</option>'; }).join('') + '</select>' +
      '<select data-f-status aria-label="Statut"><option value="">Tous statuts</option>' +
      STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (calState.status === s[0] ? ' selected' : '') + '>' + e(s[1]) + '</option>'; }).join('') + '</select>' +
      '<button class="small-btn" type="button" data-mode="month" aria-pressed="' + (calState.mode === 'month') + '">Calendrier</button>' +
      '<button class="small-btn" type="button" data-mode="list" aria-pressed="' + (calState.mode === 'list') + '">Liste</button>' +
      '</div>';

    var body = '';
    if (calState.mode === 'month') {
      var first = new Date(year, month, 1), offset = (first.getDay() + 6) % 7, days = new Date(year, month + 1, 0).getDate(), cells = '';
      for (var i = 0; i < offset; i++) cells += '<div class="is-empty"></div>';
      for (var day = 1; day <= days; day++) {
        var dayItems = monthItems.filter(function (x) { return new Date(x.scheduled_at || x.approval_deadline || x.created_at).getDate() === day; });
        cells += '<div><b>' + day + '</b>' + dayItems.map(function (x) {
          return '<button type="button" data-edit-item="' + e(x.id) + '" class="is-' + e(x.status) + '">' + e(x.title) + '</button>';
        }).join('') + '</div>';
      }
      body = '<section class="panel ws-calendar"><header>' + ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</header><div>' + cells + '</div></section>';
    } else {
      body = '<section class="panel ws-calendar-list">' + (items.length ? items.map(function (x) {
        return '<button type="button" data-edit-item="' + e(x.id) + '"><time>' + fmtDate(x.scheduled_at || x.approval_deadline) + '</time>' +
          '<span><b>' + e(x.title) + '</b><small>' + e(shopName(x.client_id)) + ' · ' + e(labelOf(PLATFORMS, x.platform)) + ' · ' + e(labelOf(TYPES, x.content_type)) + ' · v' + (x.version_number || 1) + '</small></span>' +
          '<em class="badge ' + e(x.status) + '">' + e(labelOf(STATUSES, x.status)) + '</em></button>';
      }).join('') : '<div class="empty-state">Aucun contenu pour ces filtres. Cliquez sur « + Nouveau contenu ».</div>') + '</section>';
    }

    box.innerHTML = ctx.head(
      'CONTENT CALENDAR',
      'Calendrier de contenu',
      'Créez, soumettez pour validation client, révisez et suivez chaque publication.',
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="lp-secondary" type="button" data-remind-due>Rappeler les échéances</button><button class="lp-primary green" type="button" data-new-item>+ Nouveau contenu</button></div>'
    ) + controls + body + '<div data-admin-cal-modal></div>';

    box.querySelector('[data-prev]').onclick = function () { calState.date = new Date(year, month - 1, 1); renderContent(ctx); };
    box.querySelector('[data-next]').onclick = function () { calState.date = new Date(year, month + 1, 1); renderContent(ctx); };
    box.querySelector('[data-today]').onclick = function () { calState.date = new Date(); renderContent(ctx); };
    box.querySelector('[data-f-client]').onchange = function () { calState.client = this.value; renderContent(ctx); };
    box.querySelector('[data-f-platform]').onchange = function () { calState.platform = this.value; renderContent(ctx); };
    box.querySelector('[data-f-status]').onchange = function () { calState.status = this.value; renderContent(ctx); };
    box.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { calState.mode = b.dataset.mode; renderContent(ctx); }; });
    box.querySelector('[data-new-item]').onclick = function () { openContentModal(ctx, null); };
    box.querySelector('[data-remind-due]').onclick = async function () {
      var b = this; b.disabled = true; b.textContent = 'Envoi…';
      var r = await db.functions.invoke('workspace-notifications', { body: { action: 'remind_due' } });
      b.disabled = false; b.textContent = r.error ? 'Erreur rappel' : 'Rappels envoyés (' + ((r.data && r.data.reminded) || 0) + ')';
    };
    box.querySelectorAll('[data-edit-item]').forEach(function (b) {
      b.onclick = function () {
        var item = (state.content || []).find(function (x) { return x.id === b.dataset.editItem; });
        if (item) openContentModal(ctx, item);
      };
    });
  }

  async function openContentModal(ctx, item) {
    var box = ctx.box, db = ctx.db, state = ctx.state, slot = box.querySelector('[data-admin-cal-modal]');
    var isNew = !item;
    var adminNotes = '', feedback = [], audit = [], media = [];
    if (!isNew) {
      var extra = await Promise.all([
        db.from('content_calendar_admin_notes').select('notes').eq('content_id', item.id).maybeSingle(),
        db.from('content_calendar_feedback').select('*').eq('content_id', item.id).order('created_at', { ascending: false }),
        db.from('content_calendar_audit_log').select('*').eq('content_id', item.id).order('created_at', { ascending: false }).limit(20),
        db.from('content_calendar_media').select('*').eq('content_id', item.id).order('sort_order'),
      ]);
      adminNotes = (extra[0].data && extra[0].data.notes) || '';
      feedback = extra[1].data || [];
      audit = extra[2].data || [];
      media = extra[3].data || [];
    }

    var clientOpts = (state.profiles || []).map(function (p) {
      return '<option value="' + e(p.id) + '"' + ((item ? item.client_id : calState.client) === p.id ? ' selected' : '') + '>' + e(p.business_name || 'Client') + '</option>';
    }).join('');

    var mediaHtml = media.length ? '<div class="ws-media-grid">' + media.map(function (m) {
      return '<div class="ws-media-chip" data-media-id="' + e(m.id) + '"><span>' + e(m.file_name) + '</span><button type="button" data-del-media="' + e(m.id) + '" data-path="' + e(m.storage_path) + '" aria-label="Supprimer">×</button></div>';
    }).join('') + '</div>' : '<p class="ws-muted">Aucun média attaché.</p>';

    var feedbackHtml = feedback.length ? '<h3>Décisions et commentaires du client</h3><ul class="ws-list">' + feedback.map(function (f) {
      return '<li><span><strong class="badge ' + e(f.decision) + '">' + e(labelOf(STATUSES, f.decision)) + '</strong> (v' + f.version_number + ') ' + e(f.comment || '') + '</span><small>' + fmtDate(f.created_at) + '</small></li>';
    }).join('') + '</ul>' : '';

    var auditHtml = audit.length ? '<details style="margin-top:14px"><summary style="cursor:pointer;font-weight:600">Historique d’audit (' + audit.length + ')</summary><ul class="ws-list">' + audit.map(function (a) {
      return '<li><span>' + e(a.action) + '</span><small>' + fmtDate(a.created_at) + '</small></li>';
    }).join('') + '</ul></details>' : '';

    slot.innerHTML = '<div class="ws-modal-backdrop" data-close></div><article class="ws-modal" role="dialog" aria-modal="true" style="width:min(740px,calc(100% - 28px))">' +
      '<button class="ws-close" type="button" data-close aria-label="Fermer">×</button>' +
      '<small>' + (isNew ? 'Nouveau contenu' : 'Version ' + (item.version_number || 1) + ' · ' + labelOf(STATUSES, item.status)) + '</small>' +
      '<h2>' + (isNew ? 'Créer un contenu' : e(item.title)) + '</h2>' +
      '<form data-cal-form><div class="form-grid">' +
        '<label class="lp-field"><span>Client *</span><select name="client_id" required>' + clientOpts + '</select></label>' +
        '<label class="lp-field"><span>Plateforme *</span><select name="platform">' + PLATFORMS.map(function (p) { return '<option value="' + p[0] + '"' + ((item && item.platform === p[0]) ? ' selected' : '') + '>' + e(p[1]) + '</option>'; }).join('') + '</select></label>' +
        '<label class="lp-field"><span>Type *</span><select name="content_type">' + TYPES.map(function (t) { return '<option value="' + t[0] + '"' + ((item && item.content_type === t[0]) ? ' selected' : '') + '>' + e(t[1]) + '</option>'; }).join('') + '</select></label>' +
        '<label class="lp-field"><span>Statut</span><select name="status">' + STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (((item && item.status) || 'draft') === s[0] ? ' selected' : '') + '>' + e(s[1]) + '</option>'; }).join('') + '</select></label>' +
        '<label class="lp-field wide"><span>Titre *</span><input name="title" required maxlength="180" value="' + e(item ? item.title : '') + '"></label>' +
        '<label class="lp-field"><span>Date &amp; heure prévue</span><input type="datetime-local" name="scheduled_at" value="' + e(item ? toLocalInput(item.scheduled_at) : '') + '"></label>' +
        '<label class="lp-field"><span>Date limite de validation</span><input type="datetime-local" name="approval_deadline" value="' + e(item ? toLocalInput(item.approval_deadline) : '') + '"></label>' +
        '<label class="lp-field wide"><span>Légende (caption)</span><textarea name="caption" rows="4" maxlength="5000">' + e(item ? item.caption : '') + '</textarea></label>' +
        '<label class="lp-field wide"><span>Notes visibles par le client</span><textarea name="client_notes" rows="2" maxlength="3000">' + e(item ? item.client_notes || '' : '') + '</textarea></label>' +
        '<label class="lp-field wide"><span>Notes internes Super Admin (jamais visibles par le client)</span><textarea name="admin_notes" rows="2" maxlength="5000">' + e(adminNotes) + '</textarea></label>' +
        '<label class="lp-field wide"><span>Images ou vidéos (JPG, PNG, WebP, GIF, MP4, WebM · max 50 Mo)</span><input type="file" name="media_files" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"></label>' +
      '</div>' + mediaHtml +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' +
        '<button class="lp-primary" type="submit" name="intent" value="save">Enregistrer</button>' +
        '<button class="lp-primary green" type="submit" name="intent" value="submit_review">' + (item && item.status === 'changes_requested' ? 'Créer nouvelle version & soumettre' : 'Soumettre au client') + '</button>' +
        (!isNew ? '<button class="lp-secondary" type="submit" name="intent" value="duplicate">Dupliquer</button>' : '') +
        (!isNew && item.status === 'draft' ? '<button class="small-btn danger" type="button" data-delete-item>Supprimer brouillon</button>' : '') +
      '</div><p class="lp-message" data-cal-msg role="alert"></p></form>' +
      feedbackHtml + auditHtml + '</article>';

    slot.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = function () { slot.innerHTML = ''; }; });
    slot.querySelectorAll('[data-del-media]').forEach(function (b) {
      b.onclick = async function () {
        await db.storage.from('loyalty-content-media').remove([b.dataset.path]);
        await db.from('content_calendar_media').delete().eq('id', b.dataset.delMedia);
        b.closest('.ws-media-chip').remove();
      };
    });

    var delBtn = slot.querySelector('[data-delete-item]');
    if (delBtn) {
      delBtn.onclick = async function () {
        if (!confirm('Supprimer ce brouillon définitivement ?')) return;
        await db.from('content_calendar_items').delete().eq('id', item.id);
        slot.innerHTML = '';
        await ctx.reload();
      };
    }

    var form = slot.querySelector('[data-cal-form]'), msg = slot.querySelector('[data-cal-msg]');
    form.onsubmit = async function (ev) {
      ev.preventDefault();
      msg.textContent = '';
      var intent = (ev.submitter && ev.submitter.value) || 'save';
      var fd = new FormData(form);
      var files = Array.from(form.elements.media_files.files || []);
      for (var i = 0; i < files.length; i++) {
        if (ALLOWED_MIME.indexOf(files[i].type) < 0) { msg.textContent = 'Format non autorisé : ' + files[i].name; return; }
        if (files[i].size > MAX_FILE_BYTES) { msg.textContent = 'Fichier trop lourd (> 50 Mo) : ' + files[i].name; return; }
      }
      var sess = (await db.auth.getSession()).data.session;
      var uid = sess && sess.user ? sess.user.id : null;
      var nextVersion = item ? item.version_number : 1;
      var status = fd.get('status') || 'draft';
      if (intent === 'submit_review') {
        if (item && (item.status === 'changes_requested' || item.status === 'rejected')) nextVersion += 1;
        status = 'ready_for_review';
      }
      if (intent === 'duplicate') {
        status = 'draft';
        nextVersion = 1;
      }

      var row = {
        client_id: fd.get('client_id'),
        title: String(fd.get('title') || '').trim() + (intent === 'duplicate' ? ' (copie)' : ''),
        caption: String(fd.get('caption') || '').trim(),
        platform: fd.get('platform'),
        content_type: fd.get('content_type'),
        scheduled_at: fd.get('scheduled_at') ? new Date(fd.get('scheduled_at')).toISOString() : null,
        approval_deadline: fd.get('approval_deadline') ? new Date(fd.get('approval_deadline')).toISOString() : null,
        client_notes: String(fd.get('client_notes') || '').trim() || null,
        status: status,
        version_number: nextVersion,
        updated_at: new Date().toISOString(),
      };
      if (intent === 'submit_review') row.submitted_at = new Date().toISOString();

      form.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      try {
        var saved;
        if (isNew || intent === 'duplicate') {
          row.created_by = uid;
          var ins = await db.from('content_calendar_items').insert(row).select('*').single();
          if (ins.error) throw ins.error;
          saved = ins.data;
        } else {
          var upd = await db.from('content_calendar_items').update(row).eq('id', item.id).select('*').single();
          if (upd.error) throw upd.error;
          saved = upd.data;
        }

        // Save private Super Admin notes separately (never readable by client).
        var priv = String(fd.get('admin_notes') || '').trim();
        await db.from('content_calendar_admin_notes').upsert({ content_id: saved.id, notes: priv || null, updated_at: new Date().toISOString() });

        // Upload new media files.
        for (var j = 0; j < files.length; j++) {
          var f = files[j];
          var safe = f.name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80);
          var path = saved.client_id + '/' + saved.id + '/' + Date.now() + '-' + safe;
          var up = await db.storage.from('loyalty-content-media').upload(path, f, { contentType: f.type });
          if (up.error) throw up.error;
          await db.from('content_calendar_media').insert({
            content_id: saved.id, storage_path: path, file_name: f.name, mime_type: f.type, file_size: f.size, sort_order: media.length + j,
          });
        }

        // Snapshot version + audit log.
        await db.from('content_calendar_versions').upsert({
          content_id: saved.id,
          version_number: saved.version_number,
          snapshot: { title: saved.title, caption: saved.caption, platform: saved.platform, content_type: saved.content_type, scheduled_at: saved.scheduled_at, client_notes: saved.client_notes },
          created_by: uid,
        }, { onConflict: 'content_id,version_number' });

        await db.from('content_calendar_audit_log').insert({
          content_id: saved.id,
          client_id: saved.client_id,
          actor_id: uid,
          action: intent === 'submit_review' ? 'submitted_for_review' : intent === 'duplicate' ? 'duplicated' : isNew ? 'created' : 'updated',
          metadata: { status: saved.status, version: saved.version_number },
        });

        if (intent === 'submit_review') {
          await db.functions.invoke('workspace-notifications', { body: { action: 'submitted_for_review', content_id: saved.id } }).catch(function () {});
        }

        slot.innerHTML = '';
        await ctx.reload();
      } catch (err) {
        msg.textContent = 'Erreur : ' + (err.message || 'Enregistrement impossible');
        form.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
      }
    };
  }

  // ---------- 3. Super Admin Analytics (Visiteurs), SEO / GEO & Social Media Reports ----------
  var repState = { client: '', month: monthStart(new Date()), entryDate: new Date().toISOString().slice(0, 10) };

  function renderReports(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state;
    if (!repState.client && state.profiles && state.profiles.length) repState.client = state.profiles[0].id;
    var seo = (state.seo || []).find(function (x) { return x.client_id === repState.client && x.report_month === repState.month; }) ||
      (state.seo || []).find(function (x) { return x.client_id === repState.client; }) || {};
    var soc = (state.social || []).find(function (x) { return x.client_id === repState.client && x.report_month === repState.month; }) ||
      (state.social || []).find(function (x) { return x.client_id === repState.client; }) || {};
    var clientAnalytics = (state.analytics || []).filter(function (x) { return x.client_id === repState.client; });
    var curEntry = clientAnalytics.find(function (x) { return x.entry_date === repState.entryDate; }) || {};

    var analyticsRows = clientAnalytics.slice(0, 20).map(function (a) {
      return '<tr><td><strong>' + e(a.entry_date) + '</strong></td><td>' + (a.visitors || 0) + '</td><td>' + (a.page_views || 0) + '</td><td>' + ((a.calls || 0) + (a.directions || 0) + (a.leads || 0)) + '</td><td><small>' + e(a.notes || '—') + '</small></td><td><button type="button" class="small-btn" data-edit-an="' + e(a.entry_date) + '">Modifier</button> <button type="button" class="small-btn danger" data-del-an="' + e(a.id) + '">×</button></td></tr>';
    }).join('');

    var kwLines = (Array.isArray(seo.keywords) ? seo.keywords : []).map(function (k) {
      return [k.keyword || '', k.current_rank != null ? k.current_rank : (k.position || ''), k.previous_rank != null ? k.previous_rank : ''].join(' | ');
    }).join('\n');
    var taskLines = (Array.isArray(seo.tasks) ? seo.tasks : []).map(function (t) {
      return [t.status || 'todo', t.title || ''].join(' | ');
    }).join('\n');
    var recentLines = (Array.isArray(soc.recent_content) ? soc.recent_content : []).map(function (c) {
      return [c.platform || 'Instagram', c.title || '', c.metric || ''].join(' | ');
    }).join('\n');
    var rev = (state.googleReviews || []).find(function (x) { return x.client_id === repState.client && x.report_month === repState.month; }) || {};
    var curShop = (state.profiles || []).find(function (p) { return p.id === repState.client; }) || {};
    var clientAds = (state.ads || []).filter(function (x) { return x.client_id === repState.client; }).slice(0, 12);
    var adsRows = clientAds.map(function (x) {
      return '<tr><td>' + e(x.entry_date) + '</td><td>' + (x.platform === 'meta_ads' ? 'Meta Ads' : 'Google Ads') + '</td><td><strong>' + e(x.campaign_name) + '</strong></td><td>' + e(x.spend_eur) + ' €</td><td>' + (x.clicks || 0) + '</td><td>' + (x.leads || 0) + '</td><td><button type="button" class="small-btn danger" data-del-ads="' + e(x.id) + '">×</button></td></tr>';
    }).join('');

    box.innerHTML = ctx.head('RAPPORTS CLIENTS', 'SEO / GEO & Social Media', 'Saisissez les métriques, mots-clés, tâches IA/GEO et performances réseaux sociaux par client et par mois.') +
      '<section class="panel"><div class="ws-cal-controls" style="margin:0">' +
        '<select data-rep-client aria-label="Client">' + (state.profiles || []).map(function (p) { return '<option value="' + e(p.id) + '"' + (repState.client === p.id ? ' selected' : '') + '>' + e(p.business_name || 'Client') + '</option>'; }).join('') + '</select>' +
        '<input class="ws-range" type="month" data-rep-month value="' + e(repState.month.slice(0, 7)) + '" aria-label="Mois du rapport">' +
      '</div></section>' +
      '<section class="panel"><div class="panel-head"><div><h2>Analytics · Site web (Visiteurs &amp; trafic)</h2><p>Ajoutez les statistiques du site web par jour ou par mois : le client les suit par Semaine / Mois / Année et clique sur chaque barre pour voir le détail.</p></div><button class="small-btn" type="button" data-seed-analytics>Générer un exemple site web</button></div>' +
      '<form data-analytics-form><div class="form-grid">' +
        '<label class="lp-field"><span>Date *</span><input type="date" name="entry_date" required value="' + e(repState.entryDate) + '"></label>' +
        '<label class="lp-field"><span>Visiteurs *</span><input type="number" min="0" name="visitors" value="' + e(curEntry.visitors || 0) + '"></label>' +
        '<label class="lp-field"><span>Vues de pages</span><input type="number" min="0" name="page_views" value="' + e(curEntry.page_views || 0) + '"></label>' +
        '<label class="lp-field"><span>Appels</span><input type="number" min="0" name="calls" value="' + e(curEntry.calls || 0) + '"></label>' +
        '<label class="lp-field"><span>Itinéraires (Maps)</span><input type="number" min="0" name="directions" value="' + e(curEntry.directions || 0) + '"></label>' +
        '<label class="lp-field"><span>Demandes / Leads</span><input type="number" min="0" name="leads" value="' + e(curEntry.leads || 0) + '"></label>' +
        '<label class="lp-field"><span>Source Google</span><input type="number" min="0" name="source_google" value="' + e(curEntry.source_google || 0) + '"></label>' +
        '<label class="lp-field"><span>Source Réseaux sociaux</span><input type="number" min="0" name="source_social" value="' + e(curEntry.source_social || 0) + '"></label>' +
        '<label class="lp-field"><span>Source Direct</span><input type="number" min="0" name="source_direct" value="' + e(curEntry.source_direct || 0) + '"></label>' +
        '<label class="lp-field wide"><span>Note visible au clic dans Analytics</span><input name="notes" maxlength="2000" placeholder="Ex. Pic de visites suite au post Instagram de vendredi" value="' + e(curEntry.notes || '') + '"></label>' +
      '</div><div class="form-actions"><button class="lp-primary green" type="submit">Enregistrer les visiteurs</button></div><p class="lp-message" data-an-msg></p></form>' +
      (analyticsRows ? '<div class="table-wrap" style="margin-top:16px"><table class="data-table"><thead><tr><th>Date</th><th>Visiteurs</th><th>Vues</th><th>Contacts</th><th>Note</th><th></th></tr></thead><tbody>' + analyticsRows + '</tbody></table></div>' : '<p class="ws-muted" style="margin-top:12px">Aucune entrée visiteurs enregistrée pour ce client.</p>') +
      '</section>' +
      '<div class="ws-two">' +
        '<section class="panel"><div class="panel-head"><div><h2>SEO / GEO</h2><p>Visibilité locale, Google Business Profile et tâches GEO.</p></div></div>' +
        '<form data-seo-form><div class="form-grid">' +
          '<label class="lp-field"><span>Statut SEO local</span><input name="local_seo_status" placeholder="Ex. En hausse / Optimisé" value="' + e(seo.local_seo_status || '') + '"></label>' +
          '<label class="lp-field"><span>Google Business Profile</span><input name="google_business_status" placeholder="Ex. Vérifié · 4.9★" value="' + e(seo.google_business_status || '') + '"></label>' +
          '<label class="lp-field"><span>Impressions recherche</span><input type="number" min="0" name="impressions" value="' + e(seo.impressions || 0) + '"></label>' +
          '<label class="lp-field"><span>Clics recherche</span><input type="number" min="0" name="clicks" value="' + e(seo.clicks || 0) + '"></label>' +
          '<label class="lp-field wide"><span>Résumé de visibilité</span><textarea name="visibility_summary" rows="2">' + e(seo.visibility_summary || '') + '</textarea></label>' +
          '<label class="lp-field wide"><span>Mots-clés (1 par ligne : mot-clé | rang actuel | rang précédent)</span><textarea name="keywords" rows="4" placeholder="boucherie nice | 2 | 5">' + e(kwLines) + '</textarea></label>' +
          '<label class="lp-field wide"><span>Tâches IA / GEO (1 par ligne : todo|in_progress|completed | titre)</span><textarea name="tasks" rows="4" placeholder="in_progress | Ajouter FAQ structurée">' + e(taskLines) + '</textarea></label>' +
          '<label class="lp-field wide"><span>Actions recommandées</span><textarea name="recommendations" rows="2">' + e(seo.recommendations || '') + '</textarea></label>' +
          '<label class="lp-field wide"><span>Rapport mensuel</span><textarea name="monthly_report" rows="3">' + e(seo.monthly_report || '') + '</textarea></label>' +
        '</div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer SEO / GEO</button></div><p class="lp-message" data-seo-msg></p></form></section>' +

        '<section class="panel"><div class="panel-head"><div><h2>Social Media</h2><p>Performances mensuelles et contenus récents.</p></div></div>' +
        '<form data-social-form><div class="form-grid">' +
          '<label class="lp-field wide"><span>Canaux connectés (séparés par virgule)</span><input name="connected_channels" placeholder="Instagram, Facebook, TikTok, Google Business" value="' + e((soc.connected_channels || []).join(', ')) + '"></label>' +
          '<label class="lp-field"><span>Abonnés</span><input type="number" min="0" name="followers" value="' + e(soc.followers || 0) + '"></label>' +
          '<label class="lp-field"><span>Portée (Reach)</span><input type="number" min="0" name="reach" value="' + e(soc.reach || 0) + '"></label>' +
          '<label class="lp-field"><span>Impressions</span><input type="number" min="0" name="impressions" value="' + e(soc.impressions || 0) + '"></label>' +
          '<label class="lp-field"><span>Engagement (%)</span><input type="number" step="0.01" min="0" name="engagement" value="' + e(soc.engagement || 0) + '"></label>' +
          '<label class="lp-field"><span>Posts publiés</span><input type="number" min="0" name="posts_published" value="' + e(soc.posts_published || 0) + '"></label>' +
          '<label class="lp-field wide"><span>Contenus récents (1 par ligne : plateforme | titre | résultat)</span><textarea name="recent_content" rows="4" placeholder="Instagram | Reel préparation | 4 200 vues">' + e(recentLines) + '</textarea></label>' +
          '<label class="lp-field wide"><span>Résumé mensuel</span><textarea name="summary" rows="3">' + e(soc.summary || '') + '</textarea></label>' +
        '</div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer Social Media</button></div><p class="lp-message" data-social-msg></p></form></section>' +
      '</div>' +
      '<div class="ws-two" style="margin-top:16px">' +
        '<section class="panel"><div class="panel-head"><div><h2>Avis Google · Réputation</h2><p>Note moyenne, total avis, croissance mensuelle et lien Google Business Profile.</p></div></div>' +
        '<form data-reviews-form><div class="form-grid">' +
          '<label class="lp-field wide"><span>Lien d’avis Google (Google Business Profile)</span><input type="url" name="google_review_url" placeholder="https://g.page/r/…/review" value="' + e(curShop.google_review_url || '') + '"></label>' +
          '<label class="lp-field"><span>Note Google (sur 5)</span><input type="number" step="0.1" min="0" max="5" name="rating" value="' + e(rev.rating || 4.8) + '"></label>' +
          '<label class="lp-field"><span>Total avis Google</span><input type="number" min="0" name="total_reviews" value="' + e(rev.total_reviews || 0) + '"></label>' +
          '<label class="lp-field"><span>Nouveaux avis ce mois</span><input type="number" min="0" name="new_reviews_month" value="' + e(rev.new_reviews_month || 0) + '"></label>' +
          '<label class="lp-field"><span>Taux de réponse (%)</span><input type="number" min="0" max="100" name="response_rate" value="' + e(rev.response_rate || 95) + '"></label>' +
          '<label class="lp-field wide"><span>Note / synthèse</span><input name="notes" placeholder="Ex. +14 avis 5★ grâce au QR code comptoir" value="' + e(rev.notes || '') + '"></label>' +
        '</div><div class="form-actions"><button class="lp-primary" type="submit">Enregistrer Avis Google</button></div><p class="lp-message" data-rev-msg></p></form></section>' +

        '<section class="panel"><div class="panel-head"><div><h2>Publicité · Google Ads &amp; Meta Ads</h2><p>Budget, clics, leads et campagnes actives.</p></div><button class="small-btn" type="button" data-seed-ads>Générer un exemple Ads</button></div>' +
        '<form data-ads-form><div class="form-grid">' +
          '<label class="lp-field"><span>Date *</span><input type="date" name="entry_date" required value="' + e(repState.entryDate) + '"></label>' +
          '<label class="lp-field"><span>Plateforme *</span><select name="platform"><option value="google_ads">Google Ads</option><option value="meta_ads">Meta Ads</option></select></label>' +
          '<label class="lp-field wide"><span>Nom de la campagne *</span><input name="campaign_name" required placeholder="Ex. Google Search · Local" value="Google Search · Local"></label>' +
          '<label class="lp-field"><span>Statut</span><select name="campaign_status"><option value="active">Active</option><option value="paused">En pause</option><option value="completed">Terminée</option></select></label>' +
          '<label class="lp-field"><span>Budget dépensé (€)</span><input type="number" step="0.01" min="0" name="spend_eur" value="0"></label>' +
          '<label class="lp-field"><span>Clics</span><input type="number" min="0" name="clicks" value="0"></label>' +
          '<label class="lp-field"><span>Impressions</span><input type="number" min="0" name="impressions" value="0"></label>' +
          '<label class="lp-field"><span>Leads</span><input type="number" min="0" name="leads" value="0"></label>' +
          '<label class="lp-field wide"><span>Note campagne</span><input name="notes" placeholder="Ex. Mots-clés locaux haute intention"></label>' +
        '</div><div class="form-actions"><button class="lp-primary green" type="submit">Enregistrer Publicité</button></div><p class="lp-message" data-ads-msg></p></form>' +
        (adsRows ? '<div class="table-wrap" style="margin-top:14px"><table class="data-table"><thead><tr><th>Date</th><th>Régie</th><th>Campagne</th><th>Budget</th><th>Clics</th><th>Leads</th><th></th></tr></thead><tbody>' + adsRows + '</tbody></table></div>' : '') +
        '</section>' +
      '</div>';

    box.querySelector('[data-rep-client]').onchange = function () { repState.client = this.value; renderReports(ctx); };
    box.querySelector('[data-rep-month]').onchange = function () { if (this.value) { repState.month = this.value + '-01'; renderReports(ctx); } };
    var anForm = box.querySelector('[data-analytics-form]');
    anForm.elements.entry_date.onchange = function () { if (this.value) { repState.entryDate = this.value; renderReports(ctx); } };
    anForm.onsubmit = async function (ev) {
      ev.preventDefault();
      var fd = new FormData(anForm), msg = anForm.querySelector('[data-an-msg]');
      var sess = (await db.auth.getSession()).data.session;
      var payload = {
        client_id: repState.client,
        entry_date: String(fd.get('entry_date') || repState.entryDate),
        visitors: Number(fd.get('visitors')) || 0,
        page_views: Number(fd.get('page_views')) || 0,
        calls: Number(fd.get('calls')) || 0,
        directions: Number(fd.get('directions')) || 0,
        leads: Number(fd.get('leads')) || 0,
        source_google: Number(fd.get('source_google')) || 0,
        source_social: Number(fd.get('source_social')) || 0,
        source_direct: Number(fd.get('source_direct')) || 0,
        notes: String(fd.get('notes') || '').trim() || null,
        updated_by: sess && sess.user ? sess.user.id : null,
        updated_at: new Date().toISOString(),
      };
      var r = await db.from('client_analytics_entries').upsert(payload, { onConflict: 'client_id,entry_date' });
      msg.style.color = r.error ? '#c53939' : '#15803D';
      msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Données visiteurs enregistrées ✓';
      if (!r.error) { repState.entryDate = payload.entry_date; await ctx.reload(); }
    };
    box.querySelectorAll('[data-edit-an]').forEach(function (b) {
      b.onclick = function () { repState.entryDate = b.dataset.editAn; renderReports(ctx); };
    });
    box.querySelectorAll('[data-del-an]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Supprimer cette entrée ?')) return;
        await db.from('client_analytics_entries').delete().eq('id', b.dataset.delAn);
        await ctx.reload();
      };
    });
    var seedBtn = box.querySelector('[data-seed-analytics]');
    if (seedBtn) {
      seedBtn.onclick = async function () {
        if (!confirm('Ajouter des données d’exemple site web (année en cours + cette semaine) pour ce client ?')) return;
        seedBtn.disabled = true; seedBtn.textContent = 'Création…';
        var sess = (await db.auth.getSession()).data.session;
        var uid = sess && sess.user ? sess.user.id : null;
        var now = new Date(), yr = now.getFullYear(), rows = [];
        var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var monthlySeed = [
          [180, 490, 8, 12, 6, 110, 45, 25, 'Lancement du suivi site web'],
          [215, 580, 10, 15, 8, 130, 55, 30, 'Optimisation page d’accueil'],
          [260, 710, 12, 18, 11, 160, 68, 32, 'Nouvelle section services en ligne'],
          [295, 820, 14, 21, 13, 185, 72, 38, 'Campagne Google locale'],
          [340, 950, 17, 25, 16, 215, 82, 43, 'Pic de visites suite aux avis Google'],
          [385, 1090, 19, 29, 18, 245, 92, 48, 'Offre d’été mise en avant'],
          [410, 1160, 21, 32, 20, 260, 98, 52, 'Trafic organique en hausse'],
          [365, 1020, 18, 28, 15, 230, 88, 47, 'Période estivale stable'],
          [445, 1280, 24, 35, 22, 290, 102, 53, 'Rentrée : forte demande formulaire'],
          [490, 1410, 27, 39, 26, 320, 112, 58, 'Articles SEO indexés sur Google'],
          [535, 1560, 31, 44, 29, 350, 120, 65, 'Promo automne · meilleur taux de conversion'],
          [580, 1710, 34, 48, 33, 380, 130, 70, 'Fêtes de fin d’année : record de visiteurs']
        ];
        for (var mo = 0; mo <= now.getMonth(); mo++) {
          var s = monthlySeed[mo];
          rows.push({
            client_id: repState.client,
            entry_date: yr + '-' + String(mo + 1).padStart(2, '0') + '-15',
            visitors: s[0], page_views: s[1], calls: s[2], directions: s[3], leads: s[4],
            source_google: s[5], source_social: s[6], source_direct: s[7], notes: s[8],
            updated_by: uid, updated_at: new Date().toISOString()
          });
        }
        // Also seed the last 7 days so "Semaine" and "Mois" views show rich daily bars immediately.
        var dailyNotes = ['Trafic Google Maps', 'Visites mobiles', 'Pic formulaire contact', 'Partage Instagram', 'Recherche locale', 'Visites week-end', 'Activité du jour'];
        for (var d = 6; d >= 0; d--) {
          var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - d);
          var v = 24 + ((6 - d) * 5) + (d % 2 === 0 ? 7 : 0);
          rows.push({
            client_id: repState.client,
            entry_date: iso(dt),
            visitors: v, page_views: Math.round(v * 2.8), calls: Math.max(1, Math.round(v / 14)), directions: Math.max(2, Math.round(v / 10)), leads: Math.max(1, Math.round(v / 12)),
            source_google: Math.round(v * 0.62), source_social: Math.round(v * 0.24), source_direct: Math.max(1, v - Math.round(v * 0.62) - Math.round(v * 0.24)),
            notes: dailyNotes[6 - d], updated_by: uid, updated_at: new Date().toISOString()
          });
        }
        var r = await db.from('client_analytics_entries').upsert(rows, { onConflict: 'client_id,entry_date' });
        seedBtn.disabled = false; seedBtn.textContent = r.error ? 'Erreur' : 'Exemple ajouté ✓';
        if (!r.error) await ctx.reload();
      };
    }

    box.querySelector('[data-seo-form]').onsubmit = async function (ev) {
      ev.preventDefault();
      var f = ev.currentTarget, fd = new FormData(f), msg = f.querySelector('[data-seo-msg]');
      var keywords = String(fd.get('keywords') || '').split('\n').map(function (l) {
        var p = l.split('|').map(function (s) { return s.trim(); });
        return p[0] ? { keyword: p[0], current_rank: p[1] || '—', previous_rank: p[2] || '—' } : null;
      }).filter(Boolean);
      var tasks = String(fd.get('tasks') || '').split('\n').map(function (l) {
        var p = l.split('|').map(function (s) { return s.trim(); });
        if (!p[0]) return null;
        var st = ['todo', 'in_progress', 'completed'].indexOf(p[0]) >= 0 ? p[0] : 'todo';
        return { status: st, title: p[1] || p[0] };
      }).filter(Boolean);
      var sess = (await db.auth.getSession()).data.session;
      var r = await db.from('seo_geo_metrics').upsert({
        client_id: repState.client,
        report_month: repState.month,
        local_seo_status: String(fd.get('local_seo_status') || '').trim() || null,
        google_business_status: String(fd.get('google_business_status') || '').trim() || null,
        impressions: Number(fd.get('impressions')) || 0,
        clicks: Number(fd.get('clicks')) || 0,
        visibility_summary: String(fd.get('visibility_summary') || '').trim() || null,
        keywords: keywords,
        tasks: tasks,
        recommendations: String(fd.get('recommendations') || '').trim() || null,
        monthly_report: String(fd.get('monthly_report') || '').trim() || null,
        updated_by: sess && sess.user ? sess.user.id : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'client_id,report_month' });
      msg.style.color = r.error ? '#c53939' : '#15803D';
      msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Rapport SEO / GEO enregistré ✓';
      if (!r.error) await ctx.reload();
    };

    box.querySelector('[data-social-form]').onsubmit = async function (ev) {
      ev.preventDefault();
      var f = ev.currentTarget, fd = new FormData(f), msg = f.querySelector('[data-social-msg]');
      var channels = String(fd.get('connected_channels') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      var recent = String(fd.get('recent_content') || '').split('\n').map(function (l) {
        var p = l.split('|').map(function (s) { return s.trim(); });
        return p[0] ? { platform: p[0], title: p[1] || p[0], metric: p[2] || '' } : null;
      }).filter(Boolean);
      var sess = (await db.auth.getSession()).data.session;
      var r = await db.from('social_media_metrics').upsert({
        client_id: repState.client,
        report_month: repState.month,
        connected_channels: channels,
        followers: Number(fd.get('followers')) || 0,
        reach: Number(fd.get('reach')) || 0,
        impressions: Number(fd.get('impressions')) || 0,
        engagement: Number(fd.get('engagement')) || 0,
        posts_published: Number(fd.get('posts_published')) || 0,
        recent_content: recent,
        summary: String(fd.get('summary') || '').trim() || null,
        updated_by: sess && sess.user ? sess.user.id : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'client_id,report_month' });
      msg.style.color = r.error ? '#c53939' : '#15803D';
      msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Rapport Social Media enregistré ✓';
      if (!r.error) await ctx.reload();
    };

    box.querySelector('[data-reviews-form]').onsubmit = async function (ev) {
      ev.preventDefault();
      var f = ev.currentTarget, fd = new FormData(f), msg = f.querySelector('[data-rev-msg]');
      var sess = (await db.auth.getSession()).data.session;
      var urlVal = String(fd.get('google_review_url') || '').trim();
      var rUrl = await db.rpc('admin_set_google_review_url', { p_client_id: repState.client, p_url: urlVal });
      if (rUrl.error) { msg.style.color = '#c53939'; msg.textContent = 'Erreur lien : ' + rUrl.error.message; return; }
      var r = await db.from('client_google_reviews_metrics').upsert({
        client_id: repState.client,
        report_month: repState.month,
        rating: Number(fd.get('rating')) || 0,
        total_reviews: Number(fd.get('total_reviews')) || 0,
        new_reviews_month: Number(fd.get('new_reviews_month')) || 0,
        response_rate: Number(fd.get('response_rate')) || 0,
        notes: String(fd.get('notes') || '').trim() || null,
        updated_by: sess && sess.user ? sess.user.id : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'client_id,report_month' });
      msg.style.color = r.error ? '#c53939' : '#15803D';
      msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Avis Google enregistrés ✓';
      if (!r.error) await ctx.reload();
    };

    box.querySelector('[data-ads-form]').onsubmit = async function (ev) {
      ev.preventDefault();
      var f = ev.currentTarget, fd = new FormData(f), msg = f.querySelector('[data-ads-msg]');
      var sess = (await db.auth.getSession()).data.session;
      var r = await db.from('client_ads_entries').upsert({
        client_id: repState.client,
        entry_date: String(fd.get('entry_date') || repState.entryDate),
        platform: String(fd.get('platform') || 'google_ads'),
        campaign_name: String(fd.get('campaign_name') || 'Campagne').trim(),
        campaign_status: String(fd.get('campaign_status') || 'active'),
        spend_eur: Number(fd.get('spend_eur')) || 0,
        clicks: Number(fd.get('clicks')) || 0,
        impressions: Number(fd.get('impressions')) || 0,
        leads: Number(fd.get('leads')) || 0,
        notes: String(fd.get('notes') || '').trim() || null,
        updated_by: sess && sess.user ? sess.user.id : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'client_id,entry_date,platform,campaign_name' });
      msg.style.color = r.error ? '#c53939' : '#15803D';
      msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Données Publicité enregistrées ✓';
      if (!r.error) await ctx.reload();
    };

    box.querySelectorAll('[data-del-ads]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Supprimer cette entrée publicité ?')) return;
        await db.from('client_ads_entries').delete().eq('id', b.dataset.delAds);
        await ctx.reload();
      };
    });

    var seedAdsBtn = box.querySelector('[data-seed-ads]');
    if (seedAdsBtn) {
      seedAdsBtn.onclick = async function () {
        if (!confirm('Générer un exemple Google Ads & Meta Ads (année en cours + cette semaine) pour ce client ?')) return;
        seedAdsBtn.disabled = true; seedAdsBtn.textContent = 'Création…';
        var sess = (await db.auth.getSession()).data.session;
        var uid = sess && sess.user ? sess.user.id : null;
        var now = new Date(), yr = now.getFullYear(), rows = [];
        var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        for (var mo = 0; mo <= now.getMonth(); mo++) {
          var dt = yr + '-' + String(mo + 1).padStart(2, '0') + '-15';
          rows.push({ client_id: repState.client, entry_date: dt, platform: 'google_ads', campaign_name: 'Google Search · Local', campaign_status: 'active', spend_eur: 220 + mo * 15, clicks: 185 + mo * 18, impressions: 4200 + mo * 350, leads: 14 + mo * 2, notes: 'Mots-clés locaux', updated_by: uid, updated_at: new Date().toISOString() });
          rows.push({ client_id: repState.client, entry_date: dt, platform: 'meta_ads', campaign_name: 'Meta · Offre Découverte', campaign_status: 'active', spend_eur: 150 + mo * 10, clicks: 260 + mo * 22, impressions: 9800 + mo * 700, leads: 11 + mo, notes: 'Instagram & Facebook', updated_by: uid, updated_at: new Date().toISOString() });
        }
        for (var d = 6; d >= 0; d--) {
          var ddt = new Date(yr, now.getMonth(), now.getDate() - d);
          rows.push({ client_id: repState.client, entry_date: iso(ddt), platform: 'google_ads', campaign_name: 'Google Search · Local', campaign_status: 'active', spend_eur: 14 + (d % 3) * 3, clicks: 16 + (6 - d) * 2, impressions: 340 + (6 - d) * 25, leads: 2 + (d % 2), notes: 'Recherche locale', updated_by: uid, updated_at: new Date().toISOString() });
          rows.push({ client_id: repState.client, entry_date: iso(ddt), platform: 'meta_ads', campaign_name: 'Meta · Offre Découverte', campaign_status: 'active', spend_eur: 11 + (d % 2) * 3, clicks: 24 + (6 - d) * 3, impressions: 820 + (6 - d) * 60, leads: 1 + ((6 - d) % 3), notes: 'Stories & Reels', updated_by: uid, updated_at: new Date().toISOString() });
        }
        var r = await db.from('client_ads_entries').upsert(rows, { onConflict: 'client_id,entry_date,platform,campaign_name' });
        seedAdsBtn.disabled = false; seedAdsBtn.textContent = r.error ? 'Erreur' : 'Exemple Ads ajouté ✓';
        if (!r.error) await ctx.reload();
      };
    }
  }

  // ---------- 4. Super Admin Credits & Client Requests ----------
  var crState = { client: '', status: '' };
  var CREDIT_CATS = { website_update: 'Modification site web', content_change: 'Texte / Photo / Tarif', new_section: 'Nouvelle section / Promo', seo_update: 'SEO / Google Business', bug_fix: 'Correction / Technique', other: 'Autre demande' };
  var CREDIT_STATUSES = [
    ['pending', 'En attente'],
    ['in_progress', 'En cours'],
    ['in_review', 'Prêt à vérifier'],
    ['completed', 'Terminée'],
    ['cancelled', 'Annulée'],
  ];

  function renderCredits(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state;
    var firstClient = (state.profiles && state.profiles[0] && state.profiles[0].id) || '';
    var walletClient = crState.client || firstClient;
    var bal = (state.creditBalances || []).find(function (b) { return b.client_id === walletClient; }) || { credits_total: 0, credits_used: 0, plan_label: 'Pack Crédits' };
    var remaining = Math.max(0, (Number(bal.credits_total) || 0) - (Number(bal.credits_used) || 0));
    var shopName = function (id) {
      var s = (state.profiles || []).find(function (p) { return p.id === id; });
      return (s && s.business_name) || 'Client';
    };
    var items = (state.creditRequests || []).filter(function (x) {
      return (!crState.client || x.client_id === crState.client) &&
        (!crState.status || x.status === crState.status);
    });

    var cardsHtml = items.length ? items.map(function (r) {
      return '<article class="ws-task-card" data-admin-req="' + e(r.id) + '">' +
        '<div class="ws-task-top"><div><strong>' + e(r.title) + '</strong><small>' + e(shopName(r.client_id)) + ' · ' + e(CREDIT_CATS[r.category] || r.category) + (r.priority === 'urgent' ? ' · <b style="color:#b91c1c">Urgent</b>' : '') + ' · ' + fmtDate(r.created_at) + '</small></div>' +
        '<span class="badge ' + e(r.status) + '">' + e(labelOf(CREDIT_STATUSES, r.status)) + '</span></div>' +
        (r.page_url ? '<p class="ws-muted" style="margin:6px 0 0;font-size:12px">Page : <a href="' + e(r.page_url) + '" target="_blank" rel="noopener">' + e(r.page_url) + '</a></p>' : '') +
        '<p class="ws-task-desc">' + e(r.description).replace(/\n/g, '<br>') + '</p>' +
        (r.client_feedback ? '<div class="ws-reply-box"><strong>Retour client :</strong><p>' + e(r.client_feedback) + '</p></div>' : '') +
        '<form data-req-update="' + e(r.id) + '" style="margin-top:12px"><div class="form-grid">' +
          '<label class="lp-field"><span>Statut</span><select name="status">' + CREDIT_STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (r.status === s[0] ? ' selected' : '') + '>' + e(s[1]) + '</option>'; }).join('') + '</select></label>' +
          '<label class="lp-field"><span>Coût (crédits)</span><input type="number" min="0" name="credits_cost" value="' + e(r.credits_cost != null ? r.credits_cost : 1) + '"></label>' +
          '<label class="lp-field wide"><span>Réponse visible par le client</span><textarea name="admin_reply" rows="2" placeholder="Ex. Modification effectuée sur la page tarifs, merci de vérifier !">' + e(r.admin_reply || '') + '</textarea></label>' +
        '</div><div class="form-actions"><button class="lp-primary" type="submit">Mettre à jour &amp; notifier</button></div><p class="lp-message" data-req-msg></p></form>' +
      '</article>';
    }).join('') : '<div class="empty-state">Aucune demande client pour ces filtres.</div>';

    box.innerHTML = ctx.head('CREDITS & DEMANDES', 'Credits & tâches clients', 'Gérez le solde de crédits de chaque client et traitez ses demandes de modification de site web.') +
      '<section class="panel"><div class="ws-cal-controls" style="margin:0">' +
        '<select data-cr-client aria-label="Client"><option value="">Tous les clients</option>' +
        (state.profiles || []).map(function (p) { return '<option value="' + e(p.id) + '"' + (crState.client === p.id ? ' selected' : '') + '>' + e(p.business_name || 'Client') + '</option>'; }).join('') + '</select>' +
        '<select data-cr-status aria-label="Statut"><option value="">Tous les statuts</option>' +
        CREDIT_STATUSES.map(function (s) { return '<option value="' + s[0] + '"' + (crState.status === s[0] ? ' selected' : '') + '>' + e(s[1]) + '</option>'; }).join('') + '</select>' +
      '</div></section>' +
      (walletClient ? '<section class="panel"><div class="panel-head"><div><h2>Solde crédits · ' + e(shopName(walletClient)) + '</h2><p>Restants : <strong>' + remaining + '</strong> · Utilisés : ' + (bal.credits_used || 0) + ' / ' + (bal.credits_total || 0) + '</p></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="small-btn" type="button" data-add-credits="5">+5 crédits</button><button class="small-btn" type="button" data-add-credits="10">+10 crédits</button></div></div>' +
        '<form data-balance-form><div class="form-grid">' +
          '<label class="lp-field"><span>Total crédits alloués</span><input type="number" min="0" name="credits_total" value="' + e(bal.credits_total || 0) + '"></label>' +
          '<label class="lp-field"><span>Crédits utilisés</span><input type="number" min="0" name="credits_used" value="' + e(bal.credits_used || 0) + '"></label>' +
          '<label class="lp-field"><span>Nom du pack</span><input name="plan_label" value="' + e(bal.plan_label || 'Pack Crédits') + '"></label>' +
        '</div><div class="form-actions"><button class="lp-primary green" type="submit">Enregistrer le solde</button></div><p class="lp-message" data-bal-msg></p></form></section>' : '') +
      '<section class="panel"><div class="panel-head"><div><h2>Demandes des clients (' + items.length + ')</h2><p>Passer une demande en « En cours », « Prêt à vérifier » ou « Terminée » déduit automatiquement son coût en crédits et notifie le client.</p></div></div>' + cardsHtml + '</section>';

    box.querySelector('[data-cr-client]').onchange = function () { crState.client = this.value; renderCredits(ctx); };
    box.querySelector('[data-cr-status]').onchange = function () { crState.status = this.value; renderCredits(ctx); };
    var balForm = box.querySelector('[data-balance-form]');
    if (balForm) {
      var saveBalance = async function (total, used, label) {
        var msg = balForm.querySelector('[data-bal-msg]');
        var sess = (await db.auth.getSession()).data.session;
        var r = await db.from('client_credit_balances').upsert({
          client_id: walletClient,
          credits_total: Math.max(0, Number(total) || 0),
          credits_used: Math.max(0, Number(used) || 0),
          plan_label: String(label || 'Pack Crédits').trim() || 'Pack Crédits',
          updated_by: sess && sess.user ? sess.user.id : null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'client_id' });
        msg.style.color = r.error ? '#c53939' : '#15803D';
        msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Solde enregistré ✓';
        if (!r.error) await ctx.reload();
      };
      balForm.onsubmit = function (ev) {
        ev.preventDefault();
        var fd = new FormData(balForm);
        saveBalance(fd.get('credits_total'), fd.get('credits_used'), fd.get('plan_label'));
      };
      box.querySelectorAll('[data-add-credits]').forEach(function (b) {
        b.onclick = function () {
          var add = Number(b.dataset.addCredits) || 0;
          saveBalance((Number(bal.credits_total) || 0) + add, bal.credits_used || 0, bal.plan_label);
        };
      });
    }
    box.querySelectorAll('[data-req-update]').forEach(function (rf) {
      rf.onsubmit = async function (ev) {
        ev.preventDefault();
        var fd = new FormData(rf), msg = rf.querySelector('[data-req-msg]'), btn = rf.querySelector('[type=submit]');
        btn.disabled = true; btn.textContent = 'Enregistrement…';
        var r = await db.rpc('admin_update_credit_request', {
          p_request_id: rf.dataset.reqUpdate,
          p_status: String(fd.get('status') || 'pending'),
          p_credits_cost: Number(fd.get('credits_cost')) || 0,
          p_admin_reply: String(fd.get('admin_reply') || '').trim()
        });
        btn.disabled = false; btn.textContent = 'Mettre à jour & notifier';
        msg.style.color = r.error ? '#c53939' : '#15803D';
        msg.textContent = r.error ? 'Erreur : ' + r.error.message : 'Demande mise à jour & client notifié ✓';
        if (!r.error) await ctx.reload();
      };
    });
  }

  // ---------- 5. Super Admin Direct Messaging (Support / Chat) ----------
  var chatState = { client: '' };

  function renderChat(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state;
    var allMsgs = state.chatMessages || [];
    var byClient = {};
    allMsgs.forEach(function (m) {
      if (!byClient[m.client_id]) byClient[m.client_id] = [];
      byClient[m.client_id].push(m);
    });
    var clients = (state.profiles || []).slice().sort(function (a, b) {
      var ma = byClient[a.id] || [], mb = byClient[b.id] || [];
      var ua = ma.filter(function (x) { return x.sender_role === 'client' && !x.read_by_admin; }).length;
      var ub = mb.filter(function (x) { return x.sender_role === 'client' && !x.read_by_admin; }).length;
      if (ub !== ua) return ub - ua;
      var ta = ma.length ? new Date(ma[ma.length - 1].created_at).getTime() : 0;
      var tb = mb.length ? new Date(mb[mb.length - 1].created_at).getTime() : 0;
      return tb - ta;
    });
    if (!chatState.client && clients[0]) chatState.client = clients[0].id;
    var activeShop = clients.find(function (p) { return p.id === chatState.client; }) || clients[0] || null;
    var msgs = activeShop ? (byClient[activeShop.id] || []) : [];

    var unreadActive = msgs.filter(function (x) { return x.sender_role === 'client' && !x.read_by_admin; });
    if (activeShop && unreadActive.length) {
      db.rpc('mark_support_messages_read', { p_client_id: activeShop.id }).then(function () {
        unreadActive.forEach(function (x) { x.read_by_admin = true; });
        var rem = allMsgs.filter(function (x) { return x.sender_role === 'client' && !x.read_by_admin; }).length;
        document.querySelectorAll('[data-admin-chat-count]').forEach(function (c) { c.textContent = rem; c.hidden = !rem; });
      });
    }

    var threadsHtml = clients.map(function (p) {
      var list = byClient[p.id] || [];
      var last = list[list.length - 1];
      var unread = list.filter(function (x) { return x.sender_role === 'client' && !x.read_by_admin; }).length;
      return '<button type="button" class="ws-chat-thread' + (activeShop && activeShop.id === p.id ? ' is-active' : '') + '" data-chat-client="' + e(p.id) + '">' +
        '<span><strong>' + e(p.business_name || 'Client') + '</strong><small>' + e(last ? last.body : 'Aucun message') + '</small></span>' +
        (unread ? '<span class="ws-chat-badge">' + unread + '</span>' : '') + '</button>';
    }).join('');

    var quickReplies = ['Bien reçu, notre équipe s’en occupe !', 'C’est mis en ligne, pouvez-vous vérifier ?', 'On peut s’appeler aujourd’hui si vous voulez en discuter.'];
    var msgsHtml = msgs.length ? msgs.map(function (m) {
      var me = m.sender_role === 'admin';
      return '<div class="ws-msg ' + (me ? 'is-me' : 'is-them') + '"><div class="ws-msg-meta"><strong>' + e(me ? 'Équipe Stamup' : (m.sender_name || (activeShop && activeShop.business_name) || 'Client')) + '</strong><span>' + fmtDate(m.created_at) + '</span></div><div>' + e(m.body).replace(/\n/g, '<br>') + '</div></div>';
    }).join('') : '<div class="empty-state">Aucun message avec ce client. Envoyez un message de bienvenue !</div>';

    box.innerHTML = ctx.head('MESSAGERIE DIRECTE', 'Support & Chat clients', 'Un fil de conversation unique avec chaque client directement dans Stamup.') +
      '<div class="ws-chat-inbox">' +
        '<section class="panel"><div class="panel-head"><div><h2>Conversations</h2></div></div><div class="ws-chat-threads">' + (threadsHtml || '<div class="empty-state">Aucun client.</div>') + '</div></section>' +
        (activeShop ? '<section class="panel ws-chat-box"><div class="panel-head"><div><h2>' + e(activeShop.business_name || 'Client') + '</h2><p>' + e(activeShop.city || 'Fil direct client') + '</p></div></div>' +
          '<div class="ws-chat-list" data-admin-chat-list>' + msgsHtml + '</div>' +
          '<div class="ws-chips" style="margin-bottom:10px">' + quickReplies.map(function (q, i) { return '<button type="button" class="small-btn" data-admin-quick="' + i + '">' + e(q) + '</button>'; }).join('') + '</div>' +
          '<form class="ws-chat-form" data-admin-chat-form><textarea name="body" rows="2" required maxlength="4000" placeholder="Répondre au client… (Entrée pour envoyer)"></textarea><button class="lp-primary green" type="submit">Envoyer</button></form>' +
          '<p class="lp-message" data-admin-chat-msg></p></section>' : '<section class="panel"><div class="empty-state">Sélectionnez un client.</div></section>') +
      '</div>';

    box.querySelectorAll('[data-chat-client]').forEach(function (b) {
      b.onclick = function () { chatState.client = b.dataset.chatClient; renderChat(ctx); };
    });
    var listEl = box.querySelector('[data-admin-chat-list]');
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
    var form = box.querySelector('[data-admin-chat-form]');
    if (form && activeShop) {
      var ta = form.elements.body, msgEl = box.querySelector('[data-admin-chat-msg]');
      box.querySelectorAll('[data-admin-quick]').forEach(function (b) {
        b.onclick = function () { ta.value = quickReplies[Number(b.dataset.adminQuick)]; ta.focus(); };
      });
      ta.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = async function (ev) {
        ev.preventDefault();
        var text = ta.value.trim(); if (!text) return;
        var btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '…'; msgEl.textContent = '';
        var r = await db.rpc('send_support_message', { p_body: text, p_client_id: activeShop.id });
        btn.disabled = false; btn.textContent = 'Envoyer';
        if (r.error) { msgEl.style.color = '#c53939'; msgEl.textContent = 'Erreur : ' + r.error.message; return; }
        ta.value = '';
        await ctx.reload();
      };
    }
  }

  return { features: renderFeatures, content: renderContent, reports: renderReports, credits: renderCredits, chat: renderChat };
})();
