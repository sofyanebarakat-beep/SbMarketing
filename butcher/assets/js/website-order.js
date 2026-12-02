/* Mon site — 5-step website ordering wizard (no payment yet; choices kept in localStorage) */
(function(){
  'use strict';
  var root=document.querySelector('[data-website]');if(!root)return;
  var KEY='butcher-website-order';
  var PACKS={
    essential:{name:'Essential',price:249,label:'249 €',desc:'Un site professionnel pour votre boucherie, avec toutes les fonctionnalités intégrées.',features:['Site vitrine jusqu’à 5 pages','Carte de fidélité et catalogue','Adapté mobile','Formulaire de contact'],popular:true},
    signature:{name:'Signature',price:499,label:'499 €',desc:'Un site premium avec un design sur mesure et des animations soignées.',features:['Tout Essential inclus','Design personnalisé','Animations et effets','Pages illimitées']}
  };
  var TEMPLATES=[
    {id:'artisans-bouchers',name:'Les Artisans Bouchers',desc:'Site complet pour boucherie : produits, services, équipe, actualités et contact.',img:'https://cdn.prod.website-files.com/6564340f7b64a3bebf176e50/65646491638754771db9fafa_Banner%20Man%20Img.png',url:'/templates/artisans-bouchers/index.html'}
  ];
  var MAINT={none:{name:'Sans maintenance',price:0,label:'Gratuit'},monthly:{name:'Avec maintenance',price:20,label:'20 €/mois'}};
  var STEPS=['Votre site','Formule','Modèle','Maintenance','Récapitulatif'];
  var state=load();
  function load(){try{var s=JSON.parse(localStorage.getItem(KEY));if(s&&typeof s==='object'){s=Object.assign(blank(),s);if(!PACKS[s.pack])s.pack=null;return s}}catch(e){}return blank()}
  function blank(){return{step:1,hasSite:null,url:'',pack:null,template:null,maintenance:null,confirmed:false}}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(state))}catch(e){}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function validUrl(u){return /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test((u||'').trim())}
  function needsTemplate(){return !!state.pack}
  function tpl(id){return TEMPLATES.filter(function(t){return t.id===id})[0]}
  function stepValid(n){
    if(n===1)return state.hasSite==='no'||(state.hasSite==='yes'&&validUrl(state.url));
    if(n===2)return !!state.pack;
    if(n===3)return !needsTemplate()||!!tpl(state.template);
    if(n===4)return !!state.maintenance;
    return true;
  }

  var body=root.querySelector('[data-ws-body]'),stepsEl=root.querySelector('[data-ws-steps]'),prev=root.querySelector('[data-ws-prev]'),next=root.querySelector('[data-ws-next]'),label=root.querySelector('[data-ws-label]'),foot=root.querySelector('[data-ws-foot]');

  function card(attrs,selected,inner,disabled){return '<button type="button" class="ws-option'+(selected?' is-selected':'')+'" '+attrs+(disabled?' disabled':'')+' aria-pressed="'+(selected?'true':'false')+'">'+inner+'<span class="ws-check" aria-hidden="true">✓</span></button>'}

  function viewStep1(){
    return '<h2>Avez-vous déjà un site internet&nbsp;?</h2><p class="ws-lead">Indiquez-nous votre situation pour vous proposer la formule adaptée.</p><div class="ws-grid ws-grid--2">'+
      card('data-has="yes"',state.hasSite==='yes','<span class="ws-ico">🌐</span><b>Oui, j’ai déjà un site</b><small>Je souhaite y intégrer mes outils Butcher.</small>')+
      card('data-has="no"',state.hasSite==='no','<span class="ws-ico">✦</span><b>Non, pas encore</b><small>Je souhaite créer un nouveau site internet.</small>')+
      '</div>'+(state.hasSite==='yes'?'<label class="ws-field">Adresse de votre site<input type="url" inputmode="url" data-ws-url placeholder="https://www.ma-boucherie.fr" value="'+esc(state.url)+'" autocomplete="url"><small data-ws-url-hint'+(state.url&&!validUrl(state.url)?'':' hidden')+'>Veuillez saisir une adresse valide, par exemple www.ma-boucherie.fr</small></label>':'');
  }
  function viewStep2(){
    return '<h2>Choisissez votre formule</h2><p class="ws-lead">Un paiement unique, sans engagement. Vous avez déjà un site ? <a href="/dashboard/integration-gratuite" data-route="integration-gratuite">Intégrez gratuitement votre catalogue.</a></p><div class="ws-grid ws-grid--2">'+Object.keys(PACKS).map(function(k){var p=PACKS[k];
      return card('data-pack="'+k+'"',state.pack===k,(p.popular?'<em class="ws-badge">Populaire</em>':'')+'<b class="ws-pack-name">'+p.name+'</b><strong class="ws-price">'+p.label+'</strong><small>'+p.desc+'</small><ul>'+p.features.map(function(f){return '<li>'+f+'</li>'}).join('')+'</ul>')}).join('')+'</div>';
  }
  function viewStep3(){
    return '<h2>Choisissez votre modèle</h2><p class="ws-lead">Faites défiler la galerie et prévisualisez chaque modèle sur ordinateur et mobile.</p><div class="ws-gallery" tabindex="0" aria-label="Galerie de modèles">'+TEMPLATES.map(function(t){var sel=state.template===t.id;
      return '<article class="ws-tpl'+(sel?' is-selected':'')+'"><div class="ws-tpl-img"><img src="'+t.img+'" alt="" loading="lazy">'+(sel?'<span class="ws-tpl-flag">✓ Sélectionné</span>':'')+'</div><div class="ws-tpl-body"><b>'+t.name+'</b><small>'+t.desc+'</small><div class="ws-tpl-actions"><button type="button" class="ws-btn-ghost" data-preview="'+t.id+'">Aperçu plein écran</button><button type="button" class="ws-btn-red" data-tpl="'+t.id+'">'+(sel?'Choisi':'Choisir')+'</button></div></div></article>'}).join('')+'</div>';
  }
  function viewStep4(){
    return '<h2>Maintenance mensuelle</h2><p class="ws-lead">Gardez votre site à jour et en ligne, sans vous en occuper.</p><div class="ws-grid ws-grid--2">'+
      card('data-maint="none"',state.maintenance==='none','<b class="ws-pack-name">Sans maintenance</b><strong class="ws-price">Gratuit</strong><small>Vous gérez vous-même l’hébergement, le nom de domaine et les mises à jour.</small>')+
      card('data-maint="monthly"',state.maintenance==='monthly','<em class="ws-badge">Recommandé</em><b class="ws-pack-name">Avec maintenance</b><strong class="ws-price">20 €<span>/mois</span></strong><ul><li>Hébergement</li><li>Nom de domaine</li><li>Support technique</li><li>Corrections de bugs</li><li>Accompagnement SEO local</li></ul>')+'</div>';
  }
  function viewStep5(){
    var p=PACKS[state.pack]||{},m=MAINT[state.maintenance]||{},t=tpl(state.template);
    var rows=[['Votre site',state.hasSite==='yes'?'Site existant · '+esc(state.url):'Nouveau site'],['Formule',esc(p.name)+' — '+esc(p.label)],['Modèle',needsTemplate()&&t?esc(t.name):'Non requis'],['Maintenance',esc(m.name)+' — '+esc(m.label)]];
    var total=(p.price||0);
    return '<h2>Récapitulatif</h2><p class="ws-lead">Vérifiez vos choix avant de confirmer.</p><div class="ws-summary"><dl>'+rows.map(function(r,i){return '<div><dt>'+r[0]+'</dt><dd>'+r[1]+'</dd><button type="button" class="ws-edit" data-goto="'+(i+1)+'">Modifier</button></div>'}).join('')+'</dl><div class="ws-total"><span>Total</span><strong>'+(total?total+' €':'Gratuit')+'</strong>'+(m.price?'<small>puis '+m.price+' €/mois pour la maintenance</small>':'<small>Aucun abonnement mensuel</small>')+'</div>'+
      (state.confirmed?'<div class="ws-done" role="status"><b>✓ Commande confirmée</b><p>Votre commande a bien été transmise à notre équipe. Nous vous recontacterons rapidement pour la suite. Aucun paiement n’est demandé pour le moment.</p><button type="button" class="ws-btn-ghost" data-ws-reset>Recommencer</button></div>':'<button type="button" class="ws-btn-red ws-confirm" data-ws-confirm>Confirmer ma commande</button>')+'</div>';
  }

  function render(){
    if(state.step<1||state.step>5)state.step=1;
    stepsEl.innerHTML=STEPS.map(function(s,i){var n=i+1;return '<li class="'+(n===state.step?'active':n<state.step?'done':'')+'"><i>'+(n<state.step?'✓':n)+'</i><span>'+s+'</span></li>'}).join('');
    body.innerHTML='<span class="ws-kicker">Étape '+state.step+' sur 5</span>'+[viewStep1,viewStep2,viewStep3,viewStep4,viewStep5][state.step-1]();
    label.textContent='Étape '+state.step+' sur 5';
    prev.disabled=state.step===1;
    next.hidden=state.step===5;foot.classList.toggle('is-last',state.step===5);
    next.disabled=!stepValid(state.step);
    root.querySelector('[data-ws-progress]').style.width=((state.step-1)/4*100)+'%';
  }
  function go(n){state.step=n;save();render();root.scrollIntoView({block:'start',behavior:'smooth'})}

  body.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||b.disabled)return;
    if(b.dataset.has){state.hasSite=b.dataset.has;state.confirmed=false;save();render();if(state.hasSite==='yes'){var i=body.querySelector('[data-ws-url]');if(i)i.focus()}return}
    if(b.dataset.pack){state.pack=b.dataset.pack;state.confirmed=false;save();render();return}
    if(b.dataset.tpl){state.template=b.dataset.tpl;state.confirmed=false;save();render();return}
    if(b.dataset.preview){openPreview(b.dataset.preview);return}
    if(b.dataset.maint){state.maintenance=b.dataset.maint;state.confirmed=false;save();render();return}
    if(b.dataset.goto){go(+b.dataset.goto);return}
    if('wsConfirm' in b.dataset){submitOrder(b);return}
    if('wsReset' in b.dataset){state=blank();save();render()}
  });
  var db=window.supabase&&window.BUTCHER_SUPABASE?window.supabase.createClient(window.BUTCHER_SUPABASE.url,window.BUTCHER_SUPABASE.key,{auth:{persistSession:true}}):null;
  async function submitOrder(btn){
    var err=body.querySelector('[data-ws-error]');if(err)err.remove();
    function fail(text){btn.disabled=false;btn.textContent='Confirmer ma commande';btn.insertAdjacentHTML('afterend','<p class="ws-error" data-ws-error role="alert">'+text+'</p>')}
    btn.disabled=true;btn.textContent='Envoi en cours…';
    try{
      var s=db&&(await db.auth.getSession()).data.session;
      if(!s){fail('Connectez-vous à votre compte boucherie pour envoyer votre commande. <a href="/auth/">Se connecter</a>');return}
      var r=await db.from('website_orders').insert({butcher_id:s.user.id,has_site:state.hasSite==='yes',site_url:state.hasSite==='yes'?state.url:null,package:state.pack,template:needsTemplate()?state.template:null,maintenance:state.maintenance});
      if(r.error)throw r.error;
      state.confirmed=true;save();render();
    }catch(e){fail('L’envoi a échoué. Veuillez réessayer.')}
  }
  body.addEventListener('input',function(e){if(!e.target.matches('[data-ws-url]'))return;state.url=e.target.value.trim();state.confirmed=false;save();next.disabled=!stepValid(1);var h=body.querySelector('[data-ws-url-hint]');if(h)h.hidden=!state.url||validUrl(state.url)});
  prev.addEventListener('click',function(){if(state.step>1)go(state.step-1)});
  next.addEventListener('click',function(){if(stepValid(state.step)&&state.step<5)go(state.step+1)});

  /* Full-screen template preview (desktop / mobile) */
  var modal=document.querySelector('[data-ws-modal]'),frame=modal.querySelector('iframe'),stage=modal.querySelector('[data-ws-stage]'),current=null,lastFocus=null;
  function setDevice(d){stage.dataset.device=d;modal.querySelectorAll('[data-device]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.device===d?'true':'false')})}
  function openPreview(id){var t=tpl(id);if(!t)return;current=t;lastFocus=document.activeElement;modal.querySelector('[data-ws-modal-title]').textContent='Modèle « '+t.name+' »';frame.removeAttribute('srcdoc');frame.src=t.url;setDevice(innerWidth<700?'mobile':'desktop');modal.hidden=false;document.body.classList.add('ws-modal-open');modal.querySelector('[data-ws-close]').focus()}
  function closePreview(){modal.hidden=true;document.body.classList.remove('ws-modal-open');frame.src='about:blank';if(lastFocus)lastFocus.focus()}
  modal.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;if(b.dataset.device)setDevice(b.dataset.device);else if('wsClose' in b.dataset)closePreview();else if('wsChoose' in b.dataset&&current){state.template=current.id;state.confirmed=false;save();closePreview();render()}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden)closePreview()});

  render();
})();
