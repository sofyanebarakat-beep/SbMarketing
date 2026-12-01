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
  function overlay(html){var o=document.createElement('div');o.className='am-overlay';o.innerHTML=html;document.body.appendChild(o);o.addEventListener('click',function(e){if(e.target===o||e.target.closest('[data-am-close]'))o.remove()});return o}
  function busy(btn,text){btn.dataset.label=btn.dataset.label||btn.textContent;btn.disabled=!!text;btn.textContent=text||btn.dataset.label}

  function addClient(){
    var o=overlay('<form class="am-dialog" data-add-client-form><header><div><small>Nouveau client</small><h2>Ajouter une boucherie</h2></div><button data-am-close type="button" aria-label="Fermer">×</button></header>'+
      '<div class="am-form-row"><label>Nom de la boucherie *<input name="business_name" required minlength="2" maxlength="120"></label><label>E-mail du client *<input name="email" type="email" required autocomplete="off"></label><label>Nom du contact<input name="contact_name" maxlength="120" placeholder="Ex. Karim"></label></div>'+
      '<div class="am-form-row"><label>Téléphone<input name="phone" type="tel" maxlength="40"></label><label>Catégorie<select name="category"><option>Boucherie traditionnelle</option><option>Boucherie halal</option><option>Charcuterie</option><option>Volailles</option></select></label><label>Site internet<input name="website" placeholder="www.exemple.fr" maxlength="300"></label></div>'+
      '<div class="am-form-row"><label>Adresse<input name="address" maxlength="200"></label><label>Code postal<input name="postal_code" maxlength="10"></label><label>Ville<input name="city" maxlength="100"></label></div>'+
      '<label>Description<textarea name="description" rows="3" maxlength="2000"></textarea></label>'+
      '<label class="ac-check"><input type="checkbox" name="send_email" checked> Envoyer l’e-mail de bienvenue avec un lien d’accès direct (valable 7 jours)</label>'+
      '<p class="ac-error" data-ac-error hidden></p><footer><button data-am-close type="button">Annuler</button><button class="ad-btn" type="submit">Créer le compte</button></footer></form>');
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
    try{var r=await call({action:'send_access',butcher_id:id});ctx().note('Lien d’accès envoyé à '+r.to+'.');busy(btn);btn.textContent='✓ Envoyé'}
    catch(x){ctx().note('Erreur : '+x.message,true);busy(btn)}
  }

  async function sendReport(btn){
    var client=document.querySelector('[data-an-client]'),month=document.querySelector('[data-an-month]');
    if(!client||!client.value||!month||!month.value){ctx().note('Choisissez une boucherie et un mois.',true);return}
    var payload={action:'send_report',butcher_id:client.value,month:month.value+'-01'};
    busy(btn,'Préparation…');
    try{
      var p=await call(Object.assign({preview:true},payload));busy(btn);
      var o=overlay('<div class="am-dialog am-dialog-wide"><header><div><small>Rapport mensuel · aperçu</small><h2>'+esc(p.subject)+'</h2><p class="ac-to">Destinataire : <b>'+esc(p.to)+'</b> — le bouton du mail ouvrira directement son tableau de bord Analytics, sans mot de passe (lien valable 7 jours).</p></div><button data-am-close type="button" aria-label="Fermer">×</button></header><iframe class="ac-preview" title="Aperçu de l’e-mail" sandbox></iframe><p class="ac-error" data-ac-error hidden></p><footer><button data-am-close type="button">Annuler</button><button class="ad-btn" data-confirm-send>✉ Envoyer le rapport</button></footer></div>');
      o.querySelector('iframe').srcdoc=p.html;
      o.querySelector('[data-confirm-send]').onclick=async function(){var b=this,err=o.querySelector('[data-ac-error]');busy(b,'Envoi…');try{var r=await call(payload);o.remove();ctx().note('Rapport envoyé à '+r.to+'.')}catch(x){err.textContent=x.message;err.hidden=false;busy(b)}};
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
    else if(b.dataset.sendAccess){e.preventDefault();e.stopPropagation();sendAccess(b)}
    else if('sendReport' in b.dataset){e.preventDefault();e.stopPropagation();sendReport(b)}
  },true);
})();
