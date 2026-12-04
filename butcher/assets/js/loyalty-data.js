/* Carte de fidélité — merchant views: Clients inscrits, Passages, Récompenses */
(function(){
  'use strict';
  var view=document.querySelector('[data-loyalty-data]');if(!view)return;
  var $=function(s,r){return(r||document).querySelector(s)},
      titleEl=$('[data-ld-title]',view),subEl=$('[data-ld-sub]',view),notice=$('[data-ld-notice]',view),
      statsEl=$('[data-ld-stats]',view),toolbar=$('[data-ld-toolbar]',view),body=$('[data-ld-body]',view),
      drawer=$('[data-ld-drawer]'),drawerBody=$('[data-ld-drawer-body]'),
      client=null,session=null,data=null,loadedAt=0,demo=false,current=null,
      state={q:'',sort:'recent',tab:'all',rtab:'available'};
  if(window.supabase&&window.BUTCHER_SUPABASE)client=window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:true}});

  /* ---------- helpers ---------- */
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  var fmtDate=new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short',year:'numeric'}),
      fmtDT=new Intl.DateTimeFormat('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
  function d(v){return v?fmtDate.format(new Date(v)):'—'}
  function dt(v){return v?fmtDT.format(new Date(v)):'—'}
  function ago(v){if(!v)return'Jamais';var s=(Date.now()-new Date(v))/1000;if(s<3600)return'Il y a '+Math.max(1,Math.round(s/60))+' min';if(s<86400)return'Il y a '+Math.round(s/3600)+' h';var j=Math.round(s/86400);return j===1?'Hier':'Il y a '+j+' j'}
  function name(r){return((r.first_name||'')+' '+(r.last_name||'')).trim()||'Client'}
  function initials(r){return((r.first_name||'?')[0]+((r.last_name||'')[0]||'')).toUpperCase()}
  function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
  function matches(r){if(!state.q)return true;var q=norm(state.q);return norm(name(r)+' '+(r.email||'')+' '+(r.phone||'')).indexOf(q)>-1}
  function plural(n,w){return n+' '+w+(Number(n)>1?'s':'')}
  function stat(label,value,hint,tone){return'<article class="ld-stat'+(tone?' ld-stat--'+tone:'')+'"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong>'+(hint?'<span>'+esc(hint)+'</span>':'')+'</article>'}
  function badge(status){var map={approved:['Validé','ok'],pending:['En attente','wait'],rejected:['Refusé','ko'],available:['À utiliser','wait'],redeemed:['Utilisée','ok'],expired:['Expirée','ko'],cancelled:['Annulée','ko']},b=map[status]||[status,''];return'<span class="ld-badge ld-badge--'+b[1]+'">'+esc(b[0])+'</span>'}
  function empty(icon,title,text){return'<div class="ld-empty"><span>'+icon+'</span><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p></div>'}
  function route(){var m=location.pathname.match(/\/dashboard\/carte-fidelite\/(clients|actions|passages|recompenses)\/?$/);return m?m[1]:null}

  /* ---------- data ---------- */
  function demoData(){
    var now=Date.now(),H=3600e3,D=86400e3,people=[['Camille','Durand','camille.durand@exemple.fr','06 12 34 56 78',7,true,false],['Karim','Benali','karim.b@exemple.fr','06 98 76 54 32',3,true,true],['Sophie','Martin','sophie.martin@exemple.fr','',9,false,false],['Lucas','Petit','lucas.petit@exemple.fr','07 11 22 33 44',1,true,false],['Inès','Moreau','ines.moreau@exemple.fr','',5,false,false],['Thomas','Garcia','t.garcia@exemple.fr','06 55 44 33 22',2,true,true]];
    var members=people.map(function(p,i){return{id:'demo-'+i,first_name:p[0],last_name:p[1],email:p[2],phone:p[3],points_balance:p[4],enrolled_at:new Date(now-(i*6+2)*D).toISOString(),last_visit_at:new Date(now-(i*9+1)*H).toISOString(),visits_count:p[4]+(i===2?10:0),rewards_available:i===2?1:0,rewards_redeemed:i===0?1:0,email_marketing:p[5],sms_marketing:p[6],welcome_email_sent_at:new Date(now-(i*6+2)*D).toISOString(),status:'active'}});
    var visits=[];members.forEach(function(m,i){for(var k=0;k<Math.min(m.visits_count,4);k++)visits.push({id:'v'+i+k,membership_id:m.id,first_name:m.first_name,last_name:m.last_name,email:m.email,requested_at:new Date(now-(i*9+1)*H-k*3*D).toISOString(),status:(i===3&&k===0)?'pending':'approved',validation_method:(i===3&&k===0)?'merchant_approval':'automatic'})});
    visits.sort(function(a,b){return new Date(b.requested_at)-new Date(a.requested_at)});
    var rewards=[{id:'r1',membership_id:'demo-2',first_name:'Sophie',last_name:'Martin',email:'sophie.martin@exemple.fr',status:'available',unlocked_at:new Date(now-2*D).toISOString(),description:'10 visites = 5 € offerts'},{id:'r2',membership_id:'demo-0',first_name:'Camille',last_name:'Durand',email:'camille.durand@exemple.fr',status:'redeemed',unlocked_at:new Date(now-20*D).toISOString(),redeemed_at:new Date(now-18*D).toISOString(),description:'10 visites = 5 € offerts'}];
    return{programme:{status:'active',points_required:10,reward_description:'10 visites = 5 € offerts',validation_mode:'automatic'},
      stats:{members:members.length,new_members_7d:2,visits_today:2,visits_7d:9,visits_30d:31,pending_visits:1,points_total:37,rewards_available:1,rewards_redeemed:1},members:members,visits:visits,rewards:rewards}}

  async function load(force){
    if(data&&!force&&Date.now()-loadedAt<30000)return data;
    if(!session){demo=true;data=demoData();loadedAt=Date.now();return data}
    var r=await client.rpc('get_my_loyalty_overview');if(r.error)throw r.error;
    demo=false;data=r.data||{programme:null};data.members=data.members||[];data.visits=data.visits||[];data.rewards=data.rewards||[];data.stats=data.stats||{};loadedAt=Date.now();return data}

  function updateNavCounts(){if(!data||!data.stats)return;var req=(data.programme&&data.programme.points_required)||10,near=(data.members||[]).filter(function(m){return m.points_balance===req-1&&!m.rewards_available}).length,rejected=(data.visits||[]).filter(function(v){return v.status==='rejected'}).length;data.stats.actions=Number(data.stats.pending_visits||0)+Number(data.stats.rewards_available||0)+near+rejected;[].forEach.call(document.querySelectorAll('[data-nav-count]'),function(b){var n=Number(data.stats[b.dataset.navCount]||0);b.textContent=n;b.hidden=!n})}

  /* ---------- views ---------- */
  var titles={clients:['Clients inscrits','Toutes les personnes qui ont créé leur carte en scannant votre QR code.'],actions:['Actions','Tout ce qui demande votre attention, réuni au même endroit.'],passages:['Actions','Tout ce qui demande votre attention, réuni au même endroit.'],recompenses:['Actions','Tout ce qui demande votre attention, réuni au même endroit.']};

  function renderActions(){
    var s=data.stats,req=(data.programme&&data.programme.points_required)||10,pending=data.visits.filter(function(v){return v.status==='pending'}),available=data.rewards.filter(function(r){return r.status==='available'}),suspicious=data.visits.filter(function(v){return v.status==='rejected'}),near=data.members.filter(function(m){return m.points_balance===req-1&&!m.rewards_available}),items=[];
    statsEl.innerHTML=stat('À traiter',pending.length+available.length,'actions en caisse','red')+stat('Passages en attente',pending.length,'à valider')+stat('Récompenses',available.length,'à utiliser')+stat('Presque récompensés',near.length,'à 1 visite du cadeau');toolbar.innerHTML='';current=[];
    pending.forEach(function(v){items.push('<article class="ld-action-item"><span class="ld-action-icon">✓</span><div class="ld-action-copy"><b>Passage à valider · '+esc(name(v))+'</b><small>'+dt(v.requested_at)+' · Validation en caisse</small></div><button type="button" class="ld-btn ld-btn--ok" data-approve="'+esc(v.id)+'">Valider</button></article>')});
    available.forEach(function(r){items.push('<article class="ld-action-item"><span class="ld-action-icon">🎁</span><div class="ld-action-copy"><b>Récompense à utiliser · '+esc(name(r))+'</b><small>'+esc(r.description||'Récompense débloquée')+'</small></div><button type="button" class="ld-btn ld-btn--ok" data-redeem="'+esc(r.id)+'">Utiliser</button></article>')});
    suspicious.forEach(function(v){items.push('<article class="ld-action-item"><span class="ld-action-icon">!</span><div class="ld-action-copy"><b>Scan bloqué · '+esc(name(v))+'</b><small>'+(v.rejection_reason?esc(v.rejection_reason):'Scan refusé par la protection anti-fraude')+' · '+dt(v.requested_at)+'</small></div><button type="button" class="ld-btn" data-member="'+esc(v.membership_id)+'">Examiner</button></article>')});
    near.forEach(function(m){items.push('<article class="ld-action-item"><span class="ld-action-icon">★</span><div class="ld-action-copy"><b>'+esc(name(m))+' est proche de sa récompense</b><small>'+m.points_balance+' / '+req+' visites · encore 1 visite</small></div><button type="button" class="ld-btn" data-member="'+esc(m.id)+'">Voir le client</button></article>')});
    body.innerHTML=items.length?'<div class="ld-action-list">'+items.join('')+'</div>':empty('✓','Tout est à jour','Aucun passage, récompense ou scan ne demande votre attention.');
  }

  function renderNotice(){
    var p=data&&data.programme;
    if(demo){notice.innerHTML='<b>Données de démonstration.</b> Connectez-vous à votre compte boucherie pour voir vos vrais clients. <a href="/auth/">Se connecter</a>';notice.hidden=false;return}
    if(!p){notice.innerHTML='<b>Votre carte de fidélité n’est pas encore créée.</b> <a href="/dashboard/carte-fidelite" data-nav="carte-fidelite">Activer ma carte</a>';notice.hidden=false;return}
    if(p.status!=='active'){notice.innerHTML='<b>Votre carte n’est pas encore publiée.</b> Terminez la configuration pour que vos clients puissent s’inscrire. <a href="/dashboard/carte-fidelite/setup" data-nav="carte-fidelite/setup">Terminer la configuration</a>';notice.hidden=false;return}
    notice.hidden=true}

  function renderClients(){
    var s=data.stats,req=(data.programme&&data.programme.points_required)||10;
    statsEl.innerHTML=stat('Clients inscrits',s.members||0,'+'+(s.new_members_7d||0)+' ces 7 derniers jours')+stat('Points distribués',s.points_total||0,'depuis le lancement')+stat('Passages (30 j)',s.visits_30d||0,(s.visits_today||0)+' aujourd’hui')+stat('Récompenses à utiliser',s.rewards_available||0,(s.rewards_redeemed||0)+' déjà utilisées','red');
    toolbar.innerHTML='<label class="ld-search"><span aria-hidden="true">⌕</span><input type="search" data-ld-q placeholder="Rechercher un nom, un e-mail, un téléphone…" value="'+esc(state.q)+'"></label><label class="ld-select">Trier<select data-ld-sort><option value="recent">Inscription récente</option><option value="points">Plus de points</option><option value="visit">Dernier passage</option><option value="name">Nom (A→Z)</option></select></label>';
    $('[data-ld-sort]',toolbar).value=state.sort;
    var rows=data.members.filter(matches).slice();
    rows.sort(state.sort==='points'?function(a,b){return b.points_balance-a.points_balance}:state.sort==='visit'?function(a,b){return new Date(b.last_visit_at||0)-new Date(a.last_visit_at||0)}:state.sort==='name'?function(a,b){return name(a).localeCompare(name(b),'fr')}:function(a,b){return new Date(b.enrolled_at)-new Date(a.enrolled_at)});
    current=rows;
    if(!data.members.length){body.innerHTML=empty('◎','Aucun client pour le moment','Dès qu’un client scanne votre QR code et remplit le formulaire, il apparaît ici avec toutes ses informations.');return}
    if(!rows.length){body.innerHTML=empty('⌕','Aucun résultat','Aucun client ne correspond à « '+state.q+' ».');return}
    body.innerHTML='<table class="ld-table"><thead><tr><th>Client</th><th>Téléphone</th><th>Points</th><th>Passages</th><th>Inscrit le</th><th>Dernier passage</th><th>Marketing</th></tr></thead><tbody>'+rows.map(function(m){
      var pct=Math.min(100,Math.round(m.points_balance/req*100));
      return'<tr tabindex="0" data-member="'+esc(m.id)+'"><td data-label="Client"><div class="ld-person"><span class="ld-avatar">'+esc(initials(m))+'</span><div><b>'+esc(name(m))+'</b><small>'+esc(m.email||'')+'</small></div></div></td>'
        +'<td data-label="Téléphone">'+(m.phone?esc(m.phone):'<span class="ld-muted">—</span>')+'</td>'
        +'<td data-label="Points"><div class="ld-points"><b>'+m.points_balance+' / '+req+'</b><i><span style="width:'+pct+'%"></span></i></div>'+(m.rewards_available>0?'<span class="ld-badge ld-badge--wait">🎁 '+m.rewards_available+' à utiliser</span>':'')+'</td>'
        +'<td data-label="Passages">'+m.visits_count+'</td><td data-label="Inscrit le">'+d(m.enrolled_at)+'</td><td data-label="Dernier passage">'+ago(m.last_visit_at)+'</td>'
        +'<td data-label="Marketing"><span class="ld-tag'+(m.email_marketing?' on':'')+'">E-mail</span><span class="ld-tag'+(m.sms_marketing?' on':'')+'">SMS</span></td></tr>'}).join('')+'</tbody></table>';
  }

  function renderPassages(){
    var s=data.stats,tabs=[['all','Tous'],['pending','En attente'],['approved','Validés'],['rejected','Refusés']];
    statsEl.innerHTML=stat('Aujourd’hui',s.visits_today||0,'points ajoutés')+stat('7 derniers jours',s.visits_7d||0,'passages validés')+stat('30 derniers jours',s.visits_30d||0,'passages validés')+stat('En attente',s.pending_visits||0,s.pending_visits?'à valider en caisse':'rien à valider',s.pending_visits?'red':'');
    toolbar.innerHTML='<div class="ld-tabs" role="tablist">'+tabs.map(function(t){var n=t[0]==='all'?data.visits.length:data.visits.filter(function(v){return v.status===t[0]}).length;return'<button type="button" role="tab" data-ld-tab="'+t[0]+'" aria-selected="'+(state.tab===t[0])+'">'+t[1]+' <b>'+n+'</b></button>'}).join('')+'</div><label class="ld-search"><span aria-hidden="true">⌕</span><input type="search" data-ld-q placeholder="Rechercher un client…" value="'+esc(state.q)+'"></label>';
    var rows=data.visits.filter(function(v){return(state.tab==='all'||v.status===state.tab)&&matches(v)});current=rows;
    if(!data.visits.length){body.innerHTML=empty('⌁','Aucun passage pour le moment','Chaque fois qu’un client scanne votre QR code en caisse, son passage s’affiche ici.');return}
    if(!rows.length){body.innerHTML=empty('⌕','Aucun passage','Aucun passage ne correspond à ce filtre.');return}
    body.innerHTML='<table class="ld-table"><thead><tr><th>Date et heure</th><th>Client</th><th>Validation</th><th>Statut</th><th></th></tr></thead><tbody>'+rows.map(function(v){
      return'<tr><td data-label="Date">'+dt(v.requested_at)+'</td><td data-label="Client"><button type="button" class="ld-link" data-member="'+esc(v.membership_id)+'">'+esc(name(v))+'</button><small class="ld-sub">'+esc(v.email||'')+'</small></td>'
        +'<td data-label="Validation">'+(v.validation_method==='automatic'?'Automatique (scan)':'En caisse')+'</td><td data-label="Statut">'+badge(v.status)+(v.rejection_reason?'<small class="ld-sub">'+esc(v.rejection_reason)+'</small>':'')+'</td>'
        +'<td class="ld-actions-cell">'+(v.status==='pending'?'<button type="button" class="ld-btn ld-btn--ok" data-approve="'+esc(v.id)+'">✓ Valider</button><button type="button" class="ld-btn" data-reject="'+esc(v.id)+'">Refuser</button>':'')+'</td></tr>'}).join('')+'</tbody></table>';
  }

  function renderRewards(){
    var s=data.stats,p=data.programme||{},tabs=[['available','À utiliser'],['redeemed','Utilisées'],['all','Toutes']];
    statsEl.innerHTML=stat('À utiliser',s.rewards_available||0,'présentées en caisse','red')+stat('Utilisées',s.rewards_redeemed||0,'depuis le lancement')+stat('Récompense actuelle',p.points_required?p.points_required+' points':'—',p.reward_description||'');
    toolbar.innerHTML='<div class="ld-tabs" role="tablist">'+tabs.map(function(t){var n=t[0]==='all'?data.rewards.length:data.rewards.filter(function(r){return r.status===t[0]}).length;return'<button type="button" role="tab" data-ld-rtab="'+t[0]+'" aria-selected="'+(state.rtab===t[0])+'">'+t[1]+' <b>'+n+'</b></button>'}).join('')+'</div><label class="ld-search"><span aria-hidden="true">⌕</span><input type="search" data-ld-q placeholder="Rechercher un client…" value="'+esc(state.q)+'"></label>';
    var rows=data.rewards.filter(function(r){return(state.rtab==='all'||r.status===state.rtab)&&matches(r)});current=rows;
    if(!data.rewards.length){body.innerHTML=empty('🎁','Aucune récompense débloquée','Quand un client atteint le nombre de points nécessaire, sa récompense apparaît ici.');return}
    if(!rows.length){body.innerHTML=empty('⌕','Aucune récompense','Aucune récompense ne correspond à ce filtre.');return}
    body.innerHTML='<table class="ld-table"><thead><tr><th>Client</th><th>Récompense</th><th>Débloquée le</th><th>Utilisée le</th><th>Statut</th><th></th></tr></thead><tbody>'+rows.map(function(r){
      return'<tr><td data-label="Client"><button type="button" class="ld-link" data-member="'+esc(r.membership_id)+'">'+esc(name(r))+'</button><small class="ld-sub">'+esc(r.email||'')+'</small></td><td data-label="Récompense">'+esc(r.description||'—')+'</td><td data-label="Débloquée le">'+d(r.unlocked_at)+'</td><td data-label="Utilisée le">'+d(r.redeemed_at)+'</td><td data-label="Statut">'+badge(r.status)+'</td>'
        +'<td class="ld-actions-cell">'+(r.status==='available'?'<button type="button" class="ld-btn ld-btn--ok" data-redeem="'+esc(r.id)+'">Marquer comme utilisée</button>':'')+'</td></tr>'}).join('')+'</tbody></table>';
  }

  function openMember(id){
    var m=(data.members||[]).filter(function(x){return String(x.id)===String(id)})[0];if(!m)return;
    var req=(data.programme&&data.programme.points_required)||10,visits=data.visits.filter(function(v){return v.membership_id===m.id}),rewards=data.rewards.filter(function(r){return r.membership_id===m.id});
    drawerBody.innerHTML='<div class="ld-dhead"><span class="ld-avatar ld-avatar--lg">'+esc(initials(m))+'</span><div><h2 id="ld-drawer-title">'+esc(name(m))+'</h2><small>Client depuis le '+d(m.enrolled_at)+'</small></div></div>'
      +'<div class="ld-dcard"><b>'+m.points_balance+' / '+req+' points</b><i><span style="width:'+Math.min(100,Math.round(m.points_balance/req*100))+'%"></span></i><small>'+(m.rewards_available>0?'🎁 '+plural(m.rewards_available,'récompense')+' à utiliser':'Encore '+plural(Math.max(req-m.points_balance,0),'visite')+' avant la récompense')+'</small></div>'
      +'<dl class="ld-dl"><div><dt>E-mail</dt><dd>'+(m.email?'<a href="mailto:'+esc(m.email)+'">'+esc(m.email)+'</a>':'—')+'</dd></div><div><dt>Téléphone</dt><dd>'+(m.phone?'<a href="tel:'+esc(String(m.phone).replace(/\s+/g,''))+'">'+esc(m.phone)+'</a>':'—')+'</dd></div>'
      +'<div><dt>Inscription</dt><dd>'+dt(m.enrolled_at)+'</dd></div><div><dt>Dernier passage</dt><dd>'+dt(m.last_visit_at)+'</dd></div><div><dt>Passages validés</dt><dd>'+m.visits_count+'</dd></div><div><dt>Récompenses utilisées</dt><dd>'+(m.rewards_redeemed||0)+'</dd></div>'
      +'<div><dt>Offres par e-mail</dt><dd>'+(m.email_marketing?'✓ Accepté':'Non')+'</dd></div><div><dt>Offres par SMS</dt><dd>'+(m.sms_marketing?'✓ Accepté':'Non')+'</dd></div><div><dt>E-mail de bienvenue</dt><dd>'+(m.welcome_email_sent_at?'Envoyé le '+d(m.welcome_email_sent_at):'Non envoyé')+'</dd></div></dl>'
      +(rewards.length?'<h3>Récompenses</h3><ul class="ld-history">'+rewards.map(function(r){return'<li><div><b>'+esc(r.description||'Récompense')+'</b><small>Débloquée le '+d(r.unlocked_at)+(r.redeemed_at?' · utilisée le '+d(r.redeemed_at):'')+'</small></div>'+(r.status==='available'?'<button type="button" class="ld-btn ld-btn--ok" data-redeem="'+esc(r.id)+'">Utiliser</button>':badge(r.status))+'</li>'}).join('')+'</ul>':'')
      +'<h3>Historique des passages</h3>'+(visits.length?'<ul class="ld-history">'+visits.map(function(v){return'<li><div><b>'+dt(v.requested_at)+'</b><small>'+(v.validation_method==='automatic'?'Scan automatique':'Validation en caisse')+'</small></div>'+badge(v.status)+'</li>'}).join('')+'</ul>':'<p class="ld-muted">Aucun passage enregistré.</p>');
    drawer.hidden=false;document.body.classList.add('ld-drawer-open');$('.ld-drawer-close',drawer).focus()}
  function closeDrawer(){drawer.hidden=true;document.body.classList.remove('ld-drawer-open')}

  function render(){var r=route();if(!r||!data)return;titleEl.textContent=titles[r][0];subEl.textContent=titles[r][1];renderNotice();
    if(r==='clients')renderClients();else if(r==='actions'||r==='passages'||r==='recompenses')renderActions();else renderRewards();updateNavCounts()}

  async function show(force){var r=route();if(!r)return;
    if(!data){statsEl.innerHTML='';toolbar.innerHTML='';body.innerHTML='<div class="ld-loading"><i></i><i></i><i></i></div>'}
    try{await load(force);render()}catch(e){body.innerHTML=empty('!','Chargement impossible','Les données n’ont pas pu être chargées. Vérifiez votre connexion puis cliquez sur « Actualiser ».'+(e&&e.message&&/function|schema/i.test(e.message)?' (La mise à jour de la base de données n’a pas encore été appliquée.)':''))}}

  /* ---------- actions ---------- */
  async function act(button,fn,ok){if(demo){alert('Action indisponible en mode démonstration. Connectez-vous à votre compte boucherie.');return}
    button.disabled=true;var label=button.textContent;button.textContent='…';
    try{var r=await fn();if(r.error)throw r.error;if(ok)ok(r.data);await load(true);render();if(!drawer.hidden&&drawer.dataset.member)openMember(drawer.dataset.member)}
    catch(e){alert('Action impossible : '+((e&&e.message)||'erreur inconnue'));button.disabled=false;button.textContent=label}}

  function csv(){var r=route();if(!current||!current.length){alert('Aucune donnée à exporter.');return}
    var rows;if(r==='clients')rows=[['Prénom','Nom','E-mail','Téléphone','Points','Passages','Récompenses à utiliser','Inscrit le','Dernier passage','Offres e-mail','Offres SMS']].concat(current.map(function(m){return[m.first_name,m.last_name,m.email,m.phone,m.points_balance,m.visits_count,m.rewards_available,m.enrolled_at,m.last_visit_at,m.email_marketing?'oui':'non',m.sms_marketing?'oui':'non']}));
    else if(r==='passages')rows=[['Date','Prénom','Nom','E-mail','Validation','Statut']].concat(current.map(function(v){return[v.requested_at,v.first_name,v.last_name,v.email,v.validation_method,v.status]}));
    else rows=[['Prénom','Nom','E-mail','Récompense','Débloquée le','Utilisée le','Statut']].concat(current.map(function(x){return[x.first_name,x.last_name,x.email,x.description,x.unlocked_at,x.redeemed_at,x.status]}));
    var text='﻿'+rows.map(function(row){return row.map(function(c){c=c==null?'':String(c);if(/^[=+\-@]/.test(c))c="'"+c;return'"'+c.replace(/"/g,'""')+'"'}).join(';')}).join('\r\n');
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='fidelite-'+r+'-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},1000)}

  view.addEventListener('input',function(e){if(e.target.matches('[data-ld-q]')){state.q=e.target.value;var pos=e.target.selectionStart;render();var i=$('[data-ld-q]',view);if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(x){}}}});
  view.addEventListener('change',function(e){if(e.target.matches('[data-ld-sort]')){state.sort=e.target.value;render()}});
  function onClick(e){var t=e.target.closest('button,a,tr[data-member]');if(!t)return;
    if(t.matches('[data-nav]')){e.preventDefault();if(window.dashboardNavigate)window.dashboardNavigate(t.dataset.nav,false);return}
    if(t.matches('[data-ld-tab]')){state.tab=t.dataset.ldTab;render();return}
    if(t.matches('[data-ld-rtab]')){state.rtab=t.dataset.ldRtab;render();return}
    if(t.matches('[data-ld-refresh]')){show(true);return}
    if(t.matches('[data-ld-export]')){csv();return}
    if(t.matches('[data-ld-close]')){closeDrawer();return}
    if(t.matches('[data-approve]')){act(t,function(){return client.rpc('merchant_review_visit',{p_visit_id:t.dataset.approve,p_approve:true})},function(r){if(r&&r.reward_unlocked)alert('🎁 Ce passage débloque une récompense pour ce client.')});return}
    if(t.matches('[data-reject]')){var why=prompt('Motif du refus (facultatif) :','');if(why===null)return;act(t,function(){return client.rpc('merchant_review_visit',{p_visit_id:t.dataset.reject,p_approve:false,p_reason:why})});return}
    if(t.matches('[data-redeem]')){if(!confirm('Confirmer que le client a utilisé sa récompense en caisse ?'))return;act(t,function(){return client.rpc('merchant_redeem_reward',{p_reward_id:t.dataset.redeem})});return}
    if(t.matches('[data-member]')){drawer.dataset.member=t.dataset.member;openMember(t.dataset.member)}}
  view.addEventListener('click',onClick);drawer.addEventListener('click',onClick);
  view.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.matches('tr[data-member]')){drawer.dataset.member=e.target.dataset.member;openMember(e.target.dataset.member)}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!drawer.hidden)closeDrawer()});
  document.addEventListener('dashboard:route',function(){closeDrawer();state.q='';if(route())show(false)});

  function init(){if(route())show(false);else if(session)load(false).then(updateNavCounts).catch(function(){})}
  if(client)client.auth.getSession().then(function(r){session=r.data.session;init()}).catch(init);else init();
})();
