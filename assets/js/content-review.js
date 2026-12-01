/* Client dashboard — review a post prepared by SB Marketing: Meta-style preview, approve / ask for changes / reject, comments. */
(function(){
  'use strict';
  var STATUS={awaiting_approval:'À valider',changes_requested:'Modification demandée',approved:'Validé',rejected:'Refusé',scheduled:'Programmé',published:'Publié'};
  var FORMAT={post:'Post',carousel:'Carrousel',reel:'Reel',story:'Story',promotion:'Promotion',article:'Article',email:'E-mail',google_business:'Google Business'};
  var LABELS={likes:'J’aime',likesPlaceholder:'',comments:'commentaires',like:'J’aime',comment:'Commenter',share:'Partager',place:''};
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function when(iso){if(!iso)return'Date à définir';var d=new Date(iso);return d.toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'})+' à '+d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}
  function pad(n){return String(n).padStart(2,'0')}
  function pvItem(x){var d=x.publish_at?new Date(x.publish_at):null;return{id:x.id,caption:(x.caption||'')+(x.hashtags?'\n\n'+x.hashtags:'')+(x.cta?'\n'+x.cta:''),media:(x.media||[]).map(function(m){return{url:m.url,type:String(m.type||'').indexOf('video')===0?'video':'image'}}),date:d?d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()):'',time:d?pad(d.getHours())+':'+pad(d.getMinutes()):'',platforms:x.platforms&&x.platforms.length?x.platforms:String(x.platform||'').split(/\s*,\s*/),format:x.content_type==='reel'||x.content_type==='story'?x.content_type:'',topic:x.title}}

  function open(x,o){
    var db=o.db,session=o.session,V=window.SBContentCalendar,st={network:null,index:0},canDecide=['awaiting_approval','changes_requested','rejected','approved'].indexOf(x.status)>-1;
    var el=document.createElement('div');el.className='ops-overlay cr-overlay';
    el.innerHTML='<div class="ops-dialog cr-dialog" role="dialog" aria-modal="true" aria-labelledby="cr-title"><header><div><small>'+esc(when(x.publish_at))+' · '+esc((x.platforms||[x.platform]).filter(Boolean).join(', '))+' · '+esc(FORMAT[x.content_type]||x.content_type)+'</small><h2 id="cr-title">'+esc(x.title)+'</h2></div><span class="cr-status st-'+esc(x.status)+'">'+esc(STATUS[x.status]||x.status)+'</span><button type="button" data-close aria-label="Fermer">×</button></header>'+
      '<div class="cr-grid"><div class="cr-left"><div class="cr-tabs" data-tabs></div><div class="cr-phone" data-pv></div></div>'+
      '<div class="cr-right">'+(x.client_notes&&x.status==='awaiting_approval'?'<div class="cr-note"><small>Message de SB Marketing</small><p>'+esc(x.client_notes)+'</p></div>':'')+
        (canDecide?'<section class="cr-decide" data-decide><h3>'+(x.status==='awaiting_approval'?'Votre décision':'Changer d’avis ?')+'</h3>'+
          '<div class="cr-choices"><button type="button" class="cr-approve" data-choice="approved">✓ Valider</button><button type="button" class="cr-changes" data-choice="changes_requested">✎ Demander une modification</button><button type="button" class="cr-reject" data-choice="rejected">✕ Refuser</button></div>'+
          '<form class="cr-form" data-form hidden><label data-label></label><textarea rows="4" maxlength="3000" data-text></textarea><div class="cr-form-actions"><button type="button" data-cancel>Annuler</button><button type="submit" class="ops-primary" data-submit></button></div></form><p class="cr-error" data-error hidden></p></section>':'')+
        '<section class="cr-thread"><h3>Échanges</h3><div data-thread><p class="cr-muted">Chargement…</p></div><form class="cr-reply" data-reply><textarea rows="2" required placeholder="Écrire un message à SB Marketing…"></textarea><button class="ops-primary" type="submit">Envoyer</button></form></section>'+
      '</div></div></div>';
    document.body.appendChild(el);
    var dialog=el.querySelector('.cr-dialog'),form=el.querySelector('[data-form]'),choice=null;
    function renderPv(){var it=pvItem(x),nets=V?V.previewNetworks(it):['instagram'];if(!st.network||nets.indexOf(st.network)<0)st.network=nets[0];var names={instagram:'Instagram',facebook:'Facebook',story:'Story / Reel'};
      el.querySelector('[data-tabs]').innerHTML=nets.length>1?nets.map(function(n){return'<button type="button" data-net="'+n+'" aria-pressed="'+(n===st.network)+'">'+names[n]+'</button>'}).join(''):'';
      el.querySelector('[data-pv]').innerHTML=V?V.previewHtml(it,{network:st.network,index:st.index,name:o.shopName||'',logo:o.shopLogo||'',locale:'fr-FR',labels:LABELS}):'<p>'+esc(x.caption||'')+'</p>'}
    async function loadThread(){var box=el.querySelector('[data-thread]');try{var r=await db.from('butcher_content_comments').select('*').eq('content_id',x.id).order('created_at');if(r.error)throw r.error;box.innerHTML=r.data.length?r.data.map(function(c){return'<article class="cr-msg '+esc(c.author_role)+'"><small>'+(c.author_role==='admin'?'SB Marketing':'Vous')+' · '+new Date(c.created_at).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'</small><p>'+esc(c.body).replace(/\n/g,'<br>')+'</p></article>'}).join(''):'<p class="cr-muted">Aucun message pour le moment.</p>';box.scrollTop=box.scrollHeight}catch(e){box.innerHTML='<p class="cr-muted">Impossible de charger les messages.</p>'}}
    function closeIt(){el.remove();document.removeEventListener('keydown',onKey)}
    function onKey(e){if(e.key==='Escape')closeIt()}
    document.addEventListener('keydown',onKey);
    el.addEventListener('click',async function(e){
      if(e.target===el||e.target.closest('[data-close]')){closeIt();return}
      var b=e.target.closest('button');if(!b)return;
      if(b.dataset.net){st.network=b.dataset.net;st.index=0;renderPv();return}
      if(b.dataset.pvStep){st.index=Math.max(0,Math.min((x.media||[]).length-1,st.index+Number(b.dataset.pvStep)));renderPv();return}
      if(b.dataset.choice){choice=b.dataset.choice;var cfg={approved:['Un commentaire ? (facultatif)','Confirmer la validation',false],changes_requested:['Que faut-il modifier ? (obligatoire)','Envoyer ma demande',true],rejected:['Pourquoi refusez-vous ce contenu ? (facultatif)','Confirmer le refus',false]}[choice];
        el.querySelectorAll('[data-choice]').forEach(function(c){c.setAttribute('aria-pressed',String(c===b))});form.hidden=false;form.querySelector('[data-label]').textContent=cfg[0];var ta=form.querySelector('[data-text]');ta.required=cfg[2];ta.placeholder=choice==='changes_requested'?'Ex. remplacer la photo, changer le prix à 24,90 €/kg…':'';form.querySelector('[data-submit]').textContent=cfg[1];ta.focus();return}
      if('cancel' in b.dataset){form.hidden=true;choice=null;el.querySelectorAll('[data-choice]').forEach(function(c){c.removeAttribute('aria-pressed')})}
    });
    if(form)form.addEventListener('submit',async function(e){e.preventDefault();var ta=form.querySelector('[data-text]'),err=el.querySelector('[data-error]'),btn=form.querySelector('[data-submit]'),text=ta.value.trim();err.hidden=true;
      if(choice==='changes_requested'&&!text){err.textContent='Décrivez la modification souhaitée.';err.hidden=false;return}
      btn.disabled=true;var label=btn.textContent;btn.textContent='Envoi…';
      var r=await db.rpc('respond_to_butcher_content',{p_content:x.id,p_decision:choice,p_comment:text||null});
      if(r.error){err.textContent='Impossible d’enregistrer votre réponse. Réessayez.';err.hidden=false;btn.disabled=false;btn.textContent=label;return}
      x.status=choice;closeIt();o.onDone&&o.onDone(choice)});
    el.querySelector('[data-reply]').addEventListener('submit',async function(e){e.preventDefault();var f=e.currentTarget,ta=f.querySelector('textarea'),btn=f.querySelector('button');btn.disabled=true;var r=await db.from('butcher_content_comments').insert({content_id:x.id,butcher_id:session.user.id,author_id:session.user.id,author_role:'client',body:ta.value.trim()});btn.disabled=false;if(!r.error){ta.value='';loadThread()}});
    renderPv();loadThread();dialog.focus&&dialog.focus();
  }
  window.ContentReview={open:open,STATUS:STATUS,when:when};
})();
