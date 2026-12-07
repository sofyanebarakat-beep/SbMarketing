// Live updates, message and sound when a customer scans. Shared by the shop dashboard and the admin.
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

  // Compares the scans just loaded with the previous ones. scans: [{id,text}], most recent first.
  function announce(scans){
    var fresh=known?scans.filter(function(x){return!known.has(x.id)}):[];
    known=new Set(scans.map(function(x){return x.id}));
    if(!fresh.length)return;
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
  return{watch:watch,announce:announce,toast:toast,soundButton:soundButton};
})();
