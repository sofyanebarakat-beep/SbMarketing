/* Super admin — create client accounts, send one-click access links and monthly report e-mails (edge function butcher-admin) */
(function(){
  'use strict';
  function ctx(){return window.ButcherAdminContext}
  function esc(v){return ctx().esc(v)}
  async function call(payload){
    var r=await ctx().db.functions.invoke('butcher-admin',{body:payload});
    if(r.error){var msg=r.error.message;try{var b=await r.error.context.json();msg=b.error||msg}catch(e){}throw new Error(msg)}
    if(r.data&&r.data.error)throw new Error(r.data.error);
    return r.data;
  }
  function overlay(html){var o=document.createElement('div');o.className='am-overlay';o.innerHTML=html;document.body.appendChild(o);o.addEventListener('click',function(e){if(e.target===o||e.target.closest('[data-am-close],[data-am-cancel]'))o.remove()});return o}
  function busy(btn,text){if(btn.classList.contains('ac-action')){btn.disabled=!!text;btn.setAttribute('aria-busy',text?'true':'false');return}btn.dataset.label=btn.dataset.label||btn.textContent;btn.disabled=!!text;btn.textContent=text||btn.dataset.label}

  function addClient(){
    var o=overlay('<form class="am-dialog" data-add-client-form><header><div><small>Nouveau client</small><h2>Ajouter une boucherie</h2></div><button data-am-close type="button" aria-label="Fermer">×</button></header>'+
      '<div class="am-form-row"><label>Nom de la boucherie *<input name="business_name" required minlength="2" maxlength="120"></label><label>E-mail du client *<input name="email" type="email" required autocomplete="off"></label><label>Nom du contact<input name="contact_name" maxlength="120" placeholder="Ex. Karim"></label></div>'+
      '<div class="am-form-row"><label>Téléphone<input name="phone" type="tel" maxlength="40"></label><label>Catégorie<select name="category"><option>Boucherie traditionnelle</option><option>Boucherie halal</option><option>Charcuterie</option><option>Volailles</option></select></label><label>Site internet<input name="website" placeholder="www.exemple.fr" maxlength="300"></label></div>'+
      '<div class="am-form-row"><label>Adresse<input name="address" maxlength="200"></label><label>Code postal<input name="postal_code" maxlength="10"></label><label>Ville<input name="city" maxlength="100"></label></div>'+
      '<label>Description<textarea name="description" rows="3" maxlength="2000"></textarea></label>'+
      '<label class="ac-check"><input type="checkbox" name="send_email" checked> Envoyer l’e-mail de bienvenue avec un lien d’accès direct (valable 7 jours)</label>'+
      '<p class="ac-error" data-ac-error hidden></p><footer><button data-am-cancel type="button">Annuler</button><button class="ad-btn" type="submit">Créer le compte</button></footer></form>');
    var f=o.querySelector('form');f.elements.business_name.focus();
    f.onsubmit=async function(e){
      e.preventDefault();var btn=f.querySelector('[type=submit]'),err=f.querySelector('[data-ac-error]');err.hidden=true;busy(btn,'Création…');
      var data={action:'create_client'};['business_name','email','contact_name','phone','category','website','address','postal_code','city','description'].forEach(function(k){data[k]=f.elements[k].value});data.send_email=f.elements.send_email.checked;
      try{var r=await call(data);o.remove();ctx().note('Compte créé'+(r.email_sent?' et e-mail de bienvenue envoyé à '+data.email:'')+'.');ctx().shops&&Object.keys(ctx().shops).forEach(function(k){delete ctx().shops[k]});if(location.hash==='#boucheries')window.dispatchEvent(new HashChangeEvent('hashchange'));else location.hash='#boucheries'}
      catch(x){err.textContent=x.message;err.hidden=false;busy(btn)}
    };
  }

  async function sendAccess(btn){
    var id=btn.dataset.sendAccess,name=(ctx().shops[id]||{}).business_name||'ce client';
    if(!confirm('Envoyer un lien d’accès direct (valable 7 jours) à '+name+' ?'))return;
    busy(btn,'Envoi…');
    try{var r=await call({action:'send_access',butcher_id:id});ctx().note('Lien d’accès envoyé à '+r.to+'.');busy(btn)}
    catch(x){ctx().note('Erreur : '+x.message,true);busy(btn)}
  }

  async function deleteClient(btn){
    var id=btn.dataset.deleteClient,shop=ctx().shops[id]||{},name=shop.business_name||'cette boucherie';
    if(!confirm('Supprimer définitivement « '+name+' » ?\n\nLe compte, toutes ses données et tous ses fichiers seront supprimés. Cette action est irréversible.'))return;
    busy(btn,'Suppression…');
    try{
      await call({action:'delete_client',butcher_id:id});
      delete ctx().shops[id];
      ctx().note('Boucherie et données associées supprimées.');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }catch(x){ctx().note('Erreur : '+x.message,true);busy(btn)}
  }

  async function openDashboard(btn){
    var id=btn.dataset.openDashboard,name=(ctx().shops[id]||{}).business_name||'client';
    var w=window.open('about:blank','_blank');
    if(!w){ctx().note('Autorisez les fenêtres pop-up pour ce site, puis réessayez.',true);return}
    w.document.write('<p style="font:15px system-ui;padding:24px">Ouverture du tableau de bord de '+esc(name)+'…</p>');
    busy(btn,'Ouverture…');
    try{
      var r=await call({action:'open_dashboard',butcher_id:id});
      var temp=window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'lab-admin-temp'}});
      var v=await temp.auth.verifyOtp({type:'magiclink',token_hash:r.token_hash});
      if(v.error||!v.data||!v.data.session)throw new Error((v.error&&v.error.message)||'Connexion impossible');
      var s=v.data.session,payload=JSON.stringify({name:r.business_name||name,session:{access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at,expires_in:s.expires_in,token_type:s.token_type,user:s.user}});
      var b64=btoa(unescape(encodeURIComponent(payload))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
      w.location.href='/dashboard/#admin-as='+b64;busy(btn)
    }catch(x){try{w.close()}catch(e){}ctx().note('Erreur : '+x.message,true);busy(btn)}
  }

  function editLogo(btn){
    var id=btn.dataset.editLogo,input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';
    input.onchange=async function(){var f=input.files[0];if(!f)return;if(f.size>5*1024*1024){ctx().note('Le logo ne doit pas dépasser 5 Mo.',true);return}
      busy(btn,'Envoi…');
      try{var db=ctx().db,path=id+'/logo/'+Date.now()+'-'+f.name.replace(/[^a-z0-9._-]/gi,'-'),up=await db.storage.from('butcher-media').upload(path,f,{upsert:false,contentType:f.type});if(up.error)throw up.error;
        var url=db.storage.from('butcher-media').getPublicUrl(path).data.publicUrl,r=await db.from('butcher_profiles').update({logo_url:url}).eq('id',id);if(r.error)throw r.error;
        if(ctx().shops[id])ctx().shops[id].logo_url=url;ctx().note('Logo enregistré.');busy(btn);window.dispatchEvent(new HashChangeEvent('hashchange'))}
      catch(x){ctx().note('Erreur : '+x.message,true);busy(btn)}};
    input.click();
  }

  async function sendCustom(btn){
    var id=btn.dataset.sendCustom,shop=ctx().shops[id]||{},name=shop.business_name||'ce client';
    var paths=[['/dashboard/','Tableau de bord'],['/dashboard/mes-credits','Mes crédits'],['/dashboard/calendrier','Calendrier de contenu'],['/dashboard/analytics','Analytics'],['/dashboard/carte-fidelite','Carte de fidélité'],['/dashboard/catalogue','Catalogue']];
    var o=overlay('<div class="am-dialog ac-mail"><header><div><small>E-mail personnalisé · '+esc(name)+'</small><h2>Écrire au client</h2><p class="ac-to">Même modèle que les e-mails Les Artisans Bouchers. Le bouton connecte directement le client à son tableau de bord, sans mot de passe (lien valable 7 jours).</p></div><button data-am-close type="button" aria-label="Fermer">×</button></header>'+
      '<div class="ac-mail-grid"><form class="ac-mail-form" data-mail-form>'+
      '<label>Destinataire<input name="to" type="email" required placeholder="Chargement…"></label>'+
      '<p class="ac-vars">Variables : <code>{boucherie}</code> <code>{contact}</code></p>'+
      '<label>Objet<input name="subject" maxlength="200" required placeholder="Ex. Votre nouvelle fiche est en ligne"></label>'+
      '<label>Message<textarea name="body" rows="9" maxlength="8000" required placeholder="Bonjour, …\n\nLaissez une ligne vide entre deux paragraphes."></textarea></label>'+
      '<div class="am-form-row"><label>Texte du bouton<input name="cta_label" maxlength="60" value="Accéder à mon tableau de bord"></label><label>Le bouton ouvre<select name="path">'+paths.map(function(p){return'<option value="'+p[0]+'">'+p[1]+'</option>'}).join('')+'</select></label></div>'+
      '</form><div class="ac-mail-preview"><div class="ac-mail-subject"><small>Objet</small><b data-preview-subject>—</b></div><iframe class="ac-preview" title="Aperçu de l’e-mail" sandbox></iframe></div></div>'+
      '<p class="ac-error" data-ac-error hidden></p><footer><button data-am-cancel type="button">Annuler</button><button class="ad-btn" data-confirm-send>✉ Envoyer l’e-mail</button></footer></div>');
    var f=o.querySelector('[data-mail-form]'),frame=o.querySelector('iframe'),err=o.querySelector('[data-ac-error]'),timer=null,seq=0;
    function payload(extra){var v={action:'send_custom',butcher_id:id};['to','subject','body','cta_label','path'].forEach(function(k){v[k]=f.elements[k].value});return Object.assign(v,extra||{})}
    async function preview(first){var n=++seq;try{var r=await call(payload({preview:true}));if(n!==seq)return;if(first&&!f.elements.to.value)f.elements.to.value=r.to;f.elements.to.placeholder=r.account_email||'';frame.srcdoc=r.html;o.querySelector('[data-preview-subject]').textContent=r.subject}catch(x){err.textContent=x.message;err.hidden=false}}
    f.addEventListener('input',function(){clearTimeout(timer);timer=setTimeout(preview,450)});f.addEventListener('change',function(){clearTimeout(timer);timer=setTimeout(preview,150)});
    preview(true);f.elements.subject.focus();
    o.querySelector('[data-confirm-send]').onclick=async function(){var b=this;err.hidden=true;
      if(!f.reportValidity())return;
      if(!confirm('Envoyer cet e-mail à '+f.elements.to.value+' ?'))return;
      busy(b,'Envoi…');try{var r=await call(payload());o.remove();ctx().note('E-mail envoyé à '+r.to+'.')}catch(x){err.textContent=x.message;err.hidden=false;busy(b)}};
  }

  async function sendReport(btn){
    var client=document.querySelector('[data-an-client]'),month=document.querySelector('[data-an-month]');
    if(!client||!client.value||!month||!month.value){ctx().note('Choisissez une boucherie et un mois.',true);return}
    var payload={action:'send_report',butcher_id:client.value,month:month.value+'-01'};
    busy(btn,'Préparation…');
    try{
      var p=await call(Object.assign({preview:true},payload));busy(btn);
      var t=p.texts||{},d=p.defaults||{};
      var o=overlay('<div class="am-dialog ac-mail"><header><div><small>Rapport mensuel par e-mail</small><h2>Personnaliser et envoyer</h2><p class="ac-to">Destinataire : <b>'+esc(p.to)+'</b> · Le bouton ouvre directement son tableau de bord Analytics, sans mot de passe (lien valable 7 jours).</p></div><button data-am-close type="button" aria-label="Fermer">×</button></header>'+
        '<div class="ac-mail-grid"><form class="ac-mail-form" data-mail-form>'+
        '<p class="ac-vars">Variables : <code>{boucherie}</code> <code>{contact}</code> <code>{mois}</code></p>'+
        '<label>Objet de l’e-mail<input name="subject" maxlength="200" value="'+esc(t.subject||'')+'"></label>'+
        '<label>Message d’introduction<textarea name="intro" rows="5" maxlength="2000">'+esc(t.intro||'')+'</textarea></label>'+
        '<label>Texte du bouton<input name="cta_label" maxlength="60" value="'+esc(t.cta_label||'')+'"></label>'+
        '<label>Message de fin<textarea name="closing" rows="3" maxlength="1000">'+esc(t.closing||'')+'</textarea></label>'+
        '<label class="ac-check"><input type="checkbox" name="save_default"> Enregistrer ces textes comme modèle pour les prochains envois</label>'+
        '<button type="button" class="am-link" data-reset-texts>Rétablir le texte par défaut</button>'+
        '<p class="ac-note">Les chiffres, la comparaison avec le mois précédent et « Ce qu’il faut améliorer » sont ajoutés automatiquement depuis le rapport.</p>'+
        '</form><div class="ac-mail-preview"><div class="ac-mail-subject"><small>Objet</small><b data-preview-subject>'+esc(p.subject)+'</b></div><iframe class="ac-preview" title="Aperçu de l’e-mail" sandbox></iframe></div></div>'+
        '<p class="ac-error" data-ac-error hidden></p><footer><button data-am-cancel type="button">Annuler</button><button class="ad-btn" data-confirm-send>✉ Envoyer le rapport</button></footer></div>');
      var f=o.querySelector('[data-mail-form]'),frame=o.querySelector('iframe'),timer=null,seq=0;
      frame.srcdoc=p.html;
      function texts(){return{subject:f.elements.subject.value,intro:f.elements.intro.value,cta_label:f.elements.cta_label.value,closing:f.elements.closing.value}}
      async function refresh(){var my=++seq;try{var r=await call(Object.assign({preview:true,texts:texts()},payload));if(my!==seq)return;frame.srcdoc=r.html;o.querySelector('[data-preview-subject]').textContent=r.subject}catch(x){o.querySelector('[data-preview-subject]').textContent='Aperçu indisponible : '+x.message}}
      f.addEventListener('input',function(e){if(e.target.name==='save_default')return;clearTimeout(timer);timer=setTimeout(refresh,600)});
      o.querySelector('[data-reset-texts]').onclick=function(){['subject','intro','cta_label','closing'].forEach(function(k){if(d[k]!=null)f.elements[k].value=d[k]});refresh()};
      o.querySelector('[data-confirm-send]').onclick=async function(){var b=this,err=o.querySelector('[data-ac-error]');err.hidden=true;busy(b,'Envoi…');try{var r=await call(Object.assign({texts:texts(),save_default:f.elements.save_default.checked},payload));o.remove();ctx().note('Rapport envoyé à '+r.to+(f.elements.save_default.checked?' · modèle enregistré':'')+'.')}catch(x){err.textContent=x.message;err.hidden=false;busy(b)}};
    }catch(x){busy(btn);ctx().note(x.message,true)}
  }

  // Inject the report button into the Analytics module header when it renders
  new MutationObserver(function(){
    var head=document.querySelector('.am-head');if(!head||head.querySelector('[data-send-report]')||!document.querySelector('[data-an-client]'))return;
    var b=document.createElement('button');b.type='button';b.className='ad-btn ac-report-btn';b.dataset.sendReport='';b.textContent='✉ Envoyer le rapport par e-mail';
    var goal=head.querySelector('[data-new-goal]');if(goal)goal.insertAdjacentElement('beforebegin',b);else head.appendChild(b);
  }).observe(document.body,{childList:true,subtree:true});

  document.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||b.disabled||!ctx())return;
    if('addClient' in b.dataset){e.preventDefault();addClient()}
    else if(b.dataset.sendCustom){e.preventDefault();e.stopPropagation();sendCustom(b)}
    else if(b.dataset.editLogo){e.preventDefault();e.stopPropagation();editLogo(b)}
    else if(b.dataset.openDashboard){e.preventDefault();e.stopPropagation();openDashboard(b)}
    else if(b.dataset.sendAccess){e.preventDefault();e.stopPropagation();sendAccess(b)}
    else if(b.dataset.deleteClient){e.preventDefault();e.stopPropagation();deleteClient(b)}
    else if('sendReport' in b.dataset){e.preventDefault();e.stopPropagation();sendReport(b)}
  },true);
})();
