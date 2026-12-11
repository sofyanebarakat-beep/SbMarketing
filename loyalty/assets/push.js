// Shop dashboard — "Notifications push" (#push).
// The shop writes a short offer, picks a group of card holders and sends it now or later.
// Every customer of the group sees it on their card; those who turned notifications on also get it on their phone.
// Rendered by client.js, which passes its Supabase client, state and helpers.
(function () {
  'use strict';
  var AUDIENCES = [
    ['all', 'Tous les clients', 'Toutes les personnes qui ont votre carte.'],
    ['top10', 'Meilleurs clients (top 10 %)', 'Ceux qui viennent le plus souvent.'],
    ['near_reward', 'Proches d’une récompense', 'À 2 tampons ou moins de leur cadeau.'],
    ['inactive30', 'Clients inactifs (30 jours)', 'Pas venus depuis plus d’un mois.'],
    ['new30', 'Nouveaux clients (30 jours)', 'Inscrits ce dernier mois.']
  ];
  var IDEAS = [
    ['Offre du jour', 'Offre du jour ☀️', 'Aujourd’hui seulement : -10 % sur votre commande. Présentez votre carte en caisse.'],
    ['Double tampon', 'Double tampon ce week-end', 'Samedi et dimanche, chaque visite compte double sur votre carte. À très vite !'],
    ['Nouveauté', 'Nouveau chez nous ✨', 'Venez découvrir notre nouveauté de la semaine, on vous attend !'],
    ['On vous attend', 'Vous nous manquez !', 'Cela fait un moment… Passez nous voir cette semaine, une surprise vous attend.']
  ];
  var STATUS = { scheduled: ['Programmé', 'pending'], sending: ['En cours', 'in_progress'], sent: ['Envoyé', 'approved'], failed: ['Échec', 'rejected'], cancelled: ['Annulé', ''] };
  var ERRORS = {
    daily_limit: 'Limite atteinte : 3 messages par jour au maximum, pour ne pas lasser vos clients.',
    empty_audience: 'Aucun client dans ce groupe pour le moment. Choisissez un autre public.',
    program_not_active: 'Votre carte doit être en ligne pour envoyer des notifications.',
    invalid_title: 'Le titre doit faire entre 2 et 60 caractères.',
    invalid_body: 'Le message doit faire entre 2 et 200 caractères.',
    invalid_date: 'Choisissez une date dans les 60 prochains jours.'
  };

  var TABS = [['send', 'Nouveau message', 'Message'], ['winback', 'Relance automatique', 'Relance auto'], ['track', 'Suivi des ouvertures', 'Suivi'], ['history', 'Historique', 'Historique']], tab = 'send';
  function render(ctx) {
    var box = ctx.box, db = ctx.db, state = ctx.state, esc = ctx.esc, icon = ctx.icon;
    var shop = (state.profile && state.profile.business_name) || 'Votre commerce';
    var active = state.program && state.program.status === 'active';
    var data = null;

    function svg(p) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
    var I = {
      bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
      users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
      send: svg('<path d="M14.54 21.69a.5.5 0 0 0 .94-.03l6.5-19a.5.5 0 0 0-.64-.64l-19 6.5a.5.5 0 0 0-.03.94l7.93 3.18a2 2 0 0 1 1.11 1.11z"/><path d="m21.85 2.15-10.94 10.94"/>'),
      info: svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'),
      lock: svg('<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
      phone: svg('<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>')
    };
    function when(v) { return v ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(v)) : '—'; }
    function aud(k) { return (data && data.audiences && data.audiences[k]) || { recipients: 0, push: 0 }; }
    function label(k) { if (k === 'winback') return 'Relance automatique (bas 30 %)'; var a = AUDIENCES.find(function (x) { return x[0] === k; }); return a ? a[1] : k; }
    function initials(v) { return String(v).split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() || 'SB'; }
    function localInput(d) { var p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); }

    box.innerHTML = ctx.head('', 'Notifications push', 'Envoyez une offre ou une nouvelle directement sur le téléphone de vos clients.') +
      (active ? '' : '<div class="sbx-banner warning">' + I.lock + '<div><strong>Disponible quand votre carte est en ligne</strong><p>Terminez la configuration de votre carte de fidélité pour écrire à vos clients.</p></div><a class="lp-secondary" href="#card" style="margin-left:auto">Ma carte</a></div>') +
      '<section class="stats-grid push-stats" data-push-stats><div class="stat-card"><small>Clients avec la carte</small><strong>—</strong><span>Chargement…</span></div><div class="stat-card"><small>Notifications activées</small><strong>—</strong><span></span></div><div class="stat-card"><small>Messages envoyés</small><strong>—</strong><span></span></div><div class="stat-card"><small>Aujourd’hui</small><strong>—</strong><span></span></div></section>' +
      '<div class="ov-tabs push-tabs" role="tablist" aria-label="Notifications">' + TABS.map(function (t) { return '<button type="button" role="tab" data-push-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"><span class="tab-long">' + t[1] + '</span><span class="tab-short">' + t[2] + '</span>' + (t[0] === 'history' ? ' <span class="push-tab-count" data-hist-count></span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div data-tab-panel="send"' + (tab === 'send' ? '' : ' hidden') + '>' +
      '<div class="push-layout">' +
        '<form class="push-form" data-push-form novalidate>' +
          '<section class="panel"><h2 class="push-step"><i>1</i>Message</h2>' +
            '<div class="push-ideas" aria-label="Idées de message">' + IDEAS.map(function (x, i) { return '<button type="button" class="push-idea" data-idea="' + i + '">' + esc(x[0]) + '</button>'; }).join('') + '</div>' +
            '<label class="lp-field"><span>Titre <em><b data-count="title">0</b>/60</em></span><input name="title" maxlength="60" placeholder="Ex. Menu du midi à 14,99 €" required></label>' +
            '<label class="lp-field" style="margin-top:12px"><span>Message <em><b data-count="body">0</b>/200</em></span><textarea name="body" maxlength="200" rows="4" placeholder="Ex. Aujourd’hui seulement : café + déjeuner à 14,99 €. Présentez votre carte en caisse." required></textarea></label>' +
          '</section>' +
          '<section class="panel"><h2 class="push-step"><i>2</i>Public</h2>' +
            '<label class="lp-field"><span>Qui reçoit ce message ?</span><select name="audience">' + AUDIENCES.map(function (a) { return '<option value="' + a[0] + '">' + esc(a[1]) + '</option>'; }).join('') + '</select></label>' +
            '<p class="push-hint" data-aud-hint></p>' +
            '<div class="push-estimate" data-estimate>' + I.users + '<div><strong>Estimation des destinataires</strong><p>Chargement…</p></div></div>' +
          '</section>' +
          '<section class="panel"><h2 class="push-step"><i>3</i>Envoi</h2>' +
            '<div class="push-when">' +
              '<label class="push-choice"><input type="radio" name="when" value="now" checked><span><b>Envoyer maintenant</b><small>Le message part immédiatement.</small></span></label>' +
              '<label class="push-choice"><input type="radio" name="when" value="later"><span><b>Programmer</b><small>Choisissez la date et l’heure d’envoi.</small></span></label>' +
            '</div>' +
            '<label class="lp-field push-date" data-date hidden><span>Date et heure</span><input type="datetime-local" name="send_at"></label>' +
            '<p class="push-note">' + I.info + '<span>Le délai de réception peut varier selon le réseau et les réglages du téléphone. Les clients sans notifications voient le message en ouvrant leur carte.</span></p>' +
            '<div class="push-actions"><p class="lp-message" data-msg role="alert"></p><button class="lp-primary push-send" type="submit" ' + (active ? '' : 'disabled') + '>' + I.send + '<span data-send-label>Envoyer maintenant</span></button></div>' +
          '</section>' +
        '</form>' +
        '<aside class="push-side">' +
          '<p class="push-phone-label">Aperçu sur le téléphone du client</p>' +
          '<div class="push-phone" aria-label="Aperçu sur le téléphone"><span class="push-btn push-btn-a"></span><span class="push-btn push-btn-b"></span><span class="push-btn push-btn-c"></span><div class="push-screen">' +
            '<div class="push-status"><b data-clock-small></b><span class="push-island"></span><span class="push-icons"><i class="push-sig"><i></i><i></i><i></i><i></i></i><i class="push-wifi"></i><i class="push-bat"><i></i></i></span></div>' +
            '<div class="push-lock" aria-hidden="true"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div>' +
            '<div class="push-clock"><span data-day></span><b data-clock></b></div>' +
            '<div class="push-notif"><span class="push-app">' + esc(initials(shop)) + '</span><div><div class="push-notif-top"><b>' + esc(shop) + '</b><small>maintenant</small></div><strong data-prev-title>Votre titre</strong><p data-prev-body>Votre message apparaîtra ici.</p></div></div>' +
            '<div class="push-dock" aria-hidden="true"><span><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9 2h6l-1 6h3l-7 14 1-9H8z"/></svg></span><span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span></div>' +
            '<i class="push-home"></i></div></div>' +
          '<section class="panel push-summary"><h2>Résumé</h2>' +
            '<div class="health-row"><span>Public</span><b data-sum-aud>—</b></div>' +
            '<div class="health-row"><span>Envoi</span><b data-sum-when>Maintenant</b></div>' +
            '<div class="health-row"><span>Commerce</span><b>' + esc(shop) + '</b></div>' +
            '<div class="health-row"><span>Aujourd’hui</span><b data-sum-limit>—</b></div></section>' +
        '</aside>' +
      '</div>' +
      '<section class="panel push-optin"><div class="push-optin-head"><div><h2>Clients joignables sur leur téléphone</h2><p>Votre carte leur propose d’activer les notifications au bon moment : juste après un tampon, puis au maximum une fois par semaine. Sur iPhone, un guide les aide à ajouter votre carte à l’écran d’accueil, avec <b>votre logo</b> comme icône.</p></div><strong data-optin-pct>—</strong></div>' +
        '<div class="push-optin-bar"><i data-optin-bar style="width:0"></i></div><p class="push-optin-count" data-optin-count></p>' +
        '<label class="cx-switch push-optin-bonus"><input type="checkbox" data-push-bonus' + (state.program && state.program.push_bonus ? ' checked' : '') + (active ? '' : ' disabled') + '><span aria-hidden="true"></span><b>Offrir 1 tampon aux clients qui activent les notifications</b></label>' +
        '<p class="push-hint">Une seule fois par client. C’est la meilleure façon d’augmenter le nombre de clients joignables.</p></section>' +
      '<section class="panel push-how"><div class="panel-head"><div><h2>Comment vos clients activent les notifications</h2><p>Expliquez-le en caisse : c’est gratuit et se désactive à tout moment.</p></div></div>' +
        '<ol class="push-how-steps"><li><i>1</i><div><strong>Ils ouvrent leur carte</strong><small>En scannant votre QR code, comme d’habitude.</small></div></li>' +
        '<li><i>2</i><div><strong>Ils touchent « Activer les notifications »</strong><small>Sur Android et ordinateur, c’est immédiat.</small></div></li>' +
        '<li><i>3</i><div><strong>Sur iPhone</strong><small>Partager → « Sur l’écran d’accueil », puis ouvrir la carte depuis l’icône et activer.</small></div></li></ol></section>' +
      '</div>' +
      '<div data-tab-panel="winback"' + (tab === 'winback' ? '' : ' hidden') + '><section class="panel push-winback" data-winback><div class="empty-state"><p>Chargement de la relance automatique…</p></div></section></div>' +
      '<div data-tab-panel="track"' + (tab === 'track' ? '' : ' hidden') + '><div class="trk" data-track><div class="empty-state"><p>Chargement du suivi…</p></div></div></div>' +
      '<div data-tab-panel="history"' + (tab === 'history' ? '' : ' hidden') + '><section class="panel" style="padding:0;overflow:hidden"><div class="panel-head" style="padding:16px 16px 0"><div><h2>Historique</h2><p>Vos 30 derniers messages, avec le nombre de clients touchés.</p></div><button class="small-btn" type="button" data-tab-go="send">+ Nouveau message</button></div><div data-history><div class="empty-state"><p>Chargement…</p></div></div></section></div>';
    box.querySelectorAll('[data-push-tab],[data-tab-go]').forEach(function (b) {
      b.onclick = function () {
        tab = b.dataset.pushTab || b.dataset.tabGo;
        box.querySelectorAll('[data-push-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x.dataset.pushTab === tab)); });
        box.querySelectorAll('[data-tab-panel]').forEach(function (x) { x.hidden = x.dataset.tabPanel !== tab; });
        if (tab === 'track') tracking();
      };
    });

    var f = box.querySelector('[data-push-form]');
    var bonusBox = box.querySelector('[data-push-bonus]');
    bonusBox.onchange = async function () {
      bonusBox.disabled = true; var on = bonusBox.checked, r = await db.rpc('merchant_set_push_bonus', { p_enabled: on });
      bonusBox.disabled = false;
      if (r.error || (r.data && r.data.error)) { bonusBox.checked = !on; ctx.toast('Enregistrement impossible. Réessayez.'); return; }
      if (state.program) state.program.push_bonus = on;
      ctx.toast(on ? '1 tampon offert à l’activation des notifications' : 'Tampon d’activation désactivé');
    };
    function $(s) { return box.querySelector(s); }
    // Automatic win-back: inactive customers of the bottom 30 % get a push and double stamps.
    async function winback() {
      var slot = $('[data-winback]'), r = await db.rpc('merchant_winback_overview');
      if (!slot || !box.contains(slot)) return;
      if (r.error || !r.data || r.data.error) { slot.innerHTML = '<div class="notice error">La relance automatique n’a pas pu être chargée.' + (r.error ? ' (' + esc(r.error.message) + ')' : '') + '</div>'; return; }
      var w = r.data, pct = w.sent_90d ? Math.round(100 * w.returned_90d / w.sent_90d) : 0;
      function opts(list, cur, unit) { return list.map(function (x) { return '<option value="' + x + '"' + (Number(cur) === x ? ' selected' : '') + '>' + x + ' ' + unit + '</option>'; }).join(''); }
      slot.innerHTML = '<div class="panel-head"><div class="wb-title"><span class="wb-icon">' + svg('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>') + '</span><div><h2>Relance automatique <span class="badge ' + (w.enabled ? 'active' : 'redeemed') + '">' + (w.enabled ? 'Active' : 'Désactivée') + '</span></h2><p>Chaque jour à 10 h, vos clients du <b>bas 30 %</b> absents depuis un moment reçoivent une notification et un <b>double tampon</b> pendant quelques jours.</p></div></div></div>' +
        '<div class="wb-stats"><div><strong>' + Number(w.eligible) + '</strong><small>à relancer aujourd’hui</small></div><div><strong>' + Number(w.sent_90d) + '</strong><small>relancés (90 jours)</small></div><div><strong>' + Number(w.returned_90d) + (w.sent_90d ? ' <em>' + pct + ' %</em>' : '') + '</strong><small>revenus après la relance</small></div><div><strong>' + Number(w.active_offers) + '</strong><small>doubles tampons en cours</small></div></div>' +
        '<form class="wb-form" data-wb-form novalidate>' +
          '<label class="cx-switch"><input type="checkbox" name="enabled"' + (w.enabled ? ' checked' : '') + '><span aria-hidden="true"></span><b>Relancer automatiquement</b></label>' +
          '<div class="wb-grid"><label class="lp-field"><span>Absents depuis</span><select name="days">' + opts([21, 30, 45, 60, 90], w.days, 'jours') + '</select></label>' +
          '<label class="lp-field"><span>Double tampon pendant</span><select name="offer_days">' + opts([3, 7, 14], w.offer_days, 'jours') + '</select></label>' +
          '<label class="lp-field wide"><span>Titre de la notification</span><input name="title" maxlength="60" required value="' + esc(w.title) + '"></label>' +
          '<label class="lp-field wide"><span>Message</span><textarea name="body" rows="2" maxlength="200" required>' + esc(w.body) + '</textarea></label></div>' +
          '<p class="wb-note">Un client n’est relancé qu’une fois tous les ' + (w.days * 2) + ' jours. Ces relances ne comptent pas dans vos 3 envois par jour.' + (w.last_sent ? ' Dernière relance : ' + when(w.last_sent) + '.' : '') + '</p>' +
          '<div class="wb-actions"><button class="lp-secondary" type="submit">Enregistrer</button>' + (active ? '<button class="lp-primary" type="button" data-wb-now' + (w.eligible ? '' : ' disabled title="Aucun client à relancer aujourd’hui"') + '>Enregistrer et relancer maintenant' + (w.eligible ? ' (' + w.eligible + ')' : '') + '</button>' : '') + '</div>' +
          '<p class="lp-message" role="alert" data-wb-msg></p></form>';
      var wf = slot.querySelector('[data-wb-form]'), msg = slot.querySelector('[data-wb-msg]');
      async function save(now) {
        var o = { enabled: wf.enabled.checked, days: Number(wf.days.value), offer_days: Number(wf.offer_days.value), title: wf.title.value.trim(), body: wf.body.value.trim() };
        msg.textContent = '';
        if (o.title.length < 2 || o.body.length < 2) { msg.textContent = 'Écrivez un titre et un message.'; return; }
        if (now) { wf.enabled.checked = o.enabled = true; }
        slot.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        var x = await db.rpc('merchant_winback_save', { p_enabled: o.enabled, p_days: o.days, p_offer_days: o.offer_days, p_title: o.title, p_body: o.body, p_run_now: !!now });
        if (x.error || (x.data && x.data.error)) { msg.textContent = 'Enregistrement impossible. Réessayez.'; slot.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); return; }
        var sent = (x.data && x.data.sent_now) || 0;
        if (sent) { try { await db.functions.invoke('loyalty-push', { body: { action: 'process' } }); } catch (e) { /* the cron sends it within a minute */ } }
        ctx.setDirty(false);
        ctx.toast(sent ? sent + ' client' + (sent > 1 ? 's' : '') + ' relancé' + (sent > 1 ? 's' : '') + ' avec un double tampon' : o.enabled ? 'Relance automatique activée' : 'Relance automatique désactivée');
        await winback(); load();
      }
      wf.onsubmit = function (ev) { ev.preventDefault(); save(false); };
      var nowBtn = slot.querySelector('[data-wb-now]'); if (nowBtn) nowBtn.onclick = function () { save(true); };
      wf.addEventListener('input', function () { ctx.setDirty(true); });
    }
    winback();
    function sendAt() {
      if (f.when.value !== 'later') return null;
      var v = f.send_at.value; return v ? new Date(v) : undefined;
    }
    function preview() {
      var t = f.title.value.trim(), b = f.body.value.trim();
      $('[data-count="title"]').textContent = f.title.value.length;
      $('[data-count="body"]').textContent = f.body.value.length;
      $('[data-prev-title]').textContent = t || 'Votre titre';
      $('[data-prev-body]').textContent = b || 'Votre message apparaîtra ici.';
      var a = aud(f.audience.value), k = f.audience.value;
      $('[data-aud-hint]').textContent = (AUDIENCES.find(function (x) { return x[0] === k; }) || [])[2] || '';
      $('[data-estimate]').classList.toggle('is-empty', data && !a.recipients);
      $('[data-estimate] p').innerHTML = data ? (a.recipients ? '<b>' + a.recipients + ' client' + (a.recipients > 1 ? 's' : '') + '</b> recevr' + (a.recipients > 1 ? 'ont' : 'a') + ' ce message sur leur carte, dont <b>' + a.push + '</b> en notification sur leur téléphone.' : 'Aucun client dans ce groupe pour le moment.') : 'Chargement…';
      $('[data-sum-aud]').textContent = label(k) + (data ? ' (' + a.recipients + ')' : '');
      var later = f.when.value === 'later', d = sendAt();
      $('[data-date]').hidden = !later;
      $('[data-sum-when]').textContent = later ? (d ? when(d) : 'À choisir') : 'Maintenant';
      $('[data-send-label]').textContent = later ? 'Programmer l’envoi' : 'Envoyer maintenant';
      var now = new Date();
      var hm = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); $('[data-clock]').textContent = hm; $('[data-clock-small]').textContent = hm;
      var day = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); $('[data-day]').textContent = day.charAt(0).toUpperCase() + day.slice(1);
    }
    function stats() {
      var all = aud('all'), sent = (data.campaigns || []).filter(function (c) { return c.status === 'sent'; });
      var reached = sent.reduce(function (s, c) { return s + (c.recipients || 0); }, 0);
      $('[data-push-stats]').innerHTML =
        '<div class="stat-card"><small>Clients avec la carte</small><strong>' + all.recipients + '</strong><span>Peuvent lire vos messages</span></div>' +
        '<div class="stat-card"><small>Notifications activées</small><strong>' + data.subscribers + '</strong><span>' + (all.recipients ? Math.round(data.subscribers / all.recipients * 100) : 0) + ' % de vos clients</span></div>' +
        '<div class="stat-card"><small>Messages envoyés</small><strong>' + sent.length + '</strong><span>' + reached + ' client' + (reached > 1 ? 's' : '') + ' touché' + (reached > 1 ? 's' : '') + '</span></div>' +
        '<div class="stat-card"><small>Aujourd’hui</small><strong>' + data.sent_today + ' / 3</strong><span>Messages sur 24 h</span></div>';
      $('[data-sum-limit]').textContent = data.sent_today + ' / 3 messages';
      var pct = all.recipients ? Math.round(data.subscribers / all.recipients * 100) : 0;
      $('[data-optin-pct]').textContent = pct + ' %'; $('[data-optin-bar]').style.width = Math.min(100, pct) + '%';
      $('[data-optin-count]').textContent = data.subscribers + ' client' + (data.subscribers > 1 ? 's' : '') + ' sur ' + all.recipients + ' reçoi' + (data.subscribers > 1 ? 'vent' : 't') + ' vos messages en notification.' + (pct < 30 && all.recipients ? ' Objectif : 30 % et plus.' : '');
      AUDIENCES.forEach(function (a) { var o = f.audience.querySelector('option[value="' + a[0] + '"]'); if (o) o.textContent = a[1] + ' — ' + aud(a[0]).recipients; });
    }
    // ---- Suivi: who received, saw, opened or read each message, channel by channel. ----
    var trk = { list: null, id: null, filter: 'all', rows: null };
    function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
    function tick(v, okLabel) { return v ? '<span class="trk-ok" title="' + esc(when(v)) + '">✓ ' + okLabel + '<small>' + when(v) + '</small></span>' : ''; }
    async function tracking(id) {
      var slot = $('[data-track]'); if (!slot) return;
      if (!trk.list || !id) {
        var r = await db.rpc('merchant_push_tracking', { p_campaign: null });
        if (r.error) { slot.innerHTML = '<div class="notice error">Le suivi n’a pas pu être chargé. (' + esc(r.error.message) + ')</div>'; return; }
        trk.list = r.data || [];
      }
      if (!trk.list.length) { slot.innerHTML = '<div class="empty-state"><span class="empty-icon">' + I.bell + '</span><strong>Aucun message envoyé</strong><p>Envoyez un message : vous verrez ici qui l’a reçu, vu et ouvert.</p></div>'; return; }
      trk.id = id || trk.id || trk.list[0].id;
      var c = trk.list.find(function (x) { return x.id === trk.id; }) || trk.list[0]; trk.id = c.id;
      var opened = function (x) { return x.opened + 0; };
      slot.innerHTML = '<div class="trk-layout"><aside class="trk-list" aria-label="Messages envoyés">' + trk.list.map(function (x) {
          var seen = Math.max(x.opened, x.read);
          return '<button type="button" class="trk-item' + (x.id === c.id ? ' is-on' : '') + '" data-trk="' + esc(x.id) + '"><b>' + esc(x.title) + '</b><small>' + when(x.sent_at) + ' · ' + esc(label(x.audience)) + '</small>' +
            '<span class="trk-mini"><i style="width:' + pct(seen, x.recipients) + '%"></i></span><em>' + seen + ' / ' + x.recipients + ' ont lu ou ouvert</em></button>';
        }).join('') + '</aside>' +
        '<section class="panel trk-detail"><div class="trk-head"><div><h2>' + esc(c.title) + '</h2><p>' + esc(c.body) + '</p><small>Envoyé ' + when(c.sent_at) + ' · ' + esc(label(c.audience)) + '</small></div></div>' +
        '<div class="trk-funnel">' +
          [['Destinataires', c.recipients, 'reçoivent le message sur leur carte', 100],
           ['Notification envoyée', c.push_sent, 'clients avec les notifications activées', pct(c.push_sent, c.recipients)],
           ['Affichée sur le téléphone', c.shown, 'confirmé par le téléphone', pct(c.shown, c.recipients)],
           ['Ouverte', c.opened, 'ont touché la notification', pct(c.opened, c.recipients)],
           ['Lue sur la carte', c.read, 'ont ouvert « Messages » ou la notification', pct(c.read, c.recipients)]].map(function (f) {
            return '<div class="trk-step"><span>' + f[0] + '</span><strong>' + f[1] + ' <em>' + f[3] + ' %</em></strong><i><b style="width:' + f[3] + '%"></b></i><small>' + f[2] + '</small></div>';
          }).join('') +
          '<div class="trk-step is-soon"><span>E-mail</span><strong>—</strong><i><b style="width:0"></b></i><small>Bientôt disponible</small></div>' +
        '</div>' +
        '<div class="trk-filters" role="tablist" aria-label="Filtrer les clients">' + [['all', 'Tous'], ['seen', 'Ont lu ou ouvert'], ['unseen', 'Pas encore ouvert'], ['nopush', 'Sans notifications']].map(function (f) { return '<button type="button" role="tab" data-trk-filter="' + f[0] + '" aria-selected="' + (trk.filter === f[0]) + '">' + f[1] + ' <span data-trk-n="' + f[0] + '"></span></button>'; }).join('') + '</div>' +
        '<div data-trk-rows><div class="empty-state"><p>Chargement des clients…</p></div></div></section></div>';
      slot.querySelectorAll('[data-trk]').forEach(function (b) { b.onclick = function () { trk.filter = 'all'; tracking(b.dataset.trk); }; });
      slot.querySelectorAll('[data-trk-filter]').forEach(function (b) { b.onclick = function () { trk.filter = b.dataset.trkFilter; slot.querySelectorAll('[data-trk-filter]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); }); rows(); }; });
      var d = await db.rpc('merchant_push_tracking', { p_campaign: c.id });
      if (trk.id !== c.id || !slot.isConnected) return;
      trk.rows = d.error || !Array.isArray(d.data) ? [] : d.data; rows();
    }
    function rows() {
      var slot = $('[data-trk-rows]'); if (!slot) return;
      var all = trk.rows || [], seen = function (r) { return r.opened_at || r.read_at; };
      var groups = { all: all, seen: all.filter(seen), unseen: all.filter(function (r) { return !seen(r); }), nopush: all.filter(function (r) { return !r.push_sent_at; }) };
      Object.keys(groups).forEach(function (k) { var n = $('[data-trk-n="' + k + '"]'); if (n) n.textContent = groups[k].length; });
      var list = groups[trk.filter] || all;
      if (!list.length) { slot.innerHTML = '<div class="empty-state"><p>Aucun client dans ce filtre.</p></div>'; return; }
      slot.innerHTML = '<div class="table-wrap"><table class="data-table trk-table"><thead><tr><th>Client</th><th>Notification sur le téléphone</th><th>Carte</th><th>E-mail</th><th>Statut</th></tr></thead><tbody>' + list.map(function (r) {
        var phone = r.push_sent_at ? tick(r.push_sent_at, 'Envoyée') + tick(r.shown_at, 'Affichée') + tick(r.opened_at, 'Ouverte') : '<span class="trk-no">Notifications non activées</span>';
        var state = r.opened_at ? ['Ouvert', 'approved'] : r.read_at ? ['Lu', 'approved'] : r.shown_at ? ['Vu, pas ouvert', 'pending'] : ['Pas encore ouvert', ''];
        return '<tr><td><strong>' + esc(r.name || 'Client') + '</strong><small>' + esc(r.email || r.phone || '') + '</small></td><td><div class="trk-ticks">' + phone + '</div></td><td>' + (r.read_at ? tick(r.read_at, 'Lu') : '<span class="trk-no">Pas encore lu</span>') + '</td><td><span class="trk-no">Bientôt</span></td><td><span class="badge ' + state[1] + '">' + state[0] + '</span></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function history() {
      if (tab === 'track') { trk.list = null; tracking(trk.id); }
      var list = data.campaigns || [], h = $('[data-history]'), hc = $('[data-hist-count]'); if (hc) hc.textContent = list.length || '';
      if (!list.length) { h.innerHTML = '<div class="empty-state"><span class="empty-icon">' + I.bell + '</span><strong>Aucun message envoyé</strong><p>Votre premier message apparaîtra ici avec ses statistiques.</p></div>'; return; }
      h.innerHTML = '<div class="table-wrap"><table class="data-table"><thead><tr><th>Message</th><th>Public</th><th>Date</th><th>Statut</th><th class="num">Portée</th><th></th></tr></thead><tbody>' +
        list.map(function (c) {
          var st = STATUS[c.status] || [c.status, ''];
          return '<tr><td style="max-width:360px"><strong>' + esc(c.title) + '</strong><small style="white-space:normal">' + esc(c.body) + '</small></td><td>' + esc(label(c.audience)) + '</td><td>' + when(c.sent_at || c.send_at) + '</td>' +
            '<td><span class="badge ' + st[1] + '">' + st[0] + '</span></td>' +
            '<td class="num">' + (c.status === 'sent' ? c.recipients + ' carte' + (c.recipients > 1 ? 's' : '') + '<small>' + c.delivered + ' notification' + (c.delivered > 1 ? 's' : '') + '</small>' : '—') + '</td>' +
            '<td>' + (c.status === 'scheduled' ? '<button class="small-btn danger" type="button" data-cancel="' + esc(c.id) + '">Annuler</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      h.querySelectorAll('[data-cancel]').forEach(function (b) {
        b.onclick = async function () {
          if (!confirm('Annuler ce message programmé ?')) return;
          b.disabled = true;
          var r = await db.rpc('merchant_push_cancel', { p_id: b.dataset.cancel });
          if (r.error || (r.data && r.data.error)) { b.disabled = false; ctx.toast('Ce message ne peut plus être annulé'); return; }
          ctx.toast('Message annulé'); load();
        };
      });
    }
    async function load() {
      var r = await db.rpc('merchant_push_overview');
      if (!box.contains(f)) return;
      if (r.error) { $('[data-history]').innerHTML = '<div class="notice error" style="margin:16px">Impossible de charger les notifications : ' + esc(r.error.message) + '</div>'; return; }
      data = r.data; stats(); history(); preview();
    }

    box.querySelectorAll('[data-idea]').forEach(function (b) {
      b.onclick = function () { var x = IDEAS[Number(b.dataset.idea)]; f.title.value = x[1]; f.body.value = x[2]; ctx.setDirty(true); preview(); f.title.focus(); };
    });
    f.addEventListener('input', function () { ctx.setDirty(true); preview(); });
    f.addEventListener('change', function () {
      if (f.when.value === 'later' && !f.send_at.value) { var d = new Date(Date.now() + 3600e3); d.setMinutes(0, 0, 0); f.send_at.value = localInput(d); }
      f.send_at.min = localInput(new Date(Date.now() + 5 * 60e3));
      preview();
    });
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      var m = $('[data-msg]'), b = f.querySelector('.push-send'), title = f.title.value.trim(), body = f.body.value.trim(), d = sendAt(), a = aud(f.audience.value);
      m.textContent = '';
      if (title.length < 2) { m.textContent = ERRORS.invalid_title; f.title.focus(); return; }
      if (body.length < 2) { m.textContent = ERRORS.invalid_body; f.body.focus(); return; }
      if (d === undefined || (d && d < new Date(Date.now() + 60e3))) { m.textContent = 'Choisissez une date et une heure à venir.'; f.send_at.focus(); return; }
      if (data && !a.recipients) { m.textContent = ERRORS.empty_audience; return; }
      if (!confirm((d ? 'Programmer ce message pour le ' + when(d) : 'Envoyer ce message maintenant') + ' à ' + a.recipients + ' client' + (a.recipients > 1 ? 's' : '') + ' ?')) return;
      b.disabled = true; b.classList.add('is-loading'); $('[data-send-label]').textContent = d ? 'Programmation…' : 'Envoi…';
      try {
        var r = await db.rpc('merchant_push_create', { p_title: title, p_body: body, p_audience: f.audience.value, p_send_at: d ? d.toISOString() : null });
        if (r.error) throw r.error;
        if (r.data && r.data.error) { m.textContent = ERRORS[r.data.error] || r.data.error; return; }
        if (!d) { try { await db.functions.invoke('loyalty-push', { body: { action: 'process' } }); } catch (x) { /* the cron job sends it within a minute */ } }
        ctx.setDirty(false);
        f.reset(); ctx.toast(d ? 'Message programmé pour le ' + when(d) : 'Message envoyé à ' + a.recipients + ' client' + (a.recipients > 1 ? 's' : ''));
        await load();
      } catch (x) { m.textContent = 'Envoi impossible : ' + esc(x.message || x); }
      finally { b.disabled = !active; b.classList.remove('is-loading'); preview(); }
    };
    preview();
    load();
  }

  window.LoyaltyPush = { render: render };
})();
