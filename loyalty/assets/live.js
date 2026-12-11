// Live updates, message, congratulation and sound when a customer scans. Shared by the shop dashboard and the admin.
window.LoyaltyLive=(function(){
  'use strict';
  var TABLES=['loyalty_visits','loyalty_memberships','loyalty_rewards','loyalty_programs','loyalty_card_design_requests','loyalty_audit_logs'];
  var PREF='sb_loyalty_sound',on=true,ctx=null,button=null,known=null,timer;
  try{on=localStorage.getItem(PREF)!=='off'}catch(x){}

  function ready(){return!!ctx&&ctx.state==='running'}
  function label(){
    if(!button)return;
    var text=!on?'Son coupé':ready()?'Son activé':'Activer le son';
    button.querySelector('span').textContent=text;button.classList.toggle('is-on',on&&ready());button.setAttribute('aria-label',text);
  }
  // Browsers only allow sound after a first click or key press on the page.
  async function unlock(){
    var Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
    try{if(!ctx){ctx=new Audio();ctx.onstatechange=label}if(ctx.state!=='running')await ctx.resume()}catch(x){}
    label();
  }
  function chime(){
    if(!on||!ready())return;
    [[880,0],[1318.5,.14]].forEach(function(note){
      var at=ctx.currentTime+note[1],osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.frequency.value=note[0];gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.35,at+.015);gain.gain.exponentialRampToValueAtTime(.0001,at+.5);
      osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+.52);
    });
  }
  function soundButton(slot){
    if(!slot)return;
    button=document.createElement('button');button.type='button';button.className='sound-button';
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path class="waves" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg><span></span>';
    button.onclick=async function(){
      on=!(on&&ready());try{localStorage.setItem(PREF,on?'on':'off')}catch(x){}
      if(on){await unlock();chime()}label();
    };
    slot.appendChild(button);label();
    ['pointerdown','keydown'].forEach(function(type){document.addEventListener(type,function(ev){if(on&&!ready()&&!button.contains(ev.target))unlock()})});
  }

  function toast(message,ms){
    var node=document.querySelector('[data-dashboard-toast]');
    if(!node){node=document.createElement('div');node.className='dashboard-toast';node.dataset.dashboardToast='';node.setAttribute('role','status');document.body.appendChild(node)}
    node.textContent=message;node.classList.remove('show');void node.offsetWidth;node.classList.add('show');
    clearTimeout(timer);timer=setTimeout(function(){node.classList.remove('show')},ms||3200);
  }

  function fanfare(){
    if(!on||!ready())return;
    [[784,0],[988,.12],[1175,.24],[1568,.38]].forEach(function(note){
      var at=ctx.currentTime+note[1],osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type='triangle';osc.frequency.value=note[0];gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(.3,at+.02);gain.gain.exponentialRampToValueAtTime(.0001,at+.6);
      osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+.62);
    });
  }
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // SB Marketing brand celebration: navy card, yellow stamp, gold confetti.
  var CSS='.scan-party{position:fixed;inset:0;z-index:1100;pointer-events:none;overflow:hidden}'
    +'.scan-party:before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 30%,rgba(241,202,75,.22),transparent 55%);animation:scanPartyGlow 1.2s ease both}'
    +'.scan-party__card{position:absolute;left:50%;top:84px;width:min(380px,calc(100vw - 32px));padding:28px 24px 22px;border-radius:24px;background:radial-gradient(circle at 100% 0,rgba(241,202,75,.18),transparent 50%),#111827;color:#fff;text-align:center;box-shadow:0 30px 80px rgba(11,18,32,.45),inset 0 1px 0 rgba(255,255,255,.08);pointer-events:auto;z-index:2;transform:translateX(-50%);animation:scanPartyIn .6s cubic-bezier(.2,1.4,.4,1) both;font-family:Inter,system-ui,sans-serif}'
    +'.scan-party.is-leaving .scan-party__card{animation:scanPartyOut .35s ease forwards}'
    +'.scan-party__stamp{position:relative;display:grid;place-items:center;width:84px;height:84px;margin:0 auto 14px;border-radius:50%;background:#F1CA4B;color:#111827;box-shadow:0 0 0 8px rgba(241,202,75,.18),0 14px 30px -10px rgba(241,202,75,.7);animation:scanPartyStamp .8s .15s cubic-bezier(.3,1.6,.5,1) both}'
    +'.scan-party__stamp svg{width:40px;height:40px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    +'.scan-party__stamp b{position:absolute;right:-8px;top:-6px;padding:3px 8px;border-radius:999px;background:#fff;color:#111827;font-size:13px;font-weight:800;box-shadow:0 6px 14px rgba(0,0,0,.25);animation:scanPartyPop .5s .7s cubic-bezier(.3,1.6,.5,1) both}'
    +'.scan-party__stamp:after{content:"";position:absolute;inset:-6px;border:2px solid #F1CA4B;border-radius:50%;opacity:0;animation:scanPartyRing 1.1s .35s ease-out both}'
    +'.scan-party__kicker{margin:0 0 2px;color:#F1CA4B;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}'
    +'.scan-party__card h2{margin:0 0 6px;color:#fff;font-size:26px;font-weight:800;letter-spacing:-.03em}'
    +'.scan-party__card p{margin:0;color:#D1D5DB;font-size:15px;line-height:1.45}.scan-party__card p strong{color:#fff}'
    +'.scan-party__reward{display:inline-block;margin-top:12px;padding:8px 14px;border-radius:12px;background:#F1CA4B;color:#111827;font-size:15px;font-weight:800}'
    +'.scan-party__dots{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:16px auto 6px;max-width:300px}'
    +'.scan-party__dots i{width:18px;height:18px;border:1.5px dashed rgba(255,255,255,.3);border-radius:50%}'
    +'.scan-party__dots i.on{border:0;background:#F1CA4B}'
    +'.scan-party__dots i.new{animation:scanPartyPop .55s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(.6s + var(--n) * .12s)}'
    +'.scan-party__count{color:#9CA3AF;font-size:13px;font-weight:600}.scan-party__count b{color:#fff}'
    +'.scan-party__close{position:absolute;top:10px;right:12px;border:0;background:none;color:#9CA3AF;font-size:22px;line-height:1;cursor:pointer}'
    +'.scan-party__bit{position:absolute;z-index:1;top:-16px;width:9px;height:14px;border-radius:2px;animation:scanPartyFall linear forwards}'
    +'.scan-party__bit.is-round{width:10px;height:10px;border-radius:50%}'
    +'@keyframes scanPartyIn{from{opacity:0;transform:translate(-50%,-30px) scale(.85)}}@keyframes scanPartyOut{to{opacity:0;transform:translate(-50%,-20px) scale(.95)}}'
    +'@keyframes scanPartyStamp{0%{transform:scale(.2) rotate(-30deg);opacity:0}60%{transform:scale(1.15) rotate(8deg);opacity:1}100%{transform:none}}'
    +'@keyframes scanPartyPop{0%{transform:scale(0)}70%{transform:scale(1.25)}100%{transform:scale(1)}}'
    +'@keyframes scanPartyRing{0%{opacity:.9;transform:scale(.9)}100%{opacity:0;transform:scale(1.6)}}'
    +'@keyframes scanPartyGlow{from{opacity:0}}'
    +'@keyframes scanPartyFall{to{transform:translate3d(var(--x),105vh,0) rotate(var(--r))}}'
    +'@media(prefers-reduced-motion:reduce){.scan-party__card,.scan-party__stamp,.scan-party__stamp b,.scan-party__stamp:after,.scan-party__dots i.new{animation:none}.scan-party__bit{display:none}}';
  var STAR='<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',GIFT='<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/>';
  // Big congratulation when a visit is counted. c: {name, count, required, reward, points}
  function celebrate(c){
    if(!document.getElementById('scan-party-css')){var st=document.createElement('style');st.id='scan-party-css';st.textContent=CSS;document.head.appendChild(st)}
    var old=document.querySelector('.scan-party');if(old)old.remove();
    var won=!!c.reward,pts=Math.max(1,Number(c.points)||1),req=Number(c.required)||0,count=Math.max(0,Number(c.count)||0),node=document.createElement('div');
    var dots=req&&req<=20&&!won?'<div class="scan-party__dots" aria-hidden="true">'+Array.from({length:req},function(_,i){var on=i<count,isNew=on&&i>=count-pts;return'<i class="'+(on?'on':'')+(isNew?' new':'')+'" style="--n:'+(i-(count-pts))+'"></i>'}).join('')+'</div><div class="scan-party__count"><b>'+count+'</b> / '+req+' tampons</div>':'';
    node.className='scan-party'+(won?' is-reward':'');
    node.innerHTML='<div class="scan-party__card" role="status" aria-live="polite"><button class="scan-party__close" type="button" aria-label="Fermer">×</button>'
      +'<div class="scan-party__stamp" aria-hidden="true"><svg viewBox="0 0 24 24">'+(won?GIFT:STAR)+'</svg>'+(won?'':'<b>+'+pts+'</b>')+'</div>'
      +(won?'<p class="scan-party__kicker">Récompense débloquée</p><h2>Félicitations !</h2><p><strong>'+esc(c.name)+'</strong> a gagné</p><span class="scan-party__reward">'+esc(c.reward)+'</span>'
        :'<p class="scan-party__kicker">'+(pts>1?'Double tampon':'Nouveau tampon')+'</p><h2>Bravo '+esc(String(c.name||'').split(' ')[0])+' !</h2><p>'+(pts>1?pts+' tampons ajoutés':'1 tampon ajouté')+' sur la carte de <strong>'+esc(c.name)+'</strong></p>'+dots)
      +'</div>';
    var colors=['#F1CA4B','#FCD05A','#E6BC32','#FFFFFF','#111827','#FDF6DD'];
    for(var i=0;i<(won?100:55);i++){
      var b=document.createElement('i');b.className='scan-party__bit'+(i%3===0?' is-round':'');
      b.style.cssText='left:'+(Math.random()*100)+'%;background:'+colors[i%colors.length]+';animation-duration:'+(1.8+Math.random()*1.8)+'s;animation-delay:'+(Math.random()*.6)+'s;--x:'+(Math.random()*160-80)+'px;--r:'+(Math.random()*720-360)+'deg';
      node.appendChild(b);
    }
    document.body.appendChild(node);
    function close(){if(!node.isConnected)return;node.classList.add('is-leaving');setTimeout(function(){node.remove()},350)}
    node.querySelector('.scan-party__close').onclick=close;setTimeout(close,won?9000:6000);
    if(won)fanfare();else chime();
  }

  // Compares the scans just loaded with the previous ones. scans: [{id,text}], most recent first.
  function announce(scans){
    var fresh=known?scans.filter(function(x){return!known.has(x.id)}):[];
    known=new Set(scans.map(function(x){return x.id}));
    if(!fresh.length)return;
    if(fresh[0].celebrate){celebrate(fresh[0].celebrate);if(fresh.length>1)toast((fresh.length-1)+' autre'+(fresh.length>2?'s':'')+' scan'+(fresh.length>2?'s':'')+' à l’instant',5000);return}
    chime();toast(fresh[0].text+(fresh.length>1?' (+'+(fresh.length-1)+')':''),7000);
  }

  // Calls refresh() after any change. A check every 30 seconds covers a lost connection.
  function watch(db,refresh){
    var wait,busy=false,again=false;
    async function run(){
      if(busy){again=true;return}busy=true;
      try{await refresh()}catch(x){console.warn('Actualisation impossible',x)}
      busy=false;if(again){again=false;soon()}
    }
    function soon(){clearTimeout(wait);wait=setTimeout(run,300)}
    if(db.channel){
      var channel=db.channel('loyalty-live');
      TABLES.forEach(function(table){channel.on('postgres_changes',{event:'*',schema:'public',table:table},soon)});
      channel.subscribe(function(status){if(status==='SUBSCRIBED')soon()});
    }
    setInterval(run,30000);
    document.addEventListener('visibilitychange',function(){if(!document.hidden)soon()});
  }
  return{watch:watch,announce:announce,toast:toast,soundButton:soundButton,celebrate:celebrate};
})();
