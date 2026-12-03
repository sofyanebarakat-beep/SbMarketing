/* Super admin — read and manage every butcher's data (access enforced by RLS + is_platform_admin) */
(function(){
  'use strict';
  var $=function(s){return document.querySelector(s)};
  var gate=$('[data-ad-gate]'),app=$('[data-ad-app]'),body=$('[data-ad-body]'),msg=$('[data-ad-msg]'),search=$('[data-ad-search]');
  if(!window.supabase||!window.BUTCHER_SUPABASE){gate.innerHTML='<p>Configuration manquante.</p>';return}
  var db=window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:true}});
  var shops={},emails={},members=null,current=null,rows=[],overview=null;

  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function date(v,time){if(!v)return '—';var d=new Date(v);return isNaN(d)?esc(v):d.toLocaleDateString('fr-FR')+(time?' '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'')}
  function euro(v){return v==null?'—':Number(v).toLocaleString('fr-FR',{style:'currency',currency:'EUR'})}
  function shop(id){return shops[id]?shops[id].business_name:'—'}
  function member(id){var m=members&&members[id];return m?[m.first_name,m.last_name].filter(Boolean).join(' ')||m.email||'—':'—'}
  function pill(v,map){var m=map[v]||[v,''];return '<span class="ad-pill '+m[1]+'">'+esc(m[0])+'</span>'}
  function select(field,id,value,opts){return '<select data-update="'+field+'" data-id="'+id+'">'+opts.map(function(o){return '<option value="'+o[0]+'"'+(o[0]===value?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select>'}
  function note(text,isError){msg.textContent=text;msg.className='ad-msg'+(isError?' is-error':'');msg.hidden=!text;if(text&&!isError)setTimeout(function(){if(msg.textContent===text)msg.hidden=true},2500)}
  async function q(promise){var r=await promise;if(r.error)throw r.error;return r.data}
  async function loadShops(){(await q(db.from('butcher_profiles').select('*').order('created_at',{ascending:false}))).forEach(function(p){shops[p.id]=p})}
  async function loadMembers(){if(members)return;members={};(await q(db.from('loyalty_memberships').select('id,establishment_id,first_name,last_name,email,phone,is_test').limit(5000))).forEach(function(m){members[m.id]=m})}

  var ORDER_STATUS=[['nouvelle','Nouvelle'],['en_cours','En cours'],['livree','Livrée'],['annulee','Annulée']];
  var LEAD_STATUS=[['new','Nouveau'],['contacted','Contacté'],['qualified','Qualifié'],['customer','Client'],['closed','Clôturé']];
  var PACK={integration:'Intégration',essential:'Essential',signature:'Signature'};
  var VISIT={pending:['En attente','warn'],approved:['Validé','ok'],rejected:['Refusé','bad']};
  var REWARD={available:['Disponible','ok'],redemption_pending:['En cours','warn'],redeemed:['Utilisée',''],expired:['Expirée','bad'],cancelled:['Annulée','bad']};
  var PROGRAM={not_activated:['Non activé',''],configuring:['En configuration','warn'],active:['Actif','ok'],suspended:['Suspendu','bad']};

  var TABS={
    overview:{label:'Vue d’ensemble',overview:true},
    credits:{label:'Mes crédits',custom:true},
    analytics:{label:'Analytics',custom:true},
    calendrier:{label:'Calendrier de contenu',custom:true},
    marketing:{label:'Marketing',custom:true},
    suivi:{label:'Suivi e-mails',custom:true},
    templates:{label:'Templates',custom:true},
    fidelite:{label:'Carte de fidélité · Réglages',custom:true},
    boucheries:{label:'Boucheries',table:'butcher_profiles',load:async function(){await loadShops();return Object.values(shops)},cols:[
      ['Logo',function(r){return '<div class="ac-logo-cell">'+(r.logo_url?'<img src="'+esc(r.logo_url)+'" alt="">':'<span>'+esc((r.business_name||'?').charAt(0).toUpperCase())+'</span>')+'<button type="button" class="am-link" data-edit-logo="'+r.id+'">'+(r.logo_url?'Changer':'Ajouter')+'</button></div>'},function(r){return r.logo_url?'oui':''}],
      ['Fiche SEO',function(r){var sc=window.ButcherProfileScore?window.ButcherProfileScore(r):{pct:0};return '<div class="ac-seo-cell"><b class="'+(sc.pct>=80?'good':sc.pct>=50?'mid':'')+'">'+sc.pct+'%</b><button type="button" class="am-link" data-edit-profile="'+r.id+'">✎ Fiche complète</button></div>'},function(r){return window.ButcherProfileScore?window.ButcherProfileScore(r).pct:0}],
      ['Boucherie',function(r){return '<b>'+esc(r.business_name)+'</b><small>'+esc([r.contact_name,r.category].filter(Boolean).join(' · '))+'</small>'},function(r){return r.business_name}],
      ['E-mail',function(r){return esc(emails[r.id]||'—')},function(r){return emails[r.id]||''}],
      ['Ville',function(r){return esc([r.city,r.postal_code].filter(Boolean).join(' '))},function(r){return r.city}],
      ['Téléphone',function(r){return esc(r.phone||'—')},function(r){return r.phone}],
      ['Inscrite le',function(r){return date(r.created_at)},function(r){return r.created_at}],
      ['Fiche publique',function(r){return '<label class="ad-switch"><input type="checkbox" data-publish="'+r.id+'"'+(r.published?' checked':'')+'><span>'+(r.published?'Publiée':'Masquée')+'</span></label>'},function(r){return r.published?'oui':'non'}],
      ['Actions',function(r){return '<div class="ac-actions"><button type="button" class="ac-action" data-open-dashboard="'+r.id+'" title="Ouvrir le tableau de bord" aria-label="Ouvrir le tableau de bord"><i data-lucide="external-link"></i></button><button type="button" class="ac-action" data-send-access="'+r.id+'" title="Envoyer l’accès" aria-label="Envoyer l’accès"><i data-lucide="key-round"></i></button><button type="button" class="ac-action" data-send-custom="'+r.id+'" title="Envoyer un e-mail personnalisé" aria-label="Envoyer un e-mail personnalisé"><i data-lucide="mail-pen"></i></button><button type="button" class="ac-action is-danger" data-delete-client="'+r.id+'" title="Supprimer la boucherie" aria-label="Supprimer la boucherie"><i data-lucide="trash-2"></i></button></div>'},function(){return ''}]]},
    commandes:{label:'Commandes de sites',table:'website_orders',load:function(){return q(db.from('website_orders').select('*').order('created_at',{ascending:false}))},cols:[
      ['Date',function(r){return date(r.created_at,true)},function(r){return r.created_at}],
      ['Boucherie',function(r){return '<b>'+esc(shop(r.butcher_id))+'</b><small>'+esc(emails[r.butcher_id]||'')+'</small>'},function(r){return shop(r.butcher_id)}],
      ['Site actuel',function(r){return r.has_site?'<a href="'+esc(/^https?:/i.test(r.site_url)?r.site_url:'https://'+r.site_url)+'" target="_blank" rel="noopener">'+esc(r.site_url)+'</a>':'Nouveau site'},function(r){return r.site_url||'Nouveau site'}],
      ['Formule',function(r){return esc(PACK[r.package]||r.package)},function(r){return PACK[r.package]}],
      ['Modèle',function(r){return esc(r.template?r.template.charAt(0).toUpperCase()+r.template.slice(1).replace('marche','Marché'):'—')},function(r){return r.template}],
      ['Maintenance',function(r){return r.maintenance==='monthly'?'20 €/mois':'Sans'},function(r){return r.maintenance}],
      ['Total',function(r){return euro(r.price_once)+(Number(r.price_monthly)?' <small>+ '+euro(r.price_monthly)+'/mois</small>':'')},function(r){return r.price_once}],
      ['Statut',function(r){return select('status',r.id,r.status,ORDER_STATUS)},function(r){return r.status}]]},
    prospects:{label:'Prospects',table:'butcher_leads',load:function(){return q(db.from('butcher_leads').select('*').order('created_at',{ascending:false}))},cols:[
      ['Date',function(r){return date(r.created_at,true)},function(r){return r.created_at}],
      ['Contact',function(r){return '<b>'+esc(r.full_name)+'</b><small>'+esc(r.butcher_shop||'')+'</small>'},function(r){return r.full_name+' — '+(r.butcher_shop||'')}],
      ['Téléphone',function(r){return r.phone?'<a href="tel:'+esc(r.phone)+'">'+esc(r.phone)+'</a>':'—'},function(r){return r.phone}],
      ['E-mail',function(r){return r.email?'<a href="mailto:'+esc(r.email)+'">'+esc(r.email)+'</a>':'—'},function(r){return r.email}],
      ['Ville',function(r){return esc(r.city_country||'—')},function(r){return r.city_country}],
      ['Site',function(r){return esc(r.website||r.has_site||'—')},function(r){return r.website||r.has_site}],
      ['Statut',function(r){return select('status',r.id,r.status,LEAD_STATUS)},function(r){return r.status}]]},
    programmes:{label:'Programmes fidélité',load:function(){return q(db.from('loyalty_programs').select('*').order('created_at',{ascending:false}))},cols:[
      ['Boucherie',function(r){return '<b>'+esc(shop(r.establishment_id))+'</b>'},function(r){return shop(r.establishment_id)}],
      ['Programme',function(r){return esc(r.name)},function(r){return r.name}],
      ['Statut',function(r){return pill(r.status,PROGRAM)},function(r){return r.status}],
      ['Validation',function(r){return r.validation_mode==='automatic'?'Automatique':'En caisse'},function(r){return r.validation_mode}],
      ['Activé le',function(r){return date(r.activated_at)},function(r){return r.activated_at}],
      ['QR code',function(r){return r.public_token?'<a href="/fidelite/'+esc(r.public_token)+'" target="_blank" rel="noopener">Ouvrir</a>':'—'},function(r){return r.public_token?location.origin+'/fidelite/'+r.public_token:''}]]},
    clients:{label:'Clients fidélité',load:async function(){return q(db.from('loyalty_memberships').select('*').eq('is_test',false).order('enrolled_at',{ascending:false}).limit(5000))},cols:[
      ['Client',function(r){return '<b>'+esc([r.first_name,r.last_name].filter(Boolean).join(' ')||'—')+'</b>'},function(r){return [r.first_name,r.last_name].filter(Boolean).join(' ')}],
      ['Boucherie',function(r){return esc(shop(r.establishment_id))},function(r){return shop(r.establishment_id)}],
      ['Téléphone',function(r){return esc(r.phone||'—')},function(r){return r.phone}],
      ['E-mail',function(r){return esc(r.email||'—')},function(r){return r.email}],
      ['Points',function(r){return '<b>'+(r.points_balance||0)+'</b>'},function(r){return r.points_balance}],
      ['Inscrit le',function(r){return date(r.enrolled_at)},function(r){return r.enrolled_at}],
      ['Dernière visite',function(r){return date(r.last_visit_at)},function(r){return r.last_visit_at}]]},
    passages:{label:'Passages',load:async function(){await loadMembers();return q(db.from('loyalty_visits').select('*').eq('is_test',false).order('requested_at',{ascending:false}).limit(2000))},cols:[
      ['Date',function(r){return date(r.requested_at,true)},function(r){return r.requested_at}],
      ['Client',function(r){return esc(member(r.membership_id))},function(r){return member(r.membership_id)}],
      ['Boucherie',function(r){return esc(shop(r.establishment_id))},function(r){return shop(r.establishment_id)}],
      ['Méthode',function(r){return esc(r.validation_method||'—')},function(r){return r.validation_method}],
      ['Statut',function(r){return pill(r.status,VISIT)},function(r){return r.status}]]},
    recompenses:{label:'Récompenses',load:async function(){await loadMembers();return q(db.from('loyalty_rewards').select('*').eq('is_test',false).order('unlocked_at',{ascending:false}).limit(2000))},cols:[
      ['Débloquée le',function(r){return date(r.unlocked_at,true)},function(r){return r.unlocked_at}],
      ['Client',function(r){return esc(member(r.membership_id))},function(r){return member(r.membership_id)}],
      ['Boucherie',function(r){var m=members[r.membership_id];return esc(m?shop(m.establishment_id):'—')},function(r){var m=members[r.membership_id];return m?shop(m.establishment_id):''}],
      ['Récompense',function(r){var s=r.reward_snapshot||{};return esc(s.reward_description||s.description||'—')},function(r){var s=r.reward_snapshot||{};return s.reward_description||s.description}],
      ['Statut',function(r){return pill(r.status,REWARD)},function(r){return r.status}],
      ['Utilisée le',function(r){return date(r.redeemed_at,true)},function(r){return r.redeemed_at}]]},
    produits:{label:'Produits',load:function(){return q(db.from('butcher_products').select('*').order('created_at',{ascending:false}).limit(5000))},cols:[
      ['Produit',function(r){return (r.image_url?'<img class="ad-thumb" src="'+esc(r.image_url)+'" alt="" loading="lazy">':'')+'<b>'+esc(r.name)+'</b><small>'+esc(r.category||'')+'</small>'},function(r){return r.name}],
      ['Boucherie',function(r){return esc(shop(r.butcher_id))},function(r){return shop(r.butcher_id)}],
      ['Prix',function(r){return euro(r.price)+(r.unit?' <small>/ '+esc(r.unit)+'</small>':'')},function(r){return r.price}],
      ['Actif',function(r){return pill(r.active?'1':'0',{'1':['Actif','ok'],'0':['Inactif','']})},function(r){return r.active?'oui':'non'}],
      ['Ajouté le',function(r){return date(r.created_at)},function(r){return r.created_at}]]},
    catalogues:{label:'Catalogues',load:function(){return q(db.from('butcher_catalogues').select('*').order('updated_at',{ascending:false}))},cols:[
      ['Catalogue',function(r){return '<b>'+esc(r.title)+'</b><small>'+esc(r.subtitle||'')+'</small>'},function(r){return r.title}],
      ['Boucherie',function(r){return esc(shop(r.butcher_id))},function(r){return shop(r.butcher_id)}],
      ['Produits',function(r){return (r.product_ids||[]).length},function(r){return (r.product_ids||[]).length}],
      ['Statut',function(r){return pill(r.status,{published:['Publié','ok'],draft:['Brouillon','']})},function(r){return r.status}],
      ['Mis à jour',function(r){return date(r.updated_at)},function(r){return r.updated_at}],
      ['Lien',function(r){return r.status==='published'&&r.public_token?'<a href="/catalogue/'+esc(r.public_token)+'" target="_blank" rel="noopener">Ouvrir</a>':'—'},function(r){return r.public_token?location.origin+'/catalogue/'+r.public_token:''}]]}
  };

  function tabFromUrl(){var t=(location.hash||'').slice(1);return TABS[t]?t:'overview'}
  function renderTabs(){$('[data-ad-tabs]').innerHTML=Object.keys(TABS).map(function(k){var n=badge(k);return '<a href="#'+k+'" class="'+(k===current?'active':'')+'">'+TABS[k].label+(n?'<b>'+n+'</b>':'')+'</a>'}).join('')}
  function badge(k){if(!overview)return 0;return k==='commandes'?overview.orders_new:k==='prospects'?overview.leads_new:k==='passages'?overview.visits_pending:0}

  async function show(tab){
    current=tab;renderTabs();var t=TABS[tab];$('[data-ad-title]').textContent=t.label;
    document.querySelector('.ad-tools').hidden=!!t.overview||!!t.custom;body.innerHTML='<p class="ad-empty">Chargement…</p>';note('');
    try{
      overview=await q(db.rpc('admin_butcher_overview'));emails=overview.emails||{};renderTabs();
      if(!Object.keys(shops).length)await loadShops();
      if(t.overview){renderOverview();return}
      if(t.custom){
        if(tab==='fidelite'){await renderLoyaltySettings();return}
        if(tab==='marketing'){for(var mw=0;!window.ButcherAdminMarketing&&mw<100;mw++)await new Promise(function(r){setTimeout(r,50)});if(window.ButcherAdminMarketing){await window.ButcherAdminMarketing.show();return}}
        if(tab==='suivi'){for(var tw=0;!window.ButcherAdminTracking&&tw<100;tw++)await new Promise(function(r){setTimeout(r,50)});if(window.ButcherAdminTracking){await window.ButcherAdminTracking.show();return}}
        if(tab==='templates'){renderSiteTemplate();return}
        for(var w=0;!window.ButcherAdminModules&&w<100;w++)await new Promise(function(r){setTimeout(r,50)});if(window.ButcherAdminModules){await window.ButcherAdminModules.show(tab);return}
      }
      rows=await t.load()||[];renderTable();
    }catch(e){body.innerHTML='<p class="ad-empty">Impossible de charger les données : '+esc(e.message||e)+'</p>'}
  }
  function renderOverview(){
    var o=overview,cards=[['Demandes de maintenance',o.maintenance_pending,'credits'],['Contenus à valider',o.content_approval,'calendrier'],['Objectifs du mois',o.monthly_objectives,'analytics'],['Visites clients ce mois',o.monthly_visits,'analytics'],['Boucheries inscrites',o.butchers,'boucheries'],['Fiches publiées',o.published,'boucheries'],['Programmes actifs',o.programs_active,'programmes'],['Clients fidélité',o.members,'clients'],['Passages (30 j)',o.visits_30d,'passages'],['Passages en attente',o.visits_pending,'passages'],['Récompenses disponibles',o.rewards_available,'recompenses'],['Produits',o.products,'produits'],['Catalogues',o.catalogues,'catalogues'],['Nouvelles commandes de sites',o.orders_new,'commandes'],['Nouveaux prospects',o.leads_new,'prospects']];
    body.innerHTML='<div class="ad-cards">'+cards.map(function(c){return '<a href="#'+c[2]+'"><small>'+c[0]+'</small><strong>'+(c[1]||0).toLocaleString('fr-FR')+'</strong></a>'}).join('')+'</div>';
  }
  function renderSiteTemplate(){
    body.innerHTML='<section class="ad-template"><header><div><small>Template actif</small><h2>Les Artisans Bouchers</h2><p>Template importé depuis le fichier Webflow et proposé à tous les clients dans « Mon site internet ».</p></div><div><a class="ad-btn" href="/dashboard/site-internet" target="_blank" rel="noopener">Ouvrir sur le dashboard administrateur</a><a href="/templates/artisans-bouchers/index.html" target="_blank" rel="noopener">Ouvrir le site complet</a></div></header><div class="ad-template-details"><article><small>Fichier importé</small><b>zaisop.webflow.io.zip</b></article><article><small>Statut</small><b class="is-active">● Actif</b></article><article><small>Pages</small><b>45 pages reliées</b></article><article><small>Langue</small><b>Français</b></article><article><small>Prix</small><b>Euros (€)</b></article><article><small>Emplacement client</small><b>/dashboard/site-internet</b></article></div><div class="ad-template-note"><b>Contenu du template</b><span>Accueil, à propos, produits, catégories, services, équipe, actualités, contact, pages pratiques et aperçu vidéo.</span></div><iframe src="/templates/artisans-bouchers/index.html" title="Aperçu du template Les Artisans Bouchers" sandbox="allow-same-origin allow-scripts allow-forms allow-popups"></iframe></section>';
  }
  async function renderLoyaltySettings(){
    var programmes=await q(db.from('loyalty_programs').select('*').order('created_at',{ascending:false}));
    if(!programmes.length){body.innerHTML='<p class="ad-empty">Aucun programme de fidélité n’a encore été configuré.</p>';return}
    var versions=await q(db.from('loyalty_program_versions').select('*').order('version_number',{ascending:false})),latest={};
    versions.forEach(function(v){if(!latest[v.program_id])latest[v.program_id]=v});
    body.innerHTML='<section class="ad-loyalty-settings"><header><div><small>Configuration réservée au superadmin</small><h2>Sécurité et validation des cartes</h2><p>Ces paramètres sont masqués aux bouchers et n’affectent jamais leur QR code.</p></div></header><div class="ad-loyalty-grid">'+programmes.map(function(p){var v=latest[p.id]||{};return '<form data-loyalty-settings="'+p.id+'"><div class="ad-loyalty-card-head"><div><small>Boucherie</small><h3>'+esc(shop(p.establishment_id))+'</h3><span>'+esc(p.name)+'</span></div>'+pill(p.status,PROGRAM)+'</div><div class="ad-loyalty-reward"><b>'+esc(v.reward_description||'Récompense non configurée')+'</b><span>'+(v.points_required?esc(v.points_required)+' points nécessaires':'')+'</span></div><div class="ad-loyalty-fields"><label>Mode de validation<select name="validation_mode"><option value="automatic"'+(p.validation_mode==='automatic'?' selected':'')+'>Automatique au scan</option><option value="merchant_approval"'+(p.validation_mode==='merchant_approval'?' selected':'')+'>Validation en caisse</option></select></label><label>Zone de validation<input name="geofence_radius" type="number" min="50" max="2000" step="10" value="'+esc(p.geofence_radius)+'"><span>mètres</span></label><label>Précision GPS maximale<input name="location_accuracy_threshold" type="number" min="20" max="2000" step="10" value="'+esc(p.location_accuracy_threshold)+'"><span>mètres</span></label><label>Statut<select name="status"><option value="configuring"'+(p.status==='configuring'||p.status==='not_activated'?' selected':'')+'>En configuration</option><option value="active"'+(p.status==='active'?' selected':'')+'>Actif</option><option value="suspended"'+(p.status==='suspended'?' selected':'')+'>Suspendu</option></select></label></div><footer><small>Fuseau horaire : '+esc(p.timezone||'Europe/Paris')+'</small><button type="submit" class="ad-btn">Enregistrer</button></footer></form>'}).join('')+'</div></section>';
  }
  function filtered(){var s=search.value.trim().toLowerCase();if(!s)return rows;var cols=TABS[current].cols;return rows.filter(function(r){return cols.some(function(c){return String(c[2](r)==null?'':c[2](r)).toLowerCase().indexOf(s)>-1})})}
  function renderTable(){
    var cols=TABS[current].cols,list=filtered();
    if(!list.length){body.innerHTML='<p class="ad-empty">'+(rows.length?'Aucun résultat pour cette recherche.':'Aucune donnée pour le moment.')+'</p>';return}
    body.innerHTML='<p class="ad-count">'+list.length+' ligne'+(list.length>1?'s':'')+'</p><div class="ad-table-wrap"><table><thead><tr>'+cols.map(function(c){return '<th>'+c[0]+'</th>'}).join('')+'</tr></thead><tbody>'+list.map(function(r){return '<tr>'+cols.map(function(c){return '<td data-label="'+esc(c[0])+'">'+c[1](r)+'</td>'}).join('')+'</tr>'}).join('')+'</tbody></table></div>';
  }
  function exportCsv(){
    var t=TABS[current];if(!t.cols)return;var list=filtered();
    var cell=function(v){v=v==null?'':String(v);return /[",;\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
    var csv='﻿'+[t.cols.map(function(c){return c[0]})].concat(list.map(function(r){return t.cols.map(function(c){return c[2](r)})})).map(function(l){return l.map(cell).join(';')}).join('\n');
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download=current+'-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
  }

  body.addEventListener('change',async function(e){
    var el=e.target;
    try{
      if(el.dataset.publish){var id=el.dataset.publish;await q(db.from('butcher_profiles').update({published:el.checked}).eq('id',id).select('id'));shops[id].published=el.checked;el.nextElementSibling.textContent=el.checked?'Publiée':'Masquée';note(el.checked?'Fiche publiée.':'Fiche masquée.');return}
      if(el.dataset.update){var table=TABS[current].table,row={};row[el.dataset.update]=el.value;var res=await q(db.from(table).update(row).eq('id',el.dataset.id).select('id'));if(!res.length)throw new Error('modification refusée');rows.forEach(function(r){if(r.id===el.dataset.id)r[el.dataset.update]=el.value});note('Statut mis à jour.')}
    }catch(err){note('Erreur : '+(err.message||err),true);if(el.type==='checkbox')el.checked=!el.checked}
  });
  body.addEventListener('submit',async function(e){
    var form=e.target;if(!form.dataset.loyaltySettings)return;e.preventDefault();var button=form.querySelector('[type=submit]'),data=new FormData(form);button.disabled=true;button.textContent='Enregistrement…';
    try{await q(db.rpc('admin_update_loyalty_settings',{p_program_id:form.dataset.loyaltySettings,p_validation_mode:data.get('validation_mode'),p_geofence_radius:Number(data.get('geofence_radius')),p_location_accuracy_threshold:Number(data.get('location_accuracy_threshold')),p_status:data.get('status')}));note('Réglages de fidélité enregistrés.');button.textContent='Enregistré ✓'}
    catch(err){note('Erreur : '+(err.message||err),true);button.textContent='Réessayer'}
    finally{button.disabled=false;setTimeout(function(){if(button.textContent==='Enregistré ✓')button.textContent='Enregistrer'},1800)}
  });
  search.addEventListener('input',function(){if(TABS[current].cols)renderTable()});
  $('[data-ad-export]').addEventListener('click',exportCsv);
  $('[data-ad-refresh]').addEventListener('click',function(){shops={};window.ButcherAdminContext.shops=shops;members=null;show(current)});
  window.addEventListener('hashchange',function(){search.value='';show(tabFromUrl())});
  $('[data-ad-logout]').addEventListener('click',async function(){await db.auth.signOut();location.replace('/admin/login/')});

  window.ButcherAdminContext={db:db,body:body,note:note,q:q,esc:esc,date:date,shops:shops,loadShops:loadShops};

  db.auth.getSession().then(async function(res){
    var s=res.data.session;
    if(!s){location.replace('/admin/login/');return}
    $('[data-ad-email]').textContent=s.user.email;$('[data-ad-logout]').hidden=false;
    var ok=false;try{ok=await q(db.rpc('is_platform_admin'))}catch(e){}
    if(!ok){await db.auth.signOut();location.replace('/admin/login/?error=forbidden');return}
    gate.hidden=true;app.hidden=false;show(tabFromUrl());
  });
})();
