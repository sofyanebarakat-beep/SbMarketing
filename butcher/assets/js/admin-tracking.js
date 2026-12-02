/* Super admin — "Suivi e-mails": every marketing e-mail sent, with opens, clicks and accounts created.
   Data: rpc admin_marketing_tracking() (platform admin only). Opens come from a tracking pixel,
   clicks from the butcher-marketing-track redirect, sign-ups from the account e-mail or the ?mk= link. */
(function () {
  'use strict';
  var ctx, rows = [], filter = 'all', search = '';
  function esc(v) { return ctx.esc(v); }
  function when(v) { if (!v) return ''; var d = new Date(v); return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
  function pct(n, d) { return d ? Math.round(n / d * 100) + ' %' : '—'; }
  var FILTERS = [['all', 'Tous'], ['opened', 'Ouverts'], ['clicked', 'Cliqués'], ['signed', 'Comptes créés'], ['unopened', 'Non ouverts'], ['unsub', 'Désinscrits'], ['failed', 'Échecs']];
  function match(r) {
    if (search) { var h = (r.business_name + ' ' + r.recipient + ' ' + (r.subject || '')).toLowerCase(); if (h.indexOf(search) < 0) return false; }
    switch (filter) {
      case 'opened': return !!r.opened_at;
      case 'clicked': return !!r.clicked_at;
      case 'signed': return !!r.signed_up_at;
      case 'unopened': return r.status === 'sent' && !r.opened_at && !r.clicked_at;
      case 'unsub': return !!r.unsubscribed_at;
      case 'failed': return r.status !== 'sent';
      default: return true;
    }
  }
  function badge(ok, label, extra) { return ok ? '<span class="tk-yes">✓ ' + label + (extra ? ' <small>' + extra + '</small>' : '') + '</span>' : '<span class="tk-no">—</span>'; }
  function render() {
    var sent = rows.filter(function (r) { return r.status === 'sent'; }), n = sent.length,
      opened = sent.filter(function (r) { return r.opened_at || r.clicked_at; }).length,
      clicked = sent.filter(function (r) { return r.clicked_at; }).length,
      signed = sent.filter(function (r) { return r.signed_up_at; }).length,
      unsub = sent.filter(function (r) { return r.unsubscribed_at; }).length,
      list = rows.filter(match);
    var kpi = function (label, value, sub) { return '<article><small>' + label + '</small><strong>' + value + '</strong><span>' + sub + '</span></article>'; };
    ctx.body.innerHTML =
      '<div class="tk-head"><div><h2>Suivi des e-mails marketing</h2><p>Qui a ouvert, cliqué ou créé son compte après un envoi depuis l’onglet Marketing.</p></div><div class="tk-actions"><button type="button" class="ad-btn mk-secondary" data-tk-csv>Exporter CSV</button><button type="button" class="ad-btn" data-tk-refresh>↻ Actualiser</button></div></div>' +
      '<div class="tk-kpis">' + kpi('Envoyés', n, rows.length - n ? (rows.length - n) + ' échec(s)' : 'tous délivrés au serveur') + kpi('Ouverts', opened, pct(opened, n) + ' des envois') + kpi('Cliqués', clicked, pct(clicked, n) + ' des envois') + kpi('Comptes créés', signed, pct(signed, n) + ' des envois') + kpi('Désinscrits', unsub, pct(unsub, n)) + '</div>' +
      '<div class="tk-bar"><div class="tk-filters">' + FILTERS.map(function (f) { return '<button type="button" data-tk-filter="' + f[0] + '"' + (f[0] === filter ? ' class="is-active"' : '') + '>' + f[1] + '</button>'; }).join('') + '</div><input type="search" placeholder="Rechercher une boucherie, un e-mail…" value="' + esc(search) + '" data-tk-search></div>' +
      (list.length ? '<div class="ad-table-wrap"><table class="tk-table"><thead><tr><th>Boucherie</th><th>Envoyé le</th><th>Ouvert</th><th>Cliqué</th><th>Compte créé</th><th>Statut</th></tr></thead><tbody>' + list.map(function (r) {
        var status = r.status !== 'sent' ? '<span class="tk-fail" title="' + esc(r.error_message || '') + '">Échec</span>' : r.unsubscribed_at ? '<span class="tk-unsub">Désinscrit</span>' : '<span class="tk-ok">Envoyé</span>';
        return '<tr><td><b>' + esc(r.business_name || '—') + '</b><small>' + esc(r.recipient) + '</small></td><td>' + when(r.created_at) + '<small>' + esc(r.subject || '') + '</small></td>' +
          '<td>' + badge(r.opened_at || r.clicked_at, when(r.opened_at || r.clicked_at), r.open_count > 1 ? '×' + r.open_count : '') + '</td>' +
          '<td>' + badge(r.clicked_at, when(r.clicked_at), r.click_count > 1 ? '×' + r.click_count : '') + (r.last_clicked_url ? '<small class="tk-url">' + esc(String(r.last_clicked_url).replace(/^https:\/\//, '').replace(/[?&]mk=[^&]+/, '')) + '</small>' : '') + '</td>' +
          '<td>' + badge(r.signed_up_at, when(r.signed_up_at)) + (r.signup_business ? '<small>' + esc(r.signup_business) + '</small>' : '') + '</td><td>' + status + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="ad-empty">Aucun envoi ne correspond à ce filtre.</p>') +
      '<p class="tk-note">Les ouvertures sont mesurées par une image invisible : certaines messageries (Apple Mail, Gmail) les bloquent ou les déclenchent automatiquement, le chiffre est donc indicatif. Les clics et les comptes créés sont fiables. Le suivi s’applique aux envois faits depuis le ' + '2 décembre 2026 ; les comptes créés sont aussi détectés pour les envois plus anciens.</p>';
  }
  function csv() {
    var head = ['Boucherie', 'E-mail', 'Objet', 'Envoyé le', 'Statut', 'Ouvert le', 'Ouvertures', 'Cliqué le', 'Clics', 'Compte créé le', 'Désinscrit le'];
    var lines = [head].concat(rows.filter(match).map(function (r) { return [r.business_name, r.recipient, r.subject, r.created_at, r.status, r.opened_at, r.open_count, r.clicked_at, r.click_count, r.signed_up_at, r.unsubscribed_at]; }));
    var text = '﻿' + lines.map(function (l) { return l.map(function (c) { c = c == null ? '' : String(c); if (/^[=+\-@]/.test(c)) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = 'suivi-emails-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  async function load() { rows = (await ctx.q(ctx.db.rpc('admin_marketing_tracking'))) || []; }
  async function show() {
    ctx = window.ButcherAdminContext;
    ctx.body.innerHTML = '<p class="ad-empty">Chargement du suivi…</p>';
    try { await load(); render(); } catch (x) { ctx.body.innerHTML = '<p class="ad-empty">Impossible de charger le suivi : ' + esc(x.message) + '</p>'; return; }
    ctx.body.onclick = async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tkFilter) { filter = b.dataset.tkFilter; render(); }
      else if ('tkRefresh' in b.dataset) { b.disabled = true; try { await load(); render(); ctx.note('Suivi actualisé.'); } catch (x) { ctx.note(x.message, true); b.disabled = false; } }
      else if ('tkCsv' in b.dataset) csv();
    };
    ctx.body.oninput = function (e) { if ('tkSearch' in e.target.dataset) { search = e.target.value.trim().toLowerCase(); var pos = e.target.selectionStart; render(); var i = ctx.body.querySelector('[data-tk-search]'); i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} } };
  }
  window.ButcherAdminTracking = { show: show };
})();
