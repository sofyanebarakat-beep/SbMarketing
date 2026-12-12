// Public loyalty card, opened by the shop's QR code (/loyalty/card/?token=… or the short link /carte/<shop>).
// Scanning the code counts one visit a day. The address then becomes "&view=1", so reloading
// the page or opening it from a bookmark shows the card without adding a visit.
// The phone keeps a secret member token. On a new phone the card is restored with a code sent by e-mail.
// The customer can also download (GDPR art. 15/20) or delete (art. 17) their data from the card.
(async function(){
  'use strict';
  var cfg=window.SB_SUPABASE,db=window.supabase.createClient(cfg.url,cfg.key),root=document.querySelector('[data-public]');
  var params=new URLSearchParams(location.search),refCode=/^[A-Za-z0-9]{6,12}$/.test(params.get('ref')||'')?params.get('ref'):null,token=params.get('token'),viewOnly=params.get('view')==='1',key='sb_loyalty_member_'+token;
  var locales=(navigator.languages||[navigator.language||'fr']).map(function(l){return String(l).slice(0,2).toLowerCase()});
  var english=(locales.find(function(l){return l==='fr'||l==='en'})||'en')==='en';
  var t=english?{
    page:'My digital loyalty card',kicker:'DIGITAL CARD',card:'My loyalty card',reward:'Your visits earn rewards.',terms:'Show your card on your next visit.',
    create:'Create my card',free:'Free to join, with no app to download.',first:'Full name',namePh:'e.g. Emma Martin',phoneInvalid:'Please check your phone number.',country:'Country',email:'Email',phone:'Phone',optional:'optional',
    consent:'I accept the <a href="/en/politique-de-confidentialite/#carte-fidelite" target="_blank" rel="noopener">privacy policy</a> and the management of my loyalty card.',
    submit:'Create my card for free',have:'Already have a card?',haveLink:'Find it',creating:'Creating…',retry:'Try again',hello:'Hello',welcome:'Welcome',
    bonusPill:function(n){return '<strong>'+n+' free '+(n===1?'stamp':'stamps')+'</strong> when you sign up'},
    bonusGift:function(n){return '<strong>Welcome gift:</strong> '+n+' free '+(n===1?'stamp is':'stamps are')+' already on your card.'},
    find:'Find my card',findText:'Enter the email you signed up with. We will send you a 6-digit code to restore your card on this phone.',sendCode:'Send me a code',sending:'Sending…',
    codeTitle:'Check your inbox',codeText:function(m){return 'If a card exists for <strong>'+m+'</strong>, a 6-digit code is on its way. It is valid for 15 minutes.'},
    code:'6-digit code',verify:'Restore my card',verifying:'Checking…',resend:'Send a new code',resendIn:function(s){return 'New code in '+s+' s'},changeEmail:'Use another email',
    code_invalid:'This code is not correct. Check it and try again.',code_expired:'This code has expired. Ask for a new one.',send_failed:'The email could not be sent. Please try again in a moment.',
    back:'Create a new card',
    email_exists:'A card already exists with this email.',phone_exists:'A card already exists with this phone number: one number, one card.',phone_exists_action:'Find my card',email_exists_action:'Restore it with a code',
    approved:'Your visit has been counted. Thank you!',pending:'Your visit is recorded. It will be counted once the shop confirms it.',
    location_required:'Last step: confirm that you are at the shop to add today’s visit.',too_far:'You seem to be too far from the shop. Scan again when you are there.',location_imprecise:'Your position is not precise enough. Turn on precise location, move closer to the entrance, then try again.',confirm:'Confirm I am at the shop',locating:'Checking…',privacy:'Your position is only used for this check. It is not saved.',denied:'Location is blocked for this site. Allow it in your browser settings, then try again.',noposition:'Your position could not be found. Turn on location on your phone, then try again.',card_limit:'Too many cards were created from this phone today. Use “Find it” below, or ask the shop.',scan_limit:'You have reached today’s scan limit. Your visit is already counted: see you next time!',already_today:'Today’s visit is already on your card. See you soon!',membership_inactive:'Your card is not active. Please ask the shop.',view:'Here is your loyalty card.',
    newsTitle:'News from the shop',
    inbox:function(s){return 'Messages from '+s},msgTitle:'Messages',msgSub:function(s){return 'Offers and news from '+s},referSub:'+1 stamp for you and your friend',pageBack:'Back to my card',inboxEmpty:'No messages yet. The shop’s offers will appear here.',testPush:'Send me a test notification',testSent:'Test sent. It should appear within a few seconds.',testHelp:'Nothing? On Android: Settings › Apps › Chrome › Notifications must be on, and battery saver / Do not disturb off. On iPhone: open the card from its home-screen icon.',testFail:'The test could not be sent. Try again in a minute.',pushTitle:'Get the offers on your phone',pushText:function(s){return 'Turn on notifications to receive offers and news from '+s+'. You can turn them off at any time.'},
    pushEnable:'Turn on notifications',pushEnabling:'Turning on…',pushOn:'Notifications are on',pushOnText:'You will receive this shop’s offers on this phone.',askTitle:function(s){return 'Never miss an offer from '+s},askB1:'Exclusive offers and double stamps',askB2:'A reminder when your reward is ready',askB3:'No spam, turn it off at any time',askBonus:'+1 stamp for turning on notifications',askYes:'Turn on notifications',askLater:'Not now',askNow:'now',askSampleT:'Your reward is waiting',askSampleB:function(r){return r?'Only a few visits left before: '+r:'A new offer is waiting for you on your card.'},iosAskTitle:'Get the offers on your iPhone',iosAskText:'3 quick steps, once only:',iosS1:'Tap <b>Share</b> in Safari (the square with an arrow, at the bottom or in the <b>•••</b> menu)',iosS2:'Choose <b>“Add to Home Screen”</b>, then <b>Add</b>',iosS3:function(n){return 'Open <b>'+n+'</b> from your home screen and tap “Turn on notifications”'},iosOk:'Got it',iosArrow:'Share is down here',pushBonusDone:'Thanks! +1 stamp added to your card',pushOff:'Turn off',
    pushDenied:'Notifications are blocked for this site. Allow them in your browser or phone settings, then reload the card.',pushError:'Notifications could not be turned on. Please try again.',
    iosTitle:'Offers on your iPhone',iosText:'To receive notifications on iPhone, add your card to the home screen first.',iosPrepare:'Add to home screen',
    iosSteps:'Tap <b>Share</b> at the bottom of Safari, then <b>“Add to Home Screen”</b>. Open the card from the new icon and tap “Turn on notifications”.',
    unlocked:'Well done, you have unlocked your reward!',available:'Reward available',availableText:'Show this screen at the till to enjoy it.',reviewTitle:'Enjoyed your visit?',reviewText:'Your feedback helps this business and other customers.',reviewButton:'Leave a Google review',
    stampTitle:function(n){return n>1?'+'+n+' stamps!':'+1 stamp!'},stampKicker:function(n){return n>1?'Double stamp':'Stamp added'},stampText:function(h,r){return h+' / '+r+' on your card'},rewardKicker:'Reward unlocked',rewardTitle:'Congratulations!',tapClose:'Tap to close',
    boost:function(d){return '<strong>Double stamp until '+d+'</strong> Every visit counts twice on your card.'},
    rewardsReady:'Rewards to claim',referTitle:'Invite a friend',referText:'Give a friend 1 stamp. You get 1 too as soon as they make their first visit.',referShare:'Share my link',referCopy:'Copy the link',referCopied:'Link copied',referCount:function(n){return n+' friend'+(n>1?'s':'')+' already joined thanks to you'},referMsg:function(b){return 'Join me at '+b+': here is 1 free stamp on your loyalty card 🎁'},
    referPending:'Your welcome stamp from your friend arrives after your first visit is counted.',referGift:function(n){return '<strong>'+n+' gives you 1 stamp.</strong> It is added after your first visit at the shop.'},referDone:function(n){return 'Thanks to '+n+', you both earned 1 stamp!'},
    recent:'Latest visits',today:'Today',yesterday:'Yesterday',plusOne:'+1 visit',pendingVisit:'Pending',of:'of',visits:function(n){return n===1?'visit':'visits'},left:function(n){return n<=0?'Your next visit unlocks your reward!':'<strong>'+n+'</strong> more '+(n===1?'visit':'visits')+' until your reward'},
    keep:'Saved on this phone. Next time, just scan the shop’s QR code.',newPhone:'New phone? Tap “Find it” on the sign-up screen and we will email you a code.',
    data:'My data & privacy',dataText:'Your card belongs to you. Download everything we keep about it, or delete it at any time.',download:'Download my data',downloading:'Preparing…',downloaded:'Your data has been downloaded.',
    remove:'Delete my card',removeTitle:'Delete your card for good?',removeText:function(n){return 'Your card'+(n?', your <strong>'+n+' '+(n===1?'stamp':'stamps')+'</strong>':'')+' and your rewards will be permanently erased. This cannot be undone.'},removeConfirm:'Yes, delete everything',removing:'Deleting…',cancel:'Cancel',
    deletedTitle:'Your card has been deleted',deletedText:'All your data linked to this card has been erased from our systems.',
    wallet:'Add to Google Wallet',walletView:'View in Google Wallet',walletLoading:'Opening Google Wallet…',walletError:'Google Wallet is temporarily unavailable. Please try again.',walletTitle:'Keep your card ready for every visit',walletBenefits:'Your stamps, rewards and QR code stay together and update automatically.',walletNew:'Your card is ready. Save it now so you can find it instantly.',walletReminder:'Save your card before your next visit so it is always easy to find.',powered:'Powered by',policy:'Privacy',
    incomplete:'This card link is incomplete.',unavailable:'This loyalty card is not available.',offline:'Your card could not be loaded. Check your connection, then try again.',
    invalid_email:'Please check your email address.',first_name_required:'Please enter your name.',failed:'Your card could not be created. Please try again.',card_not_found:'This card no longer exists on this phone.'
  }:{
    page:'Ma carte de fidélité digitale',kicker:'CARTE DIGITALE',card:'Ma fidélité',reward:'Vos visites vous récompensent.',terms:'Présentez votre carte lors de votre prochaine visite.',
    create:'Créer ma carte',free:'Inscription gratuite, sans application à télécharger.',first:'Nom complet',namePh:'Ex. : Emma Martin',phoneInvalid:'Vérifiez votre numéro de téléphone.',country:'Pays',email:'E-mail',phone:'Téléphone',optional:'facultatif',
    consent:'J’accepte la <a href="/politique-de-confidentialite/#carte-fidelite" target="_blank" rel="noopener">politique de confidentialité</a> et la gestion de ma carte de fidélité.',
    submit:'Créer ma carte gratuitement',have:'Vous avez déjà une carte ?',haveLink:'La retrouver',creating:'Création…',retry:'Réessayer',hello:'Bonjour',welcome:'Bienvenue',
    bonusPill:function(n){return '<strong>'+n+' tampon'+(n>1?'s':'')+' offert'+(n>1?'s':'')+'</strong> à l’inscription'},
    bonusGift:function(n){return '<strong>Cadeau de bienvenue :</strong> '+n+' tampon'+(n>1?'s':'')+' offert'+(n>1?'s sont':' est')+' déjà sur votre carte.'},
    find:'Retrouver ma carte',findText:'Saisissez l’e-mail de votre inscription. Nous vous envoyons un code à 6 chiffres pour retrouver votre carte sur ce téléphone.',sendCode:'Recevoir un code',sending:'Envoi…',
    codeTitle:'Consultez vos e-mails',codeText:function(m){return 'Si une carte existe pour <strong>'+m+'</strong>, un code à 6 chiffres vient de vous être envoyé. Il est valable 15 minutes.'},
    code:'Code à 6 chiffres',verify:'Retrouver ma carte',verifying:'Vérification…',resend:'Renvoyer un code',resendIn:function(s){return 'Nouveau code dans '+s+' s'},changeEmail:'Utiliser un autre e-mail',
    code_invalid:'Ce code n’est pas correct. Vérifiez-le et réessayez.',code_expired:'Ce code a expiré. Demandez-en un nouveau.',send_failed:'L’e-mail n’a pas pu être envoyé. Réessayez dans un instant.',
    back:'Créer une nouvelle carte',
    email_exists:'Une carte existe déjà avec cet e-mail.',phone_exists:'Une carte existe déjà avec ce numéro : un numéro, une seule carte.',phone_exists_action:'Retrouver ma carte',email_exists_action:'La retrouver avec un code',
    approved:'Votre visite est comptée. Merci !',pending:'Votre visite est enregistrée. Elle sera comptée après validation par le commerce.',
    location_required:'Dernière étape : confirmez que vous êtes au commerce pour ajouter votre visite du jour.',too_far:'Vous semblez trop loin du commerce. Scannez à nouveau une fois sur place.',location_imprecise:'Votre position n’est pas assez précise. Activez la position exacte, rapprochez-vous de l’entrée, puis réessayez.',confirm:'Confirmer que je suis sur place',locating:'Vérification…',privacy:'Votre position sert uniquement à cette vérification. Elle n’est pas enregistrée.',denied:'La position est bloquée pour ce site. Autorisez-la dans les réglages du navigateur, puis réessayez.',noposition:'Votre position est introuvable. Activez la localisation du téléphone, puis réessayez.',card_limit:'Trop de cartes ont été créées avec ce téléphone aujourd’hui. Utilisez « La retrouver » ci-dessous ou demandez au commerce.',scan_limit:'Vous avez atteint le nombre de scans du jour. Votre visite est déjà comptée : à bientôt !',already_today:'Votre visite du jour est déjà sur votre carte. À bientôt !',membership_inactive:'Votre carte n’est pas active. Demandez au commerce.',view:'Voici votre carte de fidélité.',
    newsTitle:'Les nouvelles du commerce',
    inbox:function(s){return 'Messages de '+s},msgTitle:'Messages',msgSub:function(s){return 'Offres et nouvelles de '+s},referSub:'+1 tampon pour vous et votre ami',pageBack:'Retour à ma carte',inboxEmpty:'Aucun message pour l’instant. Les offres du commerce apparaîtront ici.',testPush:'Recevoir une notification test',testSent:'Test envoyé. Il doit apparaître dans quelques secondes.',testHelp:'Rien reçu ? Sur Android : Réglages › Applications › Chrome › Notifications doit être activé, et l’économie d’énergie / Ne pas déranger désactivés. Sur iPhone : ouvrez la carte depuis son icône sur l’écran d’accueil.',testFail:'Le test n’a pas pu être envoyé. Réessayez dans une minute.',pushTitle:'Recevez les offres sur votre téléphone',pushText:function(s){return 'Activez les notifications pour recevoir les offres et nouveautés de '+s+'. Vous pouvez les couper à tout moment.'},
    pushEnable:'Activer les notifications',pushEnabling:'Activation…',pushOn:'Notifications activées',pushOnText:'Vous recevrez les offres de ce commerce sur ce téléphone.',askTitle:function(s){return 'Ne ratez aucune offre de '+s},askB1:'Offres exclusives et doubles tampons',askB2:'Un rappel quand votre récompense est prête',askB3:'Pas de spam, désactivable à tout moment',askBonus:'+1 tampon offert en activant les notifications',askYes:'Activer les notifications',askLater:'Plus tard',askNow:'maintenant',askSampleT:'Votre récompense vous attend',askSampleB:function(r){return r?'Plus que quelques visites avant : '+r:'Une nouvelle offre vous attend sur votre carte.'},iosAskTitle:'Recevez les offres sur votre iPhone',iosAskText:'3 étapes rapides, une seule fois :',iosS1:'Touchez <b>Partager</b> dans Safari (le carré avec une flèche, en bas ou dans le menu <b>•••</b>)',iosS2:'Choisissez <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>',iosS3:function(n){return 'Ouvrez <b>'+n+'</b> depuis votre écran d’accueil et touchez « Activer les notifications »'},iosOk:'J’ai compris',iosArrow:'Partager est ici',pushBonusDone:'Merci ! +1 tampon ajouté à votre carte',pushOff:'Désactiver',
    pushDenied:'Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur ou du téléphone, puis rechargez la carte.',pushError:'Les notifications n’ont pas pu être activées. Réessayez.',
    iosTitle:'Les offres sur votre iPhone',iosText:'Pour recevoir les notifications sur iPhone, ajoutez d’abord votre carte à l’écran d’accueil.',iosPrepare:'Ajouter à l’écran d’accueil',
    iosSteps:'Touchez <b>Partager</b> en bas de Safari, puis <b>« Sur l’écran d’accueil »</b>. Ouvrez la carte depuis la nouvelle icône et touchez « Activer les notifications ».',
    unlocked:'Bravo, votre récompense est débloquée !',available:'Récompense disponible',availableText:'Présentez cet écran en caisse pour en profiter.',reviewTitle:'Votre visite vous a plu ?',reviewText:'Votre avis aide ce commerce et les prochains clients.',reviewButton:'Donner mon avis sur Google',
    stampTitle:function(n){return n>1?'+'+n+' tampons !':'+1 tampon !'},stampKicker:function(n){return n>1?'Double tampon':'Tampon ajouté'},stampText:function(h,r){return h+' / '+r+' sur votre carte'},rewardKicker:'Récompense débloquée',rewardTitle:'Félicitations !',tapClose:'Touchez pour fermer',
    boost:function(d){return '<strong>Double tampon jusqu’au '+d+'</strong> Chaque visite compte deux fois sur votre carte.'},
    rewardsReady:'Récompenses à récupérer',referTitle:'Parrainez un ami',referText:'Offrez 1 tampon à un ami. Vous en gagnez 1 aussi dès sa première visite.',referShare:'Partager mon lien',referCopy:'Copier le lien',referCopied:'Lien copié',referCount:function(n){return n+' ami'+(n>1?'s':'')+' déjà venu'+(n>1?'s':'')+' grâce à vous'},referMsg:function(b){return 'Rejoins-moi chez '+b+' : voici 1 tampon offert sur ta carte de fidélité 🎁'},
    referPending:'Votre tampon de parrainage arrive dès que votre première visite est validée.',referGift:function(n){return '<strong>'+n+' vous offre 1 tampon.</strong> Il est ajouté après votre première visite en boutique.'},referDone:function(n){return 'Grâce à '+n+', vous gagnez tous les deux 1 tampon !'},
    recent:'Dernières visites',today:'Aujourd’hui',yesterday:'Hier',plusOne:'+1 visite',pendingVisit:'En attente',of:'sur',visits:function(n){return n>1?'visites':'visite'},left:function(n){return n<=0?'Votre prochaine visite débloque votre récompense !':'Encore <strong>'+n+'</strong> '+(n>1?'visites':'visite')+' avant votre récompense'},
    keep:'Enregistrée sur ce téléphone. La prochaine fois, scannez simplement le QR code du commerce.',newPhone:'Nouveau téléphone ? Touchez « La retrouver » sur l’écran d’inscription : nous vous enverrons un code par e-mail.',
    data:'Mes données et confidentialité',dataText:'Votre carte vous appartient. Téléchargez tout ce que nous conservons, ou supprimez-la à tout moment.',download:'Télécharger mes données',downloading:'Préparation…',downloaded:'Vos données ont été téléchargées.',
    remove:'Supprimer ma carte',removeTitle:'Supprimer définitivement votre carte ?',removeText:function(n){return 'Votre carte'+(n?', vos <strong>'+n+' tampon'+(n>1?'s':'')+'</strong>':'')+' et vos récompenses seront effacés pour toujours. Cette action est irréversible.'},removeConfirm:'Oui, tout supprimer',removing:'Suppression…',cancel:'Annuler',
    deletedTitle:'Votre carte a été supprimée',deletedText:'Toutes les données liées à cette carte ont été effacées de nos systèmes.',
    wallet:'Ajouter à Google Wallet',walletView:'Voir dans Google Wallet',walletLoading:'Ouverture de Google Wallet…',walletError:'Google Wallet est temporairement indisponible. Réessayez.',walletTitle:'Gardez votre carte prête à chaque visite',walletBenefits:'Vos tampons, récompenses et QR code restent réunis et se mettent à jour automatiquement.',walletNew:'Votre carte est prête. Enregistrez-la maintenant pour la retrouver instantanément.',walletReminder:'Enregistrez votre carte avant votre prochaine visite pour la retrouver facilement.',powered:'Propulsé par',policy:'Confidentialité',
    incomplete:'Lien de carte incomplet.',unavailable:'Cette carte de fidélité n’est pas disponible.',offline:'Votre carte n’a pas pu être chargée. Vérifiez votre connexion, puis réessayez.',
    invalid_email:'Vérifiez votre adresse e-mail.',first_name_required:'Indiquez votre nom.',failed:'Votre carte n’a pas pu être créée. Réessayez.',card_not_found:'Cette carte n’existe plus sur ce téléphone.'
  };
  document.documentElement.lang=english?'en':'fr';document.title=t.page;
  var footer=document.querySelector('[data-footer]');
  if(footer)footer.innerHTML=t.powered+' <a href="'+(english?'/en/digital-loyalty-card/':'/carte-fidelite-digitale/')+'" target="_blank" rel="noopener"><strong>stamup.</strong></a> · <a href="https://www.sbmarketing.fr/'+(english?'en/':'')+'politique-de-confidentialite/#carte-fidelite" target="_blank" rel="noopener">'+t.policy+'</a>';

  var ICON={chev:'<path d="m9 6 6 6-6 6"/>',back:'<path d="M15 6l-6 6 6 6"/>',share:'<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>',copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',alert:'<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.01"/>',
    gift:'<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/>',
    phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    shield:'<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',download:'<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    trash:'<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',pin:'<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
    star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',arrow:'<path d="M15 6l-6 6 6 6"/>',
    megaphone:'<path d="M4 10v4h3l7 4V6L7 10H4Z"/><path d="M17.5 9a4 4 0 0 1 0 6M7 14l1 5h2.5l-1-4.5"/>'
  };
  function icon(name){return '<svg class="cp-icon" viewBox="0 0 24 24" aria-hidden="true">'+ICON[name]+'</svg>'}
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function one(d){return Array.isArray(d)?d[0]:d}
  function rpcError(r){if(!r.error&&r.data&&r.data.error)return r.data.error;return r.error?(r.error.message||'failed'):null}
  // The card is remembered on the phone, with a one-year cookie as a backup.
  function getMember(){
    try{var v=localStorage.getItem(key);if(v)return v}catch(x){}
    var c=document.cookie.split('; ').find(function(x){return x.indexOf(key+'=')===0});return c?c.slice(key.length+1):null;
  }
  function setMember(v){
    try{v?localStorage.setItem(key,v):localStorage.removeItem(key)}catch(x){}
    if(/^[\w-]+$/.test(token))document.cookie=key+'='+(v||'')+';path=/loyalty/card;max-age='+(v?31536000:0)+';SameSite=Lax'+(location.protocol==='https:'?';Secure':'');
  }
  // Opened from the home-screen icon (iPhone): the card's member token comes with the address, then is removed from it.
  (function(){var m=params.get('m');if(m&&/^[\w-]{8,200}$/.test(m)){setMember(m);params.delete('m');history.replaceState(null,'',location.pathname+'?'+params.toString())}})();
  function error(message){root.innerHTML='<div class="cp-panel cp-error">'+icon('alert')+'<p>'+message+'</p></div>'}

  // Shop news ("New menu this week"), shown on top of every card view.
  var news=null;
  function newsBox(){
    if(!news||!news.message)return'';
    var when=news.updated_at?new Intl.DateTimeFormat(english?'en-GB':'fr-FR',{day:'numeric',month:'long'}).format(new Date(news.updated_at)):'';
    return '<aside class="cp-news" aria-label="'+t.newsTitle+'">'+icon('megaphone')+'<div><strong>'+t.newsTitle+(when?' <small>· '+when+'</small>':'')+'</strong><p>'+e(news.message)+'</p></div></aside>';
  }
  function shell(p,points,right,opts){
    var card=window.LoyaltyCard.html({business_name:p.business_name||t.kicker,name:p.name||t.card,reward_description:p.reward_description||t.reward,terms:p.terms||t.terms,points_required:p.points_required,primary_color:p.primary_color,logo:p.card_logo_url,design:p.card_design,lang:english?'en':'fr',extra_rewards:p.extra_rewards},points,false,opts);
    return '<div class="cp-grid"><div class="cp-card">'+card+'</div><section class="cp-panel public-form">'+newsBox()+right+'</section></div>';
  }
  function status(kind,text){return '<div class="cp-status is-'+kind+'" role="status">'+icon(kind==='success'?'check':kind==='warn'?'alert':'clock')+'<p>'+text+'</p></div>'}
  function field(label,input,optional){return '<label class="cp-field"><span>'+label+(optional?' <em>'+t.optional+'</em>':'')+'</span>'+input+'</label>'}
  // Phone with a country picker: the country is guessed from the browser, or from a number typed with "+".
  var COUNTRIES=[['AF',93],['AL',355],['DZ',213],['AD',376],['AO',244],['AG',1],['AR',54],['AM',374],['AU',61],['AT',43],['AZ',994],['BS',1],['BH',973],['BD',880],['BB',1],['BY',375],['BE',32],['BZ',501],['BJ',229],['BT',975],['BO',591],['BA',387],['BW',267],['BR',55],['BN',673],['BG',359],['BF',226],['BI',257],['KH',855],['CM',237],['CA',1],['CV',238],['CF',236],['TD',235],['CL',56],['CN',86],['CO',57],['KM',269],['CG',242],['CD',243],['CR',506],['CI',225],['HR',385],['CU',53],['CY',357],['CZ',420],['DK',45],['DJ',253],['DM',1],['DO',1],['EC',593],['EG',20],['SV',503],['GQ',240],['ER',291],['EE',372],['SZ',268],['ET',251],['FJ',679],['FI',358],['FR',33],['GF',594],['PF',689],['GA',241],['GM',220],['GE',995],['DE',49],['GH',233],['GR',30],['GD',1],['GP',590],['GT',502],['GN',224],['GW',245],['GY',592],['HT',509],['HN',504],['HK',852],['HU',36],['IS',354],['IN',91],['ID',62],['IR',98],['IQ',964],['IE',353],['IL',972],['IT',39],['JM',1],['JP',81],['JO',962],['KZ',7],['KE',254],['KI',686],['XK',383],['KW',965],['KG',996],['LA',856],['LV',371],['LB',961],['LS',266],['LR',231],['LY',218],['LI',423],['LT',370],['LU',352],['MO',853],['MG',261],['MW',265],['MY',60],['MV',960],['ML',223],['MT',356],['MQ',596],['MR',222],['MU',230],['YT',262],['MX',52],['MD',373],['MC',377],['MN',976],['ME',382],['MA',212],['MZ',258],['MM',95],['NA',264],['NP',977],['NL',31],['NC',687],['NZ',64],['NI',505],['NE',227],['NG',234],['MK',389],['NO',47],['OM',968],['PK',92],['PS',970],['PA',507],['PG',675],['PY',595],['PE',51],['PH',63],['PL',48],['PT',351],['PR',1],['QA',974],['RE',262],['RO',40],['RU',7],['RW',250],['KN',1],['LC',1],['PM',508],['VC',1],['WS',685],['SM',378],['ST',239],['SA',966],['SN',221],['RS',381],['SC',248],['SL',232],['SG',65],['SK',421],['SI',386],['SB',677],['SO',252],['ZA',27],['KR',82],['SS',211],['ES',34],['LK',94],['SD',249],['SR',597],['SE',46],['CH',41],['SY',963],['TW',886],['TJ',992],['TZ',255],['TH',66],['TG',228],['TO',676],['TT',1],['TN',216],['TR',90],['TM',993],['UG',256],['UA',380],['AE',971],['GB',44],['US',1],['UY',598],['UZ',998],['VU',678],['VE',58],['VN',84],['WF',681],['YE',967],['ZM',260],['ZW',263]];
  var regionNames=null;try{regionNames=new Intl.DisplayNames([english?'en':'fr'],{type:'region'})}catch(x){}
  function cname(c){try{return regionNames?regionNames.of(c):c}catch(x){return c}}
  function flag(c){return String.fromCodePoint.apply(null,c.split('').map(function(x){return 127397+x.charCodeAt(0)}))}
  // The phone's time zone gives the country most reliably; the browser language comes next.
  var TZ={"Europe/Paris":"FR","Europe/Brussels":"BE","Europe/Zurich":"CH","Europe/Luxembourg":"LU","Europe/Monaco":"MC","Europe/Berlin":"DE","Europe/Madrid":"ES","Atlantic/Canary":"ES","Africa/Ceuta":"ES","Europe/Rome":"IT","Europe/Lisbon":"PT","Atlantic/Madeira":"PT","Atlantic/Azores":"PT","Europe/London":"GB","Europe/Dublin":"IE","Europe/Amsterdam":"NL","Europe/Vienna":"AT","Europe/Warsaw":"PL","Europe/Bucharest":"RO","Europe/Athens":"GR","Europe/Stockholm":"SE","Europe/Copenhagen":"DK","Europe/Oslo":"NO","Europe/Helsinki":"FI","Europe/Prague":"CZ","Europe/Budapest":"HU","Europe/Sofia":"BG","Europe/Zagreb":"HR","Europe/Belgrade":"RS","Europe/Ljubljana":"SI","Europe/Bratislava":"SK","Europe/Vilnius":"LT","Europe/Riga":"LV","Europe/Tallinn":"EE","Europe/Kiev":"UA","Europe/Kyiv":"UA","Europe/Chisinau":"MD","Europe/Minsk":"BY","Europe/Moscow":"RU","Europe/Istanbul":"TR","Europe/Malta":"MT","Asia/Nicosia":"CY","Europe/Andorra":"AD","Europe/Tirane":"AL","Europe/Sarajevo":"BA","Europe/Skopje":"MK","Europe/Podgorica":"ME","Atlantic/Reykjavik":"IS","Africa/Casablanca":"MA","Africa/Algiers":"DZ","Africa/Tunis":"TN","Africa/Tripoli":"LY","Africa/Cairo":"EG","Africa/Dakar":"SN","Africa/Abidjan":"CI","Africa/Bamako":"ML","Africa/Douala":"CM","Africa/Lagos":"NG","Africa/Kinshasa":"CD","Africa/Lubumbashi":"CD","Africa/Brazzaville":"CG","Africa/Libreville":"GA","Africa/Ouagadougou":"BF","Africa/Niamey":"NE","Africa/Conakry":"GN","Africa/Lome":"TG","Africa/Porto-Novo":"BJ","Africa/Nouakchott":"MR","Africa/Ndjamena":"TD","Africa/Accra":"GH","Africa/Nairobi":"KE","Africa/Johannesburg":"ZA","Indian/Antananarivo":"MG","Indian/Mauritius":"MU","Indian/Comoro":"KM","Indian/Reunion":"RE","Indian/Mayotte":"YT","America/Guadeloupe":"GP","America/Martinique":"MQ","America/Cayenne":"GF","Pacific/Tahiti":"PF","Pacific/Noumea":"NC","America/Miquelon":"PM","Pacific/Wallis":"WF","America/Port-au-Prince":"HT","Asia/Jerusalem":"IL","Asia/Beirut":"LB","Asia/Dubai":"AE","Asia/Riyadh":"SA","Asia/Qatar":"QA","Asia/Kuwait":"KW","Asia/Bahrain":"BH","Asia/Muscat":"OM","Asia/Amman":"JO","Asia/Baghdad":"IQ","Asia/Tehran":"IR","Asia/Damascus":"SY","Asia/Karachi":"PK","Asia/Kolkata":"IN","Asia/Calcutta":"IN","Asia/Dhaka":"BD","Asia/Shanghai":"CN","Asia/Hong_Kong":"HK","Asia/Taipei":"TW","Asia/Tokyo":"JP","Asia/Seoul":"KR","Asia/Singapore":"SG","Asia/Bangkok":"TH","Asia/Ho_Chi_Minh":"VN","Asia/Jakarta":"ID","Asia/Manila":"PH","Asia/Kuala_Lumpur":"MY","Australia/Sydney":"AU","Australia/Melbourne":"AU","Australia/Brisbane":"AU","Australia/Perth":"AU","Pacific/Auckland":"NZ","America/Toronto":"CA","America/Montreal":"CA","America/Vancouver":"CA","America/Edmonton":"CA","America/Winnipeg":"CA","America/Halifax":"CA","America/New_York":"US","America/Chicago":"US","America/Denver":"US","America/Los_Angeles":"US","America/Phoenix":"US","America/Anchorage":"US","Pacific/Honolulu":"US","America/Mexico_City":"MX","America/Sao_Paulo":"BR","America/Argentina/Buenos_Aires":"AR","America/Bogota":"CO","America/Lima":"PE","America/Santiago":"CL","America/Caracas":"VE"};
  function guessCountry(){
    var langs=navigator.languages||[navigator.language||''],codes=COUNTRIES.map(function(x){return x[0]});
    try{var z=TZ[Intl.DateTimeFormat().resolvedOptions().timeZone];if(z)return z}catch(x){}
    for(var i=0;i<langs.length;i++){var m=/[-_]([A-Za-z]{2})$/.exec(langs[i]||'');if(m&&codes.indexOf(m[1].toUpperCase())>=0)return m[1].toUpperCase()}
    return 'FR';
  }
  function dial(c){var x=COUNTRIES.find(function(y){return y[0]===c});return x?x[1]:33}
  function phoneField(value){
    var c=guessCountry(),sorted=COUNTRIES.slice().sort(function(a,b){return cname(a[0]).localeCompare(cname(b[0]),english?'en':'fr')});
    return '<div class="cp-field"><span id="cp-phone-label">'+t.phone+' <em>'+t.optional+'</em></span><div class="cp-phone" data-phone><button class="cp-country" type="button" data-country-open aria-haspopup="listbox" aria-label="'+t.country+'"><span class="cp-country-face"><b data-flag>'+flag(c)+'</b><small data-dial>+'+dial(c)+'</small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span></button><input type="hidden" name="country" value="'+c+'"><input name="phone" type="tel" inputmode="tel" autocomplete="tel-national" aria-labelledby="cp-phone-label" placeholder="'+(c==='FR'?'6 12 34 56 78':'')+'" value="'+e(value||'')+'">'+
      '<div class="cp-cc" data-country-sheet hidden><div class="cp-cc-box" role="dialog" aria-label="'+t.country+'"><div class="cp-cc-head"><input type="search" data-country-q placeholder="'+(english?'Search a country or code':'Rechercher un pays ou un indicatif')+'" autocomplete="off" aria-label="'+(english?'Search':'Rechercher')+'"><button type="button" data-country-close aria-label="'+(english?'Close':'Fermer')+'">✕</button></div><ul role="listbox" data-country-list>'+sorted.map(function(x){return '<li role="option" tabindex="-1" data-cc="'+x[0]+'" data-s="'+e((cname(x[0])+' '+x[0]+' +'+x[1]).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase())+'"'+(x[0]===c?' aria-selected="true"':'')+'><b>'+flag(x[0])+'</b><span>'+e(cname(x[0]))+'</span><small>+'+x[1]+'</small></li>'}).join('')+'</ul></div></div></div></div>';
  }
  function bindPhone(f){
    var box=f.querySelector('[data-phone]');if(!box)return;var sel=box.querySelector('[name=country]'),input=box.querySelector('[name=phone]');
    var sheet=box.querySelector('[data-country-sheet]'),q=sheet.querySelector('[data-country-q]'),list=sheet.querySelector('[data-country-list]');
    function face(){var c=sel.value;box.querySelector('[data-flag]').textContent=flag(c);box.querySelector('[data-dial]').textContent='+'+dial(c);input.placeholder=c==='FR'?'6 12 34 56 78':'';input.setCustomValidity('');list.querySelectorAll('[aria-selected]').forEach(function(x){x.removeAttribute('aria-selected')});var cur=list.querySelector('[data-cc="'+c+'"]');if(cur)cur.setAttribute('aria-selected','true')}
    function filter(){var v=q.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/^00/,'+');list.querySelectorAll('li').forEach(function(li){var k=li.dataset.s;li.hidden=!!v&&k.indexOf(v)<0;li.style.order=v&&(k.indexOf(v)===0||(' '+k).indexOf(' '+v)>=0)?0:1})}
    function open(){sheet.hidden=false;document.documentElement.classList.add('cp-cc-open');q.value='';filter();var cur=list.querySelector('[aria-selected]');if(cur)list.scrollTop=cur.offsetTop-list.offsetTop-60;setTimeout(function(){q.focus()},50)}
    function close(){sheet.hidden=true;document.documentElement.classList.remove('cp-cc-open')}
    box.querySelector('[data-country-open]').onclick=open;sheet.querySelector('[data-country-close]').onclick=close;
    sheet.onclick=function(ev){if(ev.target===sheet)return close();var li=ev.target.closest('li[data-cc]');if(li){sel.value=li.dataset.cc;face();close();input.focus()}};
    q.oninput=filter;
    q.onkeydown=function(ev){if(ev.key==='Escape'){ev.preventDefault();close()}if(ev.key==='Enter'){ev.preventDefault();var li=[].find.call(list.querySelectorAll('li'),function(x){return!x.hidden});if(li)li.click()}};
    // "+44 7…" or "0044 7…" typed or pasted: switch to that country and keep the national number.
    input.addEventListener('input',function(){
      input.setCustomValidity('');var v=input.value.replace(/[^\d+]/g,'').replace(/^00/,'+');if(v.charAt(0)!=='+')return;
      var digits=v.slice(1),best=null;COUNTRIES.forEach(function(x){var d=String(x[1]);if(digits.indexOf(d)===0&&(!best||d.length>String(best[1]).length||(d.length===String(best[1]).length&&x[0]===sel.value)))best=x});
      if(best&&digits.length>String(best[1]).length+3){sel.value=best[0];input.value=digits.slice(String(best[1]).length);face()}
    });
    face();
  }
  // International format (+33612345678), or '' when empty, or null when the number is not valid.
  function phoneValue(f){
    var box=f.querySelector('[data-phone]');if(!box)return'';var raw=box.querySelector('[name=phone]').value.trim();if(!raw)return'';
    var d=raw.replace(/\D/g,'').replace(/^0+/,''),c=box.querySelector('[name=country]').value;
    if(c==='FR'&&d.length===11&&d.indexOf('33')===0)d=d.slice(2); // "33 6 12…" typed without the +
    if(c==='FR'?d.length!==9:(d.length<6||d.length>13))return null;
    return '+'+dial(c)+d;
  }
  function back(label){return '<button class="cp-back" type="button" data-back>'+icon('arrow')+'<span>'+label+'</span></button>'}
  // Some shops only count visits made on site.
  var NEAR=['location_required','too_far','location_imprecise'];
  function locate(){
    return new Promise(function(ok,no){
      if(!navigator.geolocation)return no({code:2});
      navigator.geolocation.getCurrentPosition(function(x){ok({p_latitude:x.coords.latitude,p_longitude:x.coords.longitude,p_accuracy:x.coords.accuracy})},no,{enableHighAccuracy:true,timeout:15000,maximumAge:0});
    });
  }
  // Already allowed on an earlier visit: no question is asked again.
  async function knownPosition(p){
    if(!p.location_required)return{};
    try{if((await navigator.permissions.query({name:'geolocation'})).state==='granted')return await locate()}catch(x){}
    return{};
  }
  function bindConfirm(p,isNew){
    var b=root.querySelector('[data-confirm]'),msg=root.querySelector('[data-confirm-message]');if(!b)return;
    b.onclick=async function(){
      b.disabled=true;b.textContent=t.locating;msg.textContent='';
      try{
        var position=await locate(),r=await db.rpc('public_loyalty_scan',Object.assign({p_public_token:token,p_member_token:getMember()},position));
        if(r.error||!r.data)throw r.error||{};
        showMember(p,one(r.data),isNew);
      }catch(x){msg.textContent=x.code===1?t.denied:x.code===2||x.code===3?t.noposition:t.offline;b.disabled=false;b.textContent=t.confirm}
    };
  }


  // Last visits, like a receipt: "Aujourd'hui · +1 visite".
  function recent(list){
    if(!Array.isArray(list)||!list.length)return'';
    var loc=english?'en-GB':'fr-FR',today=new Date();today.setHours(0,0,0,0);
    function label(iso){var d=new Date(iso+'T00:00:00'),days=Math.round((today-d)/864e5);if(days===0)return t.today;if(days===1)return t.yesterday;var w=new Intl.DateTimeFormat(loc,days<7?{weekday:'long'}:{day:'numeric',month:'long'}).format(d);return w.charAt(0).toUpperCase()+w.slice(1)}
    return '<section class="cp-visits"><h3>'+t.recent+'</h3><ul>'+list.map(function(v){return '<li><span>'+e(label(v.date))+'</span><b class="'+(v.status==='pending'?'is-pending':'')+'">'+(v.status==='pending'?t.pendingVisit:(v.points>1?t.plusOne.replace('1',v.points).replace(english?'visit':'visite',english?'stamps':'tampons'):t.plusOne))+'</b></li>'}).join('')+'</ul></section>';
  }

  // Celebration in the Stamup style after each stamp (bigger when a reward is unlocked).
  function party(o){
    var old=document.querySelector('.cp-party');if(old)old.remove();
    var won=!!o.reward,node=document.createElement('div');node.className='cp-party'+(won?' is-reward':'');node.setAttribute('role','status');
    node.innerHTML='<div class="cp-party-card"><div class="cp-party-stamp">'+icon(won?'gift':'star')+(won?'':'<b>+'+o.points+'</b>')+'</div>'
      +'<p class="cp-party-kicker">'+(won?t.rewardKicker:t.stampKicker(o.points))+'</p><h2>'+(won?t.rewardTitle:t.stampTitle(o.points))+'</h2>'
      +(won?'<span class="cp-party-reward">'+e(o.reward)+'</span>':'<p>'+t.stampText(Math.min(o.have,o.required),o.required)+'</p>')+(o.note?'<p class="cp-party-note">'+e(o.note)+'</p>':'')+'<small>'+t.tapClose+'</small></div>';
    if(!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){
      var colors=['#F1CA4B','#FCD05A','#E6BC32','#ffffff','#111827'];
      for(var i=0;i<(won?90:50);i++){var s=document.createElement('i');s.className='cp-party-bit'+(i%3?'':' is-round');s.style.cssText='left:'+Math.random()*100+'%;background:'+colors[i%colors.length]+';animation-delay:'+(Math.random()*.5)+'s;animation-duration:'+(2+Math.random()*1.6)+'s;--x:'+(Math.random()*140-70)+'px;--r:'+(Math.random()*720-360)+'deg';node.appendChild(s)}
    }
    document.body.appendChild(node);if(navigator.vibrate)try{navigator.vibrate(won?[60,40,120]:40)}catch(x){}
    function close(){if(!node.isConnected)return;node.classList.add('is-leaving');setTimeout(function(){node.remove()},350)}
    node.onclick=close;setTimeout(close,won?6500:3800);
  }
  function referLink(m){return location.origin+location.pathname+'?token='+encodeURIComponent(token)+'&ref='+encodeURIComponent(m.referral_code)}
  function bindRefer(p,m){
    var share=root.querySelector('[data-share]'),copy=root.querySelector('[data-copy]');if(!share)return;
    var link=referLink(m),text=t.referMsg(p.business_name||m.business_name||'');
    async function doCopy(){try{await navigator.clipboard.writeText(text+' '+link)}catch(x){var a=document.createElement('textarea');a.value=text+' '+link;document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(y){}a.remove()}copy.lastChild.textContent=t.referCopied;setTimeout(function(){copy.lastChild.textContent=t.referCopy},2500)}
    copy.onclick=doCopy;
    if(!navigator.share)share.hidden=true;
    share.onclick=async function(){try{await navigator.share({title:t.referTitle,text:text,url:link})}catch(x){if(x&&x.name!=='AbortError')doCopy()}};
  }

  function walletStorageKey(){return 'sb_google_wallet_'+token+'_'+getMember()}
  function walletWasOpened(){try{return localStorage.getItem(walletStorageKey())==='1'}catch(x){return false}}
  function walletBox(p,isNew,visit){
    if(p.wallet_enabled===false)return '';
    var opened=walletWasOpened(),remind=!opened&&!isNew&&visit&&visit.result&&visit.result!=='view';
    return '<section class="cp-wallet'+(isNew?' is-new':'')+(opened?' is-opened':'')+'"><div class="cp-wallet-copy"><strong>'+t.walletTitle+'</strong><p>'+(isNew?t.walletNew:remind?t.walletReminder:t.walletBenefits)+'</p></div><button type="button" data-wallet><img src="https://pay.google.com/gp/v/save/button?size=large&hl='+(english?'en-US':'fr')+'" alt=""><span class="cp-wallet-action">'+(opened?t.walletView:t.wallet)+'</span></button><p class="cp-message" role="alert" data-wallet-message></p></section>';
  }
  function bindWallet(){
    var b=root.querySelector('[data-wallet]'),msg=root.querySelector('[data-wallet-message]');if(!b)return;
    b.onclick=async function(){
      b.disabled=true;b.querySelector('span').textContent=t.walletLoading;msg.textContent='';
      try{
        var r=await fetch(cfg.url+'/functions/v1/loyalty-wallet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token,member:getMember()})});
        var out=await r.json();if(!r.ok||!out.saveUrl)throw new Error('wallet');
        try{localStorage.setItem(walletStorageKey(),'1')}catch(y){}
        location.href=out.saveUrl;
      }catch(x){msg.textContent=t.walletError;b.disabled=false;b.querySelector('.cp-wallet-action').textContent=walletWasOpened()?t.walletView:t.wallet}
    };
  }

  function showMember(p,m,isNew){
    var points=Number(m.points_balance)||0,required=Number(m.points_required||p.points_required)||10,visit=m.visit||{},near=NEAR.indexOf(visit.result)>-1,bonus=isNew?Number(m.welcome_bonus)||0:0;
    var fresh=visit.reward_unlocked?0:isNew?points:visit.result==='approved'?Math.max(1,Number(visit.points)||1):0;
    var kind=visit.reward_unlocked||visit.result==='approved'?'success':near||['too_far','scan_limit','membership_inactive'].indexOf(visit.result)>-1?'warn':'info';
    var message=visit.reward_unlocked?t.unlocked:t[visit.result]||t.view,rewards=Number(m.available_rewards)||0;
    var html='<header class="cp-hello"><span class="cp-avatar" aria-hidden="true">'+e(String(m.first_name||'?').charAt(0).toUpperCase())+'</span><div><h2>'+(isNew?t.welcome:t.hello)+' '+e(m.first_name||'')+'</h2><small>'+e(p.business_name||'')+'</small></div></header>'
      +status(kind,message)
      +(near?'<button class="cp-button" type="button" data-confirm>'+icon('pin')+t.confirm+'</button><p class="cp-message" role="alert" data-confirm-message></p><p class="cp-note">'+t.privacy+'</p>':'')
      +(bonus>0?'<div class="cp-gift">'+icon('gift')+'<p>'+t.bonusGift(bonus)+'</p></div>':'')
      +(m.boost_until?'<div class="cp-boost">'+icon('zap')+'<p>'+t.boost(new Intl.DateTimeFormat(english?'en-GB':'fr-FR',{day:'numeric',month:'long'}).format(new Date(m.boost_until)))+'</p></div>':'')
      +(rewards>0?'<div class="cp-reward">'+icon('gift')+'<div><strong>'+(rewards>1?t.rewardsReady+' ×'+rewards:t.available)+'</strong>'+((m.available_list||[]).length?'<ul class="cp-reward-list">'+m.available_list.map(function(x){return'<li>'+e(x)+'</li>'}).join('')+'</ul>':'<p>'+e(m.reward_description||p.reward_description||'')+'</p>')+'<small>'+t.availableText+'</small></div></div>':'')
      +walletBox(p,isNew,visit)
      +recent(m.recent_visits)
      +(m.referral_pending?'<p class="cp-note cp-ref-note">'+icon('users')+t.referPending+'</p>':'')
      +'<nav class="cp-menu"><button class="cp-menu-item" type="button" data-open="inbox"><span class="cp-menu-ic">'+icon('megaphone')+'</span><span class="cp-menu-txt"><b>'+t.msgTitle+'</b><small>'+e(t.msgSub(p.business_name||''))+'</small></span><em class="cp-badge" data-inbox-count hidden></em>'+icon('chev')+'</button>'
        +(m.referral_code?'<button class="cp-menu-item" type="button" data-open="refer"><span class="cp-menu-ic">'+icon('users')+'</span><span class="cp-menu-txt"><b>'+t.referTitle+'</b><small>'+t.referSub+'</small></span>'+icon('chev')+'</button>':'')+'</nav>'
      +'<div class="cp-page" data-page="inbox" hidden><header class="cp-page-head"><button class="cp-page-back" type="button" data-page-back>'+icon('back')+'<span>'+t.pageBack+'</span></button><h2>'+t.msgTitle+'</h2></header><div class="cp-page-body" data-inbox><p class="cp-note">…</p></div></div>'
      +(m.referral_code?'<div class="cp-page" data-page="refer" hidden><header class="cp-page-head"><button class="cp-page-back" type="button" data-page-back>'+icon('back')+'<span>'+t.pageBack+'</span></button><h2>'+t.referTitle+'</h2></header><div class="cp-page-body">'+'<section class="cp-refer"><div class="cp-refer-head">'+icon('users')+'<div><h3>'+t.referTitle+'</h3><p>'+t.referText+'</p></div></div><div class="cp-refer-actions"><button class="cp-button" type="button" data-share>'+icon('share')+t.referShare+'</button><button class="cp-button is-light" type="button" data-copy>'+icon('copy')+t.referCopy+'</button></div>'+(m.referrals_rewarded>0?'<p class="cp-refer-count">'+t.referCount(m.referrals_rewarded)+'</p>':'')+'</section>'+'</div></div>':'')
      +'<div data-push></div>'
      +(m.google_review_url?'<aside class="cp-review"><div aria-hidden="true">★★★★★</div><h3>'+t.reviewTitle+'</h3><p>'+t.reviewText+'</p><a class="cp-button is-light" href="'+e(m.google_review_url)+'" target="_blank" rel="noopener">'+icon('star')+t.reviewButton+'</a></aside>':'')
      +'<p class="cp-saved">'+icon('phone')+'<span>'+t.keep+'</span></p>'
      +'<details class="cp-data"><summary>'+icon('shield')+'<span>'+t.data+'</span></summary><p>'+t.dataText+'</p><div class="cp-data-actions"><button class="cp-button is-light" type="button" data-export>'+icon('download')+t.download+'</button><button class="cp-button is-danger-light" type="button" data-delete>'+icon('trash')+t.remove+'</button></div><p class="cp-message" role="status" data-data-message></p><p class="cp-note">'+t.newPhone+'</p></details>';
    root.innerHTML=shell(p,points,html,{fresh:fresh});
    var won=(visit.rewards||[]).map(function(x){return x.description}).filter(Boolean);
    if(visit.result==='approved'||visit.reward_unlocked)party(Object.assign(won.length?{reward:won.join(' + ')}:{points:Math.max(1,Number(visit.points)||1),have:points,required:required},{note:m.referral_rewarded&&m.referrer_name?t.referDone(m.referrer_name):''}));
    bindRefer(p,m);bindWallet();bindPages();
    bindConfirm(p,isNew);bindData(p,points);bindInbox(p);bindPush(p,{moment:isNew||visit.result==='approved'||!!visit.reward_unlocked,points:points,required:required,reward:m.reward_description||p.reward_description||''});
    if(!near)history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+'&view=1');
  }

  // Messages sent by the shop (also delivered as push notifications to phones that turned them on).
  // "Messages" and "Invite a friend" open as their own page; Back (or the phone's back button) returns to the card.
  function bindPages(){
    // The pages sit directly in <body> so they cover the whole screen (the card's frame would otherwise clip them).
    document.querySelectorAll('body > .cp-page').forEach(function(x){x.remove()});
    root.querySelectorAll('.cp-page').forEach(function(x){document.body.appendChild(x)});
    root.querySelectorAll('[data-open]').forEach(function(b){b.onclick=function(){openPage(b.dataset.open)}});
    document.querySelectorAll('[data-page-back]').forEach(function(b){b.onclick=function(){if(history.state&&history.state.cpPage)history.back();else closePages()}});
    if(params.get('open')==='inbox')setTimeout(function(){openPage('inbox')},300);
  }
  function openPage(name){
    var pg=document.querySelector('[data-page="'+name+'"]');if(!pg)return;
    closePages(true);pg.hidden=false;pg.scrollTop=0;document.documentElement.classList.add('cp-page-open');
    if(!(history.state&&history.state.cpPage))history.pushState({cpPage:name},'',location.href);
    if(name==='inbox')seenInbox();
    var back=pg.querySelector('[data-page-back]');if(back)back.focus();
  }
  function closePages(keep){document.querySelectorAll('.cp-page').forEach(function(x){x.hidden=true});if(!keep)document.documentElement.classList.remove('cp-page-open')}
  window.addEventListener('popstate',function(){if(document.querySelector('.cp-page:not([hidden])'))closePages()});
  var seenKey='lp-seen-'+token,inboxLatest=0;
  function seenInbox(){if(getMember())db.rpc('public_loyalty_inbox_read',{p_public_token:token,p_member_token:getMember()}).then(function(){},function(){});try{localStorage.setItem(seenKey,String(inboxLatest||Date.now()))}catch(x){}var c=root.querySelector('[data-inbox-count]');if(c)c.hidden=true}
  // Messages sent by the shop (also delivered as push notifications to phones that turned them on).
  async function bindInbox(p){
    var slot=document.querySelector('[data-inbox]');if(!slot)return;
    try{
      var r=await db.rpc('public_loyalty_inbox',{p_public_token:token,p_member_token:getMember()}),list=r.data||[];
      if(!slot.isConnected)return;
      if(r.error||!list.length){slot.innerHTML='<div class="cp-page-empty">'+icon('megaphone')+'<p>'+t.inboxEmpty+'</p></div>';return}
      var fmt=new Intl.DateTimeFormat(english?'en-GB':'fr-FR',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}),seen=0;try{seen=Number(localStorage.getItem(seenKey))||0}catch(x){}
      inboxLatest=Math.max.apply(null,list.map(function(x){return new Date(x.sent_at).getTime()}));
      slot.innerHTML='<section class="cp-inbox">'+list.map(function(x){var fresh=new Date(x.sent_at).getTime()>seen;return '<article'+(fresh?' class="is-new"':'')+'><strong>'+e(x.title)+'</strong><p>'+e(x.body)+'</p><small>'+fmt.format(new Date(x.sent_at))+'</small></article>'}).join('')+'</section>';
      var unread=list.filter(function(x){return new Date(x.sent_at).getTime()>seen}).length,c=root.querySelector('[data-inbox-count]');
      if(c&&unread&&document.querySelector('[data-page="inbox"]').hidden){c.textContent=unread;c.hidden=false}
      if(!document.querySelector('[data-page="inbox"]').hidden)seenInbox();
    }catch(x){}
  }

  // Web push: Android, computers and iPhones (iOS 16.4+, once the card is on the home screen).
  var VAPID='BINKrC5BYuL0naWiM7JI9W7it7h7YSnzM-Xh5wMnjGfSknYzdwDPij-eimNSkYEZVsNpJuX0DclhHA-trB1ElQ4';
  ICON.bell='<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
  function standalone(){return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true}
  function isIos(){return /iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
  function pushSupported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
  function vapidKey(){var b=VAPID.replace(/-/g,'+').replace(/_/g,'/'),raw=atob(b+'='.repeat((4-b.length%4)%4)),out=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out}
  // The home-screen icon opens this card with its own token (Safari and the icon do not share storage on iPhone).
  var FN=cfg.url+'/functions/v1/loyalty-push';
  function appIcon(size){return FN+'?icon=1&s='+size+'&token='+encodeURIComponent(token)}
  function shortName(n){n=String(n||'');if(n.length<=12)return n;var out='';n.split(/\s+/).forEach(function(w){if(!out)out=w;else if((out+' '+w).length<=12)out+=' '+w});return(out||n).slice(0,12)}
  function meta(name,content){var m=document.querySelector('meta[name="'+name+'"]');if(!m){m=document.createElement('meta');m.name=name;document.head.appendChild(m)}m.content=content}
  // The home-screen icon is the shop's own app: its logo and name (and it opens this card, with its own token).
  function addManifest(p){
    var m=getMember(),href=FN+'?manifest=1&token='+encodeURIComponent(token)+(m?'&m='+encodeURIComponent(m):''),l=document.querySelector('link[rel=manifest]');
    if(!l){l=document.createElement('link');l.rel='manifest';document.head.appendChild(l)}
    l.href=href;meta('apple-mobile-web-app-capable','yes');meta('mobile-web-app-capable','yes');meta('apple-mobile-web-app-status-bar-style','default');
    if(p&&p.business_name)meta('apple-mobile-web-app-title',shortName(p.business_name));
    var ic=document.querySelector('link[rel=apple-touch-icon]');if(!ic){ic=document.createElement('link');ic.rel='apple-touch-icon';document.head.appendChild(ic)}ic.href=appIcon(180);
  }
  // ---- Asking at the right moment: after a stamp or the sign-up, then at most once a week (4 times in all). ----
  var askKey='lp-ask-'+token;
  function askLog(){try{return JSON.parse(localStorage.getItem(askKey)||'{}')}catch(x){return{}}}
  function askSave(o){try{localStorage.setItem(askKey,JSON.stringify(o))}catch(x){}}
  function askDue(moment){var a=askLog();if(a.n>=4)return false;return !!moment||!a.at||Date.now()-a.at>7*864e5}
  function afterParty(fn){var tries=0;(function wait(){if(document.querySelector('.cp-party')&&tries++<30)return setTimeout(wait,400);setTimeout(fn,600)})()}
  function closeAsk(node){node.classList.add('is-leaving');document.documentElement.classList.remove('cp-cc-open');setTimeout(function(){node.remove()},300)}
  function askSheet(p,o,info,enable){
    if(document.querySelector('.cp-ask'))return;
    var shop=p.business_name||'',node=document.createElement('div');node.className='cp-ask';node.setAttribute('role','dialog');node.setAttribute('aria-modal','true');node.setAttribute('aria-label',t.askYes);
    var hm=new Date().toLocaleTimeString(english?'en-GB':'fr-FR',{hour:'2-digit',minute:'2-digit'});
    node.innerHTML='<div class="cp-ask-box"><div class="cp-ask-screen"><b class="cp-ask-clock">'+hm+'</b><div class="cp-ask-notif"><img src="'+e(appIcon(192))+'" alt="" width="40" height="40"><div><span><b>'+e(shortName(shop)||shop)+'</b><small>'+t.askNow+'</small></span><strong>'+e(t.askSampleT)+' 🎁</strong><p>'+e(t.askSampleB(o.reward))+'</p></div></div></div>'
      +'<h2>'+e(t.askTitle(shop))+'</h2><ul class="cp-ask-list"><li>'+icon('gift')+t.askB1+'</li><li>'+icon('bell')+t.askB2+'</li><li>'+icon('shield')+t.askB3+'</li></ul>'
      +(info&&info.bonus?'<p class="cp-ask-bonus">'+icon('star')+t.askBonus+'</p>':'')
      +'<button class="cp-button" type="button" data-ask-yes>'+icon('bell')+'<span>'+t.askYes+'</span></button><button class="cp-ask-later" type="button" data-ask-later>'+t.askLater+'</button><p class="cp-message" role="alert" data-ask-msg></p></div>';
    document.body.appendChild(node);document.documentElement.classList.add('cp-cc-open');
    node.querySelector('[data-ask-later]').onclick=function(){closeAsk(node)};
    node.onclick=function(ev){if(ev.target===node)closeAsk(node)};
    var yes=node.querySelector('[data-ask-yes]');
    yes.onclick=async function(){yes.disabled=true;yes.lastChild.textContent=t.pushEnabling;var r=await enable();if(r!=='error')closeAsk(node);else{yes.disabled=false;yes.lastChild.textContent=t.askYes;node.querySelector('[data-ask-msg]').textContent=t.pushError}};
  }
  function iosGuide(p){
    if(document.querySelector('.cp-ask'))return;
    var name=shortName(p.business_name||'')||'la carte',node=document.createElement('div');node.className='cp-ask is-ios';node.setAttribute('role','dialog');node.setAttribute('aria-modal','true');node.setAttribute('aria-label',t.iosAskTitle);
    node.innerHTML='<div class="cp-ask-box"><h2>'+t.iosAskTitle+'</h2><p class="cp-ask-sub">'+t.iosAskText+'</p><ol class="cp-ios-steps">'
      +'<li><i>'+icon('share')+'</i><span>'+t.iosS1+'</span></li>'
      +'<li><i><svg class="cp-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg></i><span>'+t.iosS2+'</span></li>'
      +'<li><i class="is-app"><img src="'+e(appIcon(180))+'" alt="" width="34" height="34"></i><span>'+t.iosS3(e(name))+'</span></li></ol>'
      +'<button class="cp-button" type="button" data-ios-ok>'+t.iosOk+'</button></div><div class="cp-ios-arrow" aria-hidden="true"><span>'+t.iosArrow+'</span><svg viewBox="0 0 24 24"><path d="M12 4v15M6 13l6 6 6-6"/></svg></div>';
    document.body.appendChild(node);document.documentElement.classList.add('cp-cc-open');
    node.querySelector('[data-ios-ok]').onclick=function(){closeAsk(node)};node.onclick=function(ev){if(ev.target===node)closeAsk(node)};
  }
  function pushBox(kind,p,extra,info){
    var gift=info&&info.bonus?'<p class="cp-ask-bonus">'+icon('star')+t.askBonus+'</p>':'';
    var shop=p.business_name||'';
    if(kind==='on')return '<aside class="cp-push is-on">'+icon('check')+'<div><strong>'+t.pushOn+'</strong><p>'+t.pushOnText+'</p><button class="cp-button is-light cp-push-test" type="button" data-push-test>'+icon('bell')+'<span>'+t.testPush+'</span></button><p class="cp-message" role="status" data-test-msg></p></div><button class="cp-link" type="button" data-push-off>'+t.pushOff+'</button></aside>';
    if(kind==='denied')return '<aside class="cp-push">'+icon('bell')+'<div><strong>'+t.pushTitle+'</strong><p>'+t.pushDenied+'</p></div></aside>';
    if(kind==='ios')return '<aside class="cp-push">'+icon('bell')+'<div><strong>'+t.iosTitle+'</strong><p>'+t.iosText+'</p>'+gift+'<div data-ios-steps hidden><p class="cp-push-steps">'+t.iosSteps+'</p></div><button class="cp-button is-light" type="button" data-ios>'+icon('phone')+t.iosPrepare+'</button></div></aside>';
    return '<aside class="cp-push">'+icon('bell')+'<div><strong>'+t.pushTitle+'</strong><p>'+e(t.pushText(shop))+'</p>'+gift+'<button class="cp-button" type="button" data-push-on>'+icon('bell')+t.pushEnable+'</button><p class="cp-message" role="alert" data-push-msg>'+(extra||'')+'</p></div></aside>';
  }
  async function saveSub(sub){
    var j=sub.toJSON(),r=await db.rpc('public_loyalty_push_subscribe',{p_public_token:token,p_member_token:getMember(),p_endpoint:j.endpoint,p_p256dh:j.keys&&j.keys.p256dh,p_auth:j.keys&&j.keys.auth,p_user_agent:navigator.userAgent.slice(0,300)});
    if(r.error||(r.data&&r.data.error))throw r.error||new Error(r.data.error);
    return r.data;
  }
  async function bindPush(p,o){
    o=o||{};var slot=root.querySelector('[data-push]');if(!slot||!getMember())return;
    addManifest(p);
    var info=null;try{var ir=await db.rpc('public_loyalty_push_info',{p_public_token:token,p_member_token:getMember()});if(!ir.error&&ir.data&&!ir.data.error)info=ir.data}catch(x){}
    if(!slot.isConnected)return;
    function carry(){history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+'&view=1&m='+encodeURIComponent(getMember()))}
    if(isIos()&&!standalone()){
      slot.innerHTML=pushBox('ios',p,null,info);
      slot.querySelector('[data-ios]').onclick=function(){
        // The address now carries the card, so the icon added from Safari opens it.
        carry();slot.querySelector('[data-ios-steps]').hidden=false;this.hidden=true;iosGuide(p);
      };
      if(askDue(o.moment))afterParty(function(){if(!slot.isConnected)return;var a=askLog();askSave({n:(a.n||0)+1,at:Date.now()});carry();iosGuide(p)});
      return;
    }
    if(!pushSupported())return;
    var reg;
    try{reg=await navigator.serviceWorker.register('/loyalty/card/sw.js',{scope:'/loyalty/card/',updateViaCache:'none'})}catch(x){return}
    var sub=await reg.pushManager.getSubscription().catch(function(){return null});
    if(!slot.isConnected)return;
    if(sub&&Notification.permission==='granted'){saveSub(sub).catch(function(){});show('on');return}
    show(Notification.permission==='denied'?'denied':'off');
    // The same switch for the card's button and the sheet: 'ok', 'denied', 'later' or 'error'.
    async function enable(){
      try{
        var perm=await Notification.requestPermission();
        if(perm!=='granted'){show(perm==='denied'?'denied':'off');return perm==='denied'?'denied':'later'}
        var s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidKey()});
        var res=await saveSub(s);show('on');askSave({n:9,at:Date.now()});
        if(res&&res.bonus){party({points:1,have:Math.min(Number(res.balance)||0,o.required||10),required:o.required||10,note:t.pushBonusDone});setTimeout(function(){location.replace(location.pathname+'?token='+encodeURIComponent(token)+'&view=1')},4200)}
        return'ok';
      }catch(x){show('off',t.pushError);return'error'}
    }
    if(Notification.permission==='default'&&askDue(o.moment||(standalone()&&!askLog().app)))afterParty(function(){if(!slot.isConnected||Notification.permission!=='default')return;var a=askLog();askSave({n:(a.n||0)+1,at:Date.now(),app:a.app||standalone()});askSheet(p,o,info,enable)});
    function show(kind,extra){
      slot.innerHTML=pushBox(kind,p,extra,info);
      var on=slot.querySelector('[data-push-on]'),off=slot.querySelector('[data-push-off]'),test=slot.querySelector('[data-push-test]');
      if(test)test.onclick=async function(){
        var msg=slot.querySelector('[data-test-msg]');test.disabled=true;msg.textContent='';
        try{var s=await reg.pushManager.getSubscription();if(s)await saveSub(s).catch(function(){});
          var res=await fetch(FN,{method:'POST',headers:{'Content-Type':'application/json',apikey:cfg.key},body:JSON.stringify({action:'test',token:token,m:getMember()})}),d=await res.json();
          if(!res.ok||!d.delivered)throw new Error(d.error||'failed');msg.innerHTML=t.testSent+'<br><small>'+t.testHelp+'</small>'}
        catch(x){msg.textContent=t.testFail}
        setTimeout(function(){test.disabled=false},30000);
      };
      if(on)on.onclick=async function(){on.disabled=true;on.lastChild.textContent=t.pushEnabling;await enable()};
      if(off)off.onclick=async function(){
        off.disabled=true;
        try{var s=await reg.pushManager.getSubscription();if(s){await db.rpc('public_loyalty_push_unsubscribe',{p_public_token:token,p_member_token:getMember(),p_endpoint:s.endpoint});await s.unsubscribe()}}catch(x){}
        show('off');
      };
    }
  }

  // GDPR self-service: everything is authorised by the secret token kept on this phone.
  function bindData(p,points){
    var box=root.querySelector('.cp-data'),msg=root.querySelector('[data-data-message]'),exp=root.querySelector('[data-export]'),del=root.querySelector('[data-delete]');
    exp.onclick=async function(){
      exp.disabled=true;msg.className='cp-message';msg.textContent=t.downloading;
      var r=await db.rpc('public_loyalty_export',{p_public_token:token,p_member_token:getMember()});
      exp.disabled=false;
      if(r.error){msg.textContent=t[r.error.message]||t.offline;return}
      var blob=new Blob([JSON.stringify(r.data,null,2)],{type:'application/json'}),a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download=(english?'my-loyalty-card-':'ma-carte-fidelite-')+new Date().toISOString().slice(0,10)+'.json';
      document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href)},2000);
      msg.className='cp-message is-success';msg.textContent=t.downloaded;
    };
    del.onclick=function(){
      var actions=box.querySelector('.cp-data-actions');
      actions.outerHTML='<div class="cp-confirm" role="alertdialog" aria-labelledby="cp-del-title"><h3 id="cp-del-title">'+t.removeTitle+'</h3><p>'+t.removeText(points)+'</p><div class="cp-data-actions"><button class="cp-button is-danger" type="button" data-delete-yes>'+t.removeConfirm+'</button><button class="cp-button is-light" type="button" data-delete-no>'+t.cancel+'</button></div></div>';
      var yes=box.querySelector('[data-delete-yes]');yes.focus();
      box.querySelector('[data-delete-no]').onclick=function(){showMemberAgain()};
      yes.onclick=async function(){
        yes.disabled=true;yes.textContent=t.removing;
        var r=await db.rpc('public_loyalty_delete',{p_public_token:token,p_member_token:getMember()});
        if(r.error){yes.disabled=false;yes.textContent=t.removeConfirm;msg.textContent=t[r.error.message]||t.offline;return}
        setMember(null);showDeleted(p);
      };
    };
  }
  async function showMemberAgain(){var c=await db.rpc('public_loyalty_card',{p_public_token:token,p_member_token:getMember()});if(!c.error&&c.data){showMember(program,one(c.data),false);var d=root.querySelector('.cp-data');if(d)d.open=true}else error(t.offline)}

  function showDeleted(p){
    root.innerHTML=shell(p,0,'<div class="cp-done">'+icon('check')+'<h2>'+t.deletedTitle+'</h2><p>'+t.deletedText+'</p>'+(p.status==='active'?'<button class="cp-button" type="button" data-new>'+t.back+'</button>':'')+'</div>');
    var b=root.querySelector('[data-new]');if(b)b.onclick=function(){showForm(p)};
    history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+'&view=1');
  }

  function showForm(p,values){
    values=values||{};var bonus=Number(p.welcome_bonus_points)||0;
    root.innerHTML=shell(p,0,'<h2>'+t.create+'</h2><p class="cp-lead">'+t.free+'</p>'+(bonus>0?'<p class="cp-pill">'+icon('gift')+'<span>'+t.bonusPill(bonus)+'</span></p>':'')+'<div data-ref-gift></div>'
      +'<form data-enroll novalidate>'+field(t.first,'<input name="full_name" autocomplete="name" autocapitalize="words" required minlength="2" maxlength="120" placeholder="'+e(t.namePh)+'" value="'+e(values.full_name||'')+'">')
      +field(t.email,'<input name="email" type="email" inputmode="email" autocomplete="email" required value="'+e(values.email||'')+'">')+phoneField(values.phone_raw)
      +'<label class="cp-check"><input type="checkbox" name="consent" required><span>'+t.consent+'</span></label><button class="cp-button" type="submit">'+t.submit+'</button><div class="cp-message" data-message role="alert"></div></form>'
      +'<p class="cp-switch">'+t.have+' <button class="cp-link" type="button" data-have>'+t.haveLink+'</button></p>');
    var f=root.querySelector('[data-enroll]'),msg=f.querySelector('[data-message]');
    // Arrived from a friend's link: show who offers the stamp.
    if(refCode&&p.referral_enabled)db.rpc('public_loyalty_referrer',{p_public_token:token,p_ref:refCode}).then(function(x){var d=one(x.data),slot=root.querySelector('[data-ref-gift]');if(d&&d.first_name&&slot)slot.innerHTML='<div class="cp-gift cp-ref-gift">'+icon('users')+'<p>'+t.referGift(e(d.first_name))+'</p></div>'},function(){});
    bindPhone(f);root.querySelector('[data-have]').onclick=function(){showFind(p,{email:f.elements.email.value})};
    f.onsubmit=async function(ev){
      ev.preventDefault();msg.textContent='';
      var phone=phoneValue(f),phoneInput=f.elements.phone;if(phoneInput)phoneInput.setCustomValidity(phone===null?t.phoneInvalid:'');
      if(!f.reportValidity())return;
      // One "full name" field: the first word is the first name, the rest the last name.
      var b=f.querySelector('[type=submit]'),v=Object.fromEntries(new FormData(f)),parts=String(v.full_name||'').trim().split(/\s+/);b.disabled=true;b.textContent=t.creating;
      var r=await db.rpc('public_enroll_loyalty',Object.assign({p_device:[screen.width,screen.height,window.devicePixelRatio,navigator.language].join('x'),p_public_token:token,p_first_name:parts[0]||'',p_email:v.email,p_last_name:parts.slice(1).join(' ')||null,p_phone:phone||null,p_email_marketing:false,p_sms_marketing:false,p_policy_version:'2026-12-09'},await knownPosition(p)));
      var err=rpcError(r);
      if(err){
        b.disabled=false;b.textContent=t.retry;
        if(err==='email_exists'){msg.innerHTML=t.email_exists+' <button class="cp-link" type="button" data-recover>'+t.email_exists_action+'</button>';msg.querySelector('[data-recover]').onclick=function(){showFind(p,{email:v.email,send:true})};return}
        if(err==='phone_exists'){msg.innerHTML=t.phone_exists+' <button class="cp-link" type="button" data-recover>'+t.phone_exists_action+'</button>';msg.querySelector('[data-recover]').onclick=function(){showFind(p,{})};return}
        msg.textContent=err==='programme_unavailable'?t.unavailable:t[err]||t.failed;return;
      }
      // Enrolment already counts today's visit.
      var m=one(r.data);setMember(m.member_token);
      if(refCode&&p.referral_enabled){try{var ref=await db.rpc('public_loyalty_set_referrer',{p_public_token:token,p_member_token:m.member_token,p_ref:refCode});var d=one(ref.data);if(d&&!d.error){m=Object.assign({},m,d,{visit:m.visit,member_token:m.member_token,is_new:m.is_new,welcome_bonus:m.welcome_bonus})}}catch(x){}refCode=null}
      showMember(p,m,m.is_new);
    };
  }

  // A new phone: the card is restored with a code sent to the e-mail of the card.
  function showFind(p,opts){
    opts=opts||{};
    root.innerHTML=shell(p,0,back(t.back)+'<div class="cp-step-icon">'+icon('mail')+'</div><h2>'+t.find+'</h2><p class="cp-lead">'+t.findText+'</p><form data-find novalidate>'+field(t.email,'<input name="email" type="email" inputmode="email" autocomplete="email" required value="'+e(opts.email||'')+'">')+'<button class="cp-button" type="submit">'+t.sendCode+'</button><div class="cp-message" data-message role="alert"></div></form>');
    var f=root.querySelector('[data-find]'),b=f.querySelector('button'),msg=f.querySelector('[data-message]');
    root.querySelector('[data-back]').onclick=function(){showForm(p,{email:f.elements.email.value})};
    f.onsubmit=async function(ev){
      ev.preventDefault();msg.textContent='';
      var email=f.elements.email.value.trim();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)){msg.textContent=t.invalid_email;f.elements.email.focus();return}
      b.disabled=true;b.textContent=t.sending;
      if(await sendCode(email))return showCode(p,email);
      msg.textContent=t.send_failed;b.disabled=false;b.textContent=t.sendCode;
    };
    if(opts.send&&opts.email)f.requestSubmit();else f.elements.email.focus();
  }
  async function sendCode(email){
    try{var r=await db.functions.invoke('loyalty-card-recovery',{body:{public_token:token,email:email,lang:english?'en':'fr'}});return !r.error}catch(x){return false}
  }
  function showCode(p,email){
    root.innerHTML=shell(p,0,back(t.changeEmail)+'<div class="cp-step-icon">'+icon('mail')+'</div><h2>'+t.codeTitle+'</h2><p class="cp-lead">'+t.codeText(e(email))+'</p><form data-code novalidate>'+field(t.code,'<input class="cp-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="••••••">')+'<button class="cp-button" type="submit">'+t.verify+'</button><div class="cp-message" data-message role="alert"></div></form><p class="cp-switch"><button class="cp-link" type="button" data-resend disabled></button></p>');
    var f=root.querySelector('[data-code]'),input=f.elements.code,b=f.querySelector('[type=submit]'),msg=f.querySelector('[data-message]'),resend=root.querySelector('[data-resend]'),timer;
    root.querySelector('[data-back]').onclick=function(){clearInterval(timer);showFind(p,{email:email})};
    function countdown(){var s=30;resend.disabled=true;resend.textContent=t.resendIn(s);clearInterval(timer);timer=setInterval(function(){s--;if(s<=0){clearInterval(timer);resend.disabled=false;resend.textContent=t.resend}else resend.textContent=t.resendIn(s)},1000)}
    countdown();input.focus();
    input.oninput=function(){input.value=input.value.replace(/\D/g,'').slice(0,6);if(input.value.length===6)f.requestSubmit()};
    resend.onclick=async function(){resend.disabled=true;msg.textContent='';if(await sendCode(email)){countdown();msg.className='cp-message is-success';msg.textContent=t.codeTitle}else{msg.className='cp-message';msg.textContent=t.send_failed;resend.disabled=false}};
    f.onsubmit=async function(ev){
      ev.preventDefault();msg.className='cp-message';msg.textContent='';
      if(input.value.length!==6){msg.textContent=t.code_invalid;input.focus();return}
      b.disabled=true;b.textContent=t.verifying;
      var r=await db.rpc('public_loyalty_recover',Object.assign({p_public_token:token,p_email:email,p_code:input.value},await knownPosition(p))),err=rpcError(r);
      if(err||!r.data){msg.textContent=err==='programme_unavailable'?t.unavailable:t[err]||t.offline;b.disabled=false;b.textContent=t.verify;input.select();return}
      clearInterval(timer);var m=one(r.data);setMember(m.member_token);showMember(p,m,false);
    };
  }

  // Short link sbmarketing.fr/carte/<shop>: the shop's name is turned into the card's token.
  var shop=params.get('shop');
  if(!token&&shop&&/^[a-z0-9-]{1,60}$/i.test(shop)){
    try{var sr=await db.rpc('public_loyalty_resolve',{p_slug:shop.toLowerCase()}),sd=one(sr.data);if(sd&&sd.public_token){token=sd.public_token;key='sb_loyalty_member_'+token;history.replaceState(null,'',location.pathname+'?token='+encodeURIComponent(token)+(refCode?'&ref='+encodeURIComponent(refCode):''))}}catch(x){}
  }
  if(!token){error(t.incomplete);return}
  // The news is optional: if it cannot be read, the card works without it.
  var loaded=await Promise.all([db.rpc('get_public_loyalty_program',{p_public_token:token}),db.rpc('public_loyalty_news',{p_public_token:token}).then(function(x){return x},function(){return{}})]);
  var r=loaded[0];news=loaded[1]&&!loaded[1].error?one(loaded[1].data):null;
  if(r.error){error(t.offline);return}
  var program=one(r.data),p=program;if(!p){error(t.unavailable);return}
  var member=getMember();
  if(member){
    // A paused programme still shows the card but counts nothing.
    var count=!viewOnly&&p.status==='active';
    var c=await db.rpc(count?'public_loyalty_scan':'public_loyalty_card',Object.assign({p_public_token:token,p_member_token:member},count?await knownPosition(p):{}));
    if(c.error){error(t.offline);return}
    if(c.data){setMember(member);showMember(p,one(c.data),false);return}
    setMember(null); // the card no longer exists
  }
  if(p.status!=='active'){error(t.unavailable);return}
  showForm(p);
})();
