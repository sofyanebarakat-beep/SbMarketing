/* Super admin — content calendar editor (Meta-style preview, media upload, caption) and the "send for approval" e-mail.
   Uses window.SBContentCalendar (preview renderer shared with SB Marketing) and the edge function butcher-admin (send_content). */
(function(){
  'use strict';
  var PLATFORMS=['Instagram','Facebook','TikTok','Google Business','Site internet'];
  var FORMATS=[['post','Post'],['carousel','Carrousel'],['reel','Reel'],['story','Story'],['promotion','Promotion'],['article','Article de site'],['google_business','Google Business']];
  var STATUS={draft:'Brouillon',preparing:'En préparation',awaiting_approval:'En attente de validation',changes_requested:'Modification demandée',approved:'Validé',rejected:'Refusé',scheduled:'Programmé',published:'Publié'};
  var LABELS={likes:'J’aime',likesPlaceholder:'',comments:'commentaires',like:'J’aime',comment:'Commenter',share:'Partager',place:''};
  function ctx(){return window.ButcherAdminContext}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function pad(n){return String(n).padStart(2,'0')}
  function localDate(iso){if(!iso)return'';var d=new Date(iso);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function localTime(iso){if(!iso)return'';var d=new Date(iso);return pad(d.getHours())+':'+pad(d.getMinutes())}
  function toIso(date,time){if(!date)return null;var d=new Date(date+'T'+(time||'10:00')+':00');return isNaN(d)?null:d.toISOString()} // local time → UTC (fixes the 1-hour shift)
  async function q(p){var r=await p;if(r.error)throw r.error;return r.data}
  function overlay(html){var o=document.createElement('div');o.className='am-overlay';o.innerHTML=html;document.body.appendChild(o);o.addEventListener('mousedown',function(e){o._down=e.target});o.addEventListener('click',function(e){if((e.target===o&&o._down===o)||e.target.closest('[data-am-close],[data-am-cancel]'))close(o)});return o}
  function close(o){if(o._dirty&&!confirm('Fermer sans enregistrer les modifications ?'))return;o.remove()}
  async function call(payload){var r=await ctx().db.functions.invoke('butcher-admin',{body:payload});if(r.error){var m=r.error.message;try{m=(await r.error.context.json()).error||m}catch(e){}throw new Error(m)}if(r.data&&r.data.error)throw new Error(r.data.error);return r.data}

  /* ---------------- Editor ---------------- */
  function open(item,opts){
    opts=opts||{};item=item||{};var isNew=!item.id,butcherId=item.butcher_id||opts.butcherId,shop=(ctx().shops[butcherId]||{}).business_name||'Votre boucherie';
    var st={media:(item.media||[]).slice(),network:'instagram',index:0,uploading:0};
    var platforms=item.platforms&&item.platforms.length?item.platforms:(item.platform?String(item.platform).split(/\s*,\s*/):['Instagram','Facebook']);
    var o=overlay('<form class="am-dialog ce-dialog" data-ce-form novalidate><header><div><small>Calendrier de contenu · '+esc(shop)+'</small><h2>'+(isNew?'Nouveau contenu':'Modifier le contenu')+'</h2></div>'+(item.status?'<span class="ce-status st-'+esc(item.status)+'">'+esc(STATUS[item.status]||item.status)+'</span>':'')+'<button data-am-close type="button" aria-label="Fermer">×</button></header>'+
      '<div class="ce-grid"><div class="ce-fields">'+
        '<label>Titre <small>(interne, ex. « Promo côte de bœuf week-end »)</small><input name="title" required minlength="2" maxlength="180" value="'+esc(item.title||'')+'"></label>'+
        '<div class="ce-row"><label>Date de publication<input name="date" type="date" value="'+esc(localDate(item.publish_at)||opts.presetDate||'')+'"></label><label>Heure<input name="time" type="time" value="'+esc(localTime(item.publish_at)||'18:00')+'"></label><label>Format<select name="content_type">'+FORMATS.map(function(f){return'<option value="'+f[0]+'"'+((item.content_type||'post')===f[0]?' selected':'')+'>'+f[1]+'</option>'}).join('')+'</select></label></div>'+
        '<fieldset class="ce-platforms"><legend>Plateformes</legend>'+PLATFORMS.map(function(p){return'<label><input type="checkbox" name="platforms" value="'+esc(p)+'"'+(platforms.indexOf(p)>-1?' checked':'')+'> '+esc(p)+'</label>'}).join('')+'</fieldset>'+
        '<div class="ce-media"><div class="ce-drop" data-ce-drop><input type="file" name="files" multiple accept="image/*,video/*" hidden><b>Glissez vos photos ou vidéos ici</b><span>ou <button type="button" class="am-link" data-ce-pick>choisissez des fichiers</button> · JPG, PNG, MP4, MOV · 50 Mo max.</span></div><div class="ce-strip" data-ce-strip></div><p class="ce-upload" data-ce-upload hidden></p></div>'+
        '<label>Légende <small data-ce-count></small><textarea name="caption" rows="6" maxlength="2200" placeholder="Ce week-end, profitez de notre côte de bœuf maturée 30 jours…">'+esc(item.caption||'')+'</textarea></label>'+
        '<div class="ce-row ce-row-2"><label>Hashtags<input name="hashtags" value="'+esc(item.hashtags||'')+'" placeholder="#boucherie #lemans #halal"></label><label>Appel à l’action<input name="cta" value="'+esc(item.cta||'')+'" placeholder="Commandez au 02 43 00 00 00"></label></div>'+
        '<details class="ce-more"'+(item.client_notes||item._notes?' open':'')+'><summary>Notes et options</summary>'+
          '<label>Message pour le client <small>(visible par le client)</small><textarea name="client_notes" rows="2">'+esc(item.client_notes||'')+'</textarea></label>'+
          '<label>Notes internes <small>(jamais visibles par le client)</small><textarea name="internal" rows="2" data-ce-internal></textarea></label>'+
          '<div class="ce-row ce-row-2"><label>Statut<select name="status">'+Object.keys(STATUS).map(function(k){return'<option value="'+k+'"'+((item.status||'draft')===k?' selected':'')+'>'+STATUS[k]+'</option>'}).join('')+'</select></label><label>Lien de la publication <small>(une fois publiée)</small><input name="publication_url" type="url" value="'+esc(item.publication_url||'')+'"></label></div>'+
        '</details>'+
        (isNew?'':'<section class="ce-thread"><h3>Échanges avec le client</h3><div data-ce-thread><p class="ce-muted">Chargement…</p></div><div class="ce-reply"><textarea rows="2" data-ce-reply placeholder="Répondre au client…"></textarea><button type="button" class="ad-btn" data-ce-send-reply>Envoyer</button></div></section>')+
      '</div><aside class="ce-preview"><div class="ce-tabs" data-ce-tabs></div><div class="ce-phone" data-ce-pv></div><p class="ce-muted">Aperçu indicatif, tel que vos abonnés le verront.</p></aside></div>'+
      '<p class="ac-error" data-ce-error hidden></p><footer class="ce-foot">'+(isNew?'':'<button type="button" class="ce-danger" data-ce-delete>Supprimer</button><button type="button" data-ce-duplicate>Dupliquer</button>')+'<span class="ce-spacer"></span><button type="button" data-am-cancel>Annuler</button><button type="submit" data-ce-save>Enregistrer le brouillon</button><button type="submit" class="ad-btn" data-ce-save-send>Enregistrer et envoyer au client ✉</button></footer></form>');
    var f=o.querySelector('[data-ce-form]'),fileInput=f.elements.files;
    if(!isNew)loadNotes(item.id,f);
    function data(){var plats=[].slice.call(f.querySelectorAll('[name=platforms]:checked')).map(function(c){return c.value});return{title:f.elements.title.value.trim(),date:f.elements.date.value,time:f.elements.time.value,content_type:f.elements.content_type.value,platforms:plats,caption:f.elements.caption.value,hashtags:f.elements.hashtags.value.trim(),cta:f.elements.cta.value.trim()}}
    function renderStrip(){var s=f.querySelector('[data-ce-strip]');s.innerHTML=st.media.map(function(m,i){var vid=String(m.type||'').indexOf('video')===0;return'<div class="ce-thumb'+(i===0?' is-cover':'')+'">'+(vid?'<video src="'+esc(m.url)+'#t=0.5" muted playsinline preload="metadata"></video>':'<img src="'+esc(m.url)+'" alt="">')+(i===0?'<em>Couverture</em>':'')+'<div><button type="button" data-ce-left="'+i+'" aria-label="Déplacer à gauche"'+(i===0?' disabled':'')+'>‹</button><button type="button" data-ce-remove="'+i+'" aria-label="Retirer">×</button><button type="button" data-ce-right="'+i+'" aria-label="Déplacer à droite"'+(i===st.media.length-1?' disabled':'')+'>›</button></div></div>'}).join('');s.hidden=!st.media.length}
    function renderPreview(){
      var d=data(),V=window.SBContentCalendar,box=f.querySelector('[data-ce-pv]'),tabs=f.querySelector('[data-ce-tabs]');
      var cap=d.caption+(d.hashtags?'\n\n'+d.hashtags:'')+(d.cta?'\n'+d.cta:'');
      var pvItem={id:item.id||'new',caption:cap,media:st.media.map(function(m){return{url:m.url,type:String(m.type||'').indexOf('video')===0?'video':'image'}}),date:d.date,time:d.time,platforms:d.platforms,format:d.content_type==='reel'||d.content_type==='story'?d.content_type:'',topic:d.title};
      var nets=V?V.previewNetworks(pvItem):['instagram'];if(nets.indexOf(st.network)<0)st.network=nets[0];
      var names={instagram:'Instagram',facebook:'Facebook',story:'Story / Reel'};
      tabs.innerHTML=nets.map(function(n){return'<button type="button" data-ce-net="'+n+'" aria-pressed="'+(n===st.network)+'">'+names[n]+'</button>'}).join('');
      box.innerHTML=V?V.previewHtml(pvItem,{network:st.network,index:st.index,name:shop,logo:(ctx().shops[butcherId]||{}).logo_url||'',locale:'fr-FR',labels:LABELS}):'';
      var len=d.caption.length,c=f.querySelector('[data-ce-count]');c.textContent=len+' / 2 200 caractères';c.className=len>2000?'is-warn':'';
    }
    async function addFiles(fileList){var files=[].slice.call(fileList||[]); // copy: the input is cleared right after, which empties a live FileList
      var err=f.querySelector('[data-ce-error]'),up=f.querySelector('[data-ce-upload]');err.hidden=true;
      for(var i=0;i<files.length;i++){var file=files[i],ftype=file.type||(/\.(mp4|m4v)$/i.test(file.name)?'video/mp4':/\.mov$/i.test(file.name)?'video/quicktime':/\.webm$/i.test(file.name)?'video/webm':/\.(jpe?g)$/i.test(file.name)?'image/jpeg':/\.png$/i.test(file.name)?'image/png':/\.heic$/i.test(file.name)?'image/heic':'');
        if(!/^(image|video)\//.test(ftype)){err.textContent='« '+file.name+' » n’est pas une image ni une vidéo.';err.hidden=false;continue}
        if(file.size>50*1024*1024){err.textContent='« '+file.name+' » dépasse 50 Mo. Compressez la vidéo (ex. export 1080p) puis réessayez.';err.hidden=false;continue}
        st.uploading++;up.hidden=false;up.textContent='Envoi de '+st.uploading+' fichier(s)…';
        try{var path=butcherId+'/content/'+Date.now()+'-'+i+'-'+file.name.replace(/[^a-z0-9._-]/gi,'-');var r=await ctx().db.storage.from('butcher-media').upload(path,file,{upsert:false,contentType:ftype});if(r.error)throw r.error;if(ftype.indexOf('video')===0&&f.elements.content_type.value==='post'&&!st.media.length)f.elements.content_type.value='reel';st.media.push({name:file.name,url:ctx().db.storage.from('butcher-media').getPublicUrl(path).data.publicUrl,type:ftype,size:file.size});o._dirty=true;renderStrip();renderPreview()}
        catch(x){err.textContent='Échec de l’envoi de « '+file.name+' » : '+x.message;err.hidden=false}
        st.uploading--;up.textContent=st.uploading?'Envoi de '+st.uploading+' fichier(s)…':'';up.hidden=!st.uploading}
    }
    f.addEventListener('input',function(e){if(e.target.name!=='files'){o._dirty=true;renderPreview()}});
    f.addEventListener('change',function(e){if(e.target===fileInput){addFiles(fileInput.files);fileInput.value=''}else renderPreview()});
    var drop=f.querySelector('[data-ce-drop]');
    ['dragenter','dragover'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.add('is-over')})});
    ['dragleave','drop'].forEach(function(t){drop.addEventListener(t,function(e){e.preventDefault();drop.classList.remove('is-over')})});
    drop.addEventListener('drop',function(e){if(e.dataTransfer&&e.dataTransfer.files.length)addFiles(e.dataTransfer.files)});
    f.addEventListener('click',async function(e){
      var b=e.target.closest('button');if(!b)return;
      if('cePick' in b.dataset){fileInput.click();return}
      if(b.dataset.ceNet){st.network=b.dataset.ceNet;st.index=0;renderPreview();return}
      if(b.dataset.pvStep){st.index=Math.max(0,Math.min(st.media.length-1,st.index+Number(b.dataset.pvStep)));renderPreview();return}
      var i;
      if(b.dataset.ceRemove!=null){i=+b.dataset.ceRemove;st.media.splice(i,1);st.index=0;o._dirty=true;renderStrip();renderPreview();return}
      if(b.dataset.ceLeft!=null||b.dataset.ceRight!=null){i=+(b.dataset.ceLeft!=null?b.dataset.ceLeft:b.dataset.ceRight);var j=b.dataset.ceLeft!=null?i-1:i+1;var t=st.media[i];st.media[i]=st.media[j];st.media[j]=t;o._dirty=true;renderStrip();renderPreview();return}
      if('ceDelete' in b.dataset){if(!confirm('Supprimer définitivement ce contenu ? Le client ne le verra plus.'))return;try{await q(ctx().db.from('butcher_content_items').delete().eq('id',item.id).select('id'));o._dirty=false;o.remove();ctx().note('Contenu supprimé.');opts.onSaved&&opts.onSaved()}catch(x){ctx().note('Erreur : '+x.message,true)}return}
      if('ceDuplicate' in b.dataset){o._dirty=false;o.remove();var copy=Object.assign({},item,{id:null,title:(item.title||'')+' (copie)',status:'draft',sent_for_approval_at:null,decided_at:null,publication_url:null,duplicated_from:item.id});delete copy.id;open(copy,opts);return}
      if('ceSendReply' in b.dataset){var ta=f.querySelector('[data-ce-reply]'),text=ta.value.trim();if(!text)return;b.disabled=true;try{await q(ctx().db.from('butcher_content_comments').insert({content_id:item.id,butcher_id:butcherId,author_role:'admin',body:text}));await q(ctx().db.from('butcher_notifications').insert({butcher_id:butcherId,type:'content_comment',title:'Nouveau message sur un contenu',body:item.title,link:'/dashboard/calendrier?contenu='+item.id}));ta.value='';loadThread(item.id,f)}catch(x){ctx().note('Erreur : '+x.message,true)}b.disabled=false;return}
    });
    f.addEventListener('submit',async function(e){
      e.preventDefault();var send=!!(e.submitter&&'ceSaveSend' in e.submitter.dataset),btn=e.submitter,err=f.querySelector('[data-ce-error]'),d=data();err.hidden=true;
      if(d.title.length<2){err.textContent='Donnez un titre au contenu.';err.hidden=false;f.elements.title.focus();return}
      if(!d.platforms.length){err.textContent='Choisissez au moins une plateforme.';err.hidden=false;return}
      if(st.uploading){err.textContent='Patientez, des fichiers sont encore en cours d’envoi.';err.hidden=false;return}
      if(send&&!st.media.length&&!d.caption.trim()){err.textContent='Ajoutez au moins une image ou une légende avant d’envoyer au client.';err.hidden=false;return}
      var label=btn.textContent;btn.disabled=true;btn.textContent='Enregistrement…';
      var p={butcher_id:butcherId,title:d.title,publish_at:toIso(d.date,d.time),platform:d.platforms.join(', '),platforms:d.platforms,content_type:d.content_type,caption:d.caption.trim()||null,hashtags:d.hashtags||null,cta:d.cta||null,media:st.media,client_notes:f.elements.client_notes.value.trim()||null,status:f.elements.status.value,publication_url:f.elements.publication_url.value.trim()||null,client_visible:true,updated_at:new Date().toISOString()};
      if(item.duplicated_from)p.duplicated_from=item.duplicated_from;
      try{
        var saved=item.id?await q(ctx().db.from('butcher_content_items').update(p).eq('id',item.id).select('*')):await q(ctx().db.from('butcher_content_items').insert(p).select('*'));
        var row=saved&&saved[0];if(!row)throw new Error('enregistrement refusé');
        var notes=f.querySelector('[data-ce-internal]').value.trim();
        if(notes||f.querySelector('[data-ce-internal]').dataset.loaded)await q(ctx().db.from('butcher_content_admin_notes').upsert({content_id:row.id,notes:notes||null,updated_at:new Date().toISOString()}));
        o._dirty=false;o.remove();ctx().note(send?'Contenu enregistré.':'Brouillon enregistré.');opts.onSaved&&opts.onSaved(row);
        if(send)sendForApproval(butcherId,[row.id],opts.onSaved);
      }catch(x){err.textContent='Erreur : '+x.message;err.hidden=false;btn.disabled=false;btn.textContent=label}
    });
    renderStrip();renderPreview();if(!isNew)loadThread(item.id,f);f.elements.title.focus();
  }
  async function loadNotes(id,f){try{var r=await q(ctx().db.from('butcher_content_admin_notes').select('notes').eq('content_id',id).maybeSingle());var ta=f.querySelector('[data-ce-internal]');ta.value=(r&&r.notes)||'';ta.dataset.loaded='1';if(r&&r.notes)f.querySelector('.ce-more').open=true}catch(e){}}
  async function loadThread(id,f){var box=f.querySelector('[data-ce-thread]');if(!box)return;try{var list=await q(ctx().db.from('butcher_content_comments').select('*').eq('content_id',id).order('created_at'));box.innerHTML=list.length?list.map(function(c){return'<article class="ce-msg '+esc(c.author_role)+'"><small>'+(c.author_role==='admin'?'SB Marketing':'Client')+' · '+new Date(c.created_at).toLocaleString('fr-FR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'</small><p>'+esc(c.body).replace(/\n/g,'<br>')+'</p></article>'}).join(''):'<p class="ce-muted">Aucun échange pour le moment.</p>'}catch(x){box.innerHTML='<p class="ce-muted">Impossible de charger les échanges.</p>'}}

  /* ---------------- Send for approval ---------------- */
  async function sendForApproval(butcherId,preselected,onDone){
    var all=await q(ctx().db.from('butcher_content_items').select('id,title,publish_at,status,media').eq('butcher_id',butcherId).not('status','in','(published,approved,scheduled)').order('publish_at',{ascending:true,nullsFirst:false}));
    if(!all.length){ctx().note('Aucun contenu à envoyer pour validation.',true);return}
    var chosen={};(preselected&&preselected.length?preselected:all.filter(function(i){return i.status==='draft'||i.status==='preparing'||i.status==='changes_requested'}).map(function(i){return i.id})).forEach(function(id){chosen[id]=true});
    var shop=(ctx().shops[butcherId]||{}).business_name||'';
    var o=overlay('<div class="am-dialog ac-mail"><header><div><small>Validation client · '+esc(shop)+'</small><h2>Envoyer pour validation</h2><p class="ac-to" data-ce-to>Le client reçoit un e-mail avec un bouton qui ouvre directement son calendrier de contenu, sans mot de passe (lien valable 7 jours).</p></div><button data-am-close type="button" aria-label="Fermer">×</button></header>'+
      '<div class="ac-mail-grid"><form class="ac-mail-form" data-mail-form><fieldset class="ce-pick"><legend>Contenus à envoyer</legend>'+all.map(function(i){var img=(i.media||[]).filter(function(m){return m&&m.url})[0],vid=img&&(String(img.type||'').indexOf('video')===0||/\.(mp4|mov|webm|m4v)(\?|$)/i.test(img.url));return'<label><input type="checkbox" name="ids" value="'+i.id+'"'+(chosen[i.id]?' checked':'')+'>'+(img?(vid?'<span class="cal-vthumb"><video src="'+esc(img.url)+'#t=0.5" muted playsinline preload="metadata"></video><i aria-hidden="true">▶</i></span>':'<img src="'+esc(img.url)+'" alt="">'):'<span class="ce-noimg"></span>')+'<span><b>'+esc(i.title)+'</b><small>'+(i.publish_at?new Date(i.publish_at).toLocaleString('fr-FR',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Sans date')+' · '+esc(STATUS[i.status]||i.status)+'</small></span></label>'}).join('')+'</fieldset>'+
      '<p class="ac-vars">Variables : <code>{boucherie}</code> <code>{contact}</code> <code>{mois}</code></p>'+
      '<label>Objet de l’e-mail<input name="subject" maxlength="200"></label><label>Message<textarea name="intro" rows="4" maxlength="2000"></textarea></label><label>Texte du bouton<input name="cta_label" maxlength="60"></label><label>Message de fin<textarea name="closing" rows="2" maxlength="1000"></textarea></label>'+
      '<label class="ac-check"><input type="checkbox" name="save_default"> Enregistrer ces textes comme modèle</label><button type="button" class="am-link" data-reset-texts>Rétablir le texte par défaut</button></form>'+
      '<div class="ac-mail-preview"><div class="ac-mail-subject"><small>Objet</small><b data-preview-subject>…</b></div><iframe class="ac-preview" title="Aperçu de l’e-mail" sandbox></iframe></div></div>'+
      '<p class="ac-error" data-ac-error hidden></p><footer><button data-am-cancel type="button">Annuler</button><button class="ad-btn" data-confirm-send>✉ Envoyer au client</button></footer></div>');
    var f=o.querySelector('[data-mail-form]'),frame=o.querySelector('iframe'),timer=null,seq=0,defaults={},err=o.querySelector('[data-ac-error]');
    function ids(){return[].slice.call(f.querySelectorAll('[name=ids]:checked')).map(function(c){return c.value})}
    function texts(){return{subject:f.elements.subject.value,intro:f.elements.intro.value,cta_label:f.elements.cta_label.value,closing:f.elements.closing.value}}
    async function refresh(first){var my=++seq,list=ids();o.querySelector('[data-confirm-send]').textContent='✉ Envoyer '+(list.length>1?list.length+' contenus':'au client');if(!list.length){o.querySelector('[data-preview-subject]').textContent='Choisissez au moins un contenu';return}
      try{var r=await call(Object.assign({action:'send_content',butcher_id:butcherId,content_ids:list,preview:true},first?{}:{texts:texts()}));if(my!==seq)return;
        if(first){defaults=r.defaults||{};['subject','intro','cta_label','closing'].forEach(function(k){f.elements[k].value=(r.texts||{})[k]||''});o.querySelector('[data-ce-to]').insertAdjacentHTML('afterbegin','Destinataire : <b>'+esc(r.to)+'</b> · ')}
        frame.srcdoc=r.html;o.querySelector('[data-preview-subject]').textContent=r.subject}
      catch(x){o.querySelector('[data-preview-subject]').textContent='Aperçu indisponible : '+x.message}}
    f.addEventListener('input',function(e){if(e.target.name==='save_default')return;clearTimeout(timer);timer=setTimeout(refresh,500)});
    f.addEventListener('change',function(e){if(e.target.name==='ids')refresh()});
    o.querySelector('[data-reset-texts]').onclick=function(){['subject','intro','cta_label','closing'].forEach(function(k){if(defaults[k]!=null)f.elements[k].value=defaults[k]});refresh()};
    o.querySelector('[data-confirm-send]').onclick=async function(){var b=this,list=ids();err.hidden=true;if(!list.length){err.textContent='Choisissez au moins un contenu.';err.hidden=false;return}var label=b.textContent;b.disabled=true;b.textContent='Envoi…';
      try{var r=await call({action:'send_content',butcher_id:butcherId,content_ids:list,texts:texts(),save_default:f.elements.save_default.checked});o.remove();ctx().note(r.count+' contenu(s) envoyé(s) pour validation à '+r.to+'.');onDone&&onDone()}
      catch(x){err.textContent=x.message;err.hidden=false;b.disabled=false;b.textContent=label}};
    refresh(true);
  }

  window.AdminContentEditor={open:open,sendForApproval:sendForApproval,STATUS:STATUS};
})();
