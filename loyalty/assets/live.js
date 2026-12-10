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
  var CSS='.scan-party{position:fixed;inset:0;z-index:1100;pointer-events:none;overflow:hidden}'
    +'.scan-party__card{position:absolute;left:50%;top:84px;width:min(380px,calc(100vw - 32px));padding:26px 24px 22px;border-radius:22px;background:#fff;color:#041021;text-align:center;box-shadow:0 30px 80px rgba(4,16,33,.28);pointer-events:auto;z-index:2;transform:translateX(-50%);animation:scanPartyIn .55s cubic-bezier(.2,1.4,.4,1) both}'
    +'.scan-party.is-leaving .scan-party__card{animation:scanPartyOut .35s ease forwards}'
    +'.scan-party__icon{display:grid;place-items:center;width:64px;height:64px;margin:0 auto 12px;border-radius:50%;background:#e9fbe4;font-size:32px;animation:scanPartyPop .7s .2s ease both}'
    +'.scan-party.is-reward .scan-party__icon{background:#fff4cf}'
    +'.scan-party__card h2{margin:0 0 4px;font-size:26px;letter-spacing:-.03em}.scan-party__card p{margin:0;color:#4b5563;font-size:15px;line-height:1.45}.scan-party__card p strong{color:#041021}'
    +'.scan-party__bar{height:10px;margin:16px 0 6px;border-radius:99px;background:#eef0f3;overflow:hidden}.scan-party__bar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#34c759,#8dfb79);transform-origin:left;animation:scanPartyBar 1s .3s ease both}'
    +'.scan-party__count{font-size:13px;font-weight:700;color:#6b7280}'
    +'.scan-party__close{position:absolute;top:10px;right:12px;border:0;background:none;color:#9ca3af;font-size:22px;line-height:1;cursor:pointer}'
    +'.scan-party__bit{position:absolute;z-index:1;top:-16px;width:9px;height:14px;border-radius:2px;animation:scanPartyFall linear forwards}'
    +'@keyframes scanPartyIn{from{opacity:0;transform:translate(-50%,-30px) scale(.85)}}@keyframes scanPartyOut{to{opacity:0;transform:translate(-50%,-20px) scale(.95)}}'
    +'@keyframes scanPartyPop{0%{transform:scale(.3)}60%{transform:scale(1.2)}100%{transform:scale(1)}}@keyframes scanPartyBar{from{transform:scaleX(0)}}'
    +'@keyframes scanPartyFall{to{transform:translate3d(var(--x),105vh,0) rotate(var(--r))}}'
    +'@media(prefers-reduced-motion:reduce){.scan-party__card,.scan-party__icon,.scan-party__bar i{animation:none}.scan-party__bit{display:none}}';
  // Big congratulation when a visit is counted. c: {name, count, required, reward}
  function celebrate(c){
    if(!document.getElementById('scan-party-css')){var st=document.createElement('style');st.id='scan-party-css';st.textContent=CSS;document.head.appendChild(st)}
    var old=document.querySelector('.scan-party');if(old)old.remove();
    var won=!!c.reward,node=document.createElement('div'),pct=c.required?Math.min(100,Math.round(100*c.count/c.required)):0;
    node.className='scan-party'+(won?' is-reward':'');
    node.innerHTML='<div class="scan-party__card" role="status" aria-live="polite"><button class="scan-party__close" type="button" aria-label="Fermer">×</button>'
      +'<div class="scan-party__icon" aria-hidden="true">'+(won?'🎁':'🎉')+'</div>'
      +(won?'<h2>Récompense débloquée !</h2><p><strong>'+esc(c.name)+'</strong> a gagné : '+esc(c.reward)+'</p>'
        :'<h2>Bravo !</h2><p>Nouvelle visite pour <strong>'+esc(c.name)+'</strong></p>'
          +(c.required?'<div class="scan-party__bar"><i style="width:'+pct+'%"></i></div><div class="scan-party__count">'+c.count+' / '+c.required+' visites</div>':''))
      +'</div>';
    var colors=['#fcd05a','#34c759','#ff6b6b','#4f8cff','#b57bff','#ff9f43'];
    for(var i=0;i<(won?90:45);i++){
      var b=document.createElement('i');b.className='scan-party__bit';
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
