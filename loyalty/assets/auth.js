(function () {
  'use strict';
  var config = window.SB_SUPABASE;
  var form = document.querySelector('[data-login-form]');
  var message = document.querySelector('[data-message]');
  var regForm = document.querySelector('[data-register-form]');
  var regMessage = document.querySelector('[data-register-message]');

  // FR / EN language switcher synced with StamupAnimatedLogo
  var I18N = {
    fr: {
      tabLogin: 'Connexion',
      tabRegister: 'Inscrire mon commerce',
      googleBtn: 'Continuer avec Google',
      orDivider: 'ou',
      switchLoginBtn: 'Se connecter avec cet e-mail →',
      helpPrefix: 'Besoin d’aide ?',
      helpLink: 'Contacter Stamup',
      loginTitle: 'Bienvenue',
      loginSub: 'Connectez-vous à votre espace Stamup.',
      emailLabel: 'Adresse e-mail',
      passwordLabel: 'Mot de passe',
      loginBtn: 'Accéder à mon espace',
      loginBusy: 'Connexion…',
      magicBtn: 'Recevoir un lien de connexion par e-mail',
      magicSent: 'Lien de connexion envoyé par e-mail ✓ Ouvrez-le pour accéder directement à votre espace.',
      magicErr: 'Aucun compte trouvé avec cet e-mail ou envoi impossible.',
      forgotBtn: 'Mot de passe oublié ?',
      regTitle: 'Inscrire mon commerce',
      regSub: 'Créez votre compte en quelques secondes — vous choisirez votre activité et votre mot de passe sur le tableau de bord.',
      bizLabel: 'Nom du commerce *',
      bizPh: 'Ex. Boulangerie du Port',
      emailReqLabel: 'Adresse e-mail *',
      phoneLabel: 'Téléphone *',
      countrySearchPh: 'Rechercher pays ou indicatif… (+33, Maroc…)',
      locLabel: 'Localisation / Ville *',
      locPh: 'Ex. Nice, France',
      detectBtn: '📍 Détecter',
      detecting: 'Recherche…',
      locOk: 'Position détectée ✓',
      locDenied: 'Position refusée : saisissez simplement votre ville.',
      regBtn: 'Créer mon espace',
      regBusy: 'Création de votre espace…',
      regOpen: 'Ouverture du tableau de bord…',
      foot: 'Session sécurisée · enregistrée automatiquement sur cet appareil.',
      badCreds: 'E-mail ou mot de passe incorrect.',
      enterEmailFirst: 'Saisissez d’abord votre adresse e-mail.',
      resetSent: 'Lien de réinitialisation envoyé par e-mail.',
      resetErr: 'Impossible d’envoyer le lien pour le moment.',
      regErr: 'Inscription impossible pour le moment.',
    },
    en: {
      tabLogin: 'Sign in',
      tabRegister: 'Register business',
      googleBtn: 'Continue with Google',
      orDivider: 'or',
      switchLoginBtn: 'Sign in with this email →',
      helpPrefix: 'Need help?',
      helpLink: 'Contact Stamup',
      loginTitle: 'Welcome back',
      loginSub: 'Sign in to access your Stamup workspace.',
      emailLabel: 'Email address',
      passwordLabel: 'Password',
      loginBtn: 'Sign in',
      loginBusy: 'Signing in…',
      magicBtn: 'Email me a sign-in link',
      magicSent: 'Sign-in link sent ✓ Open it from your inbox to enter your dashboard.',
      magicErr: 'No account found for this email or unable to send link.',
      forgotBtn: 'Forgot password?',
      regTitle: 'Register your business',
      regSub: 'Create your account in seconds — you will pick your business type and password on the dashboard.',
      bizLabel: 'Business name *',
      bizPh: 'e.g. Harbor Bakery',
      emailReqLabel: 'Email address *',
      phoneLabel: 'Phone number *',
      countrySearchPh: 'Search country or code… (+33, France…)',
      locLabel: 'Location / City *',
      locPh: 'e.g. Nice, France',
      detectBtn: '📍 Detect',
      detecting: 'Detecting…',
      locOk: 'Location detected ✓',
      locDenied: 'Location denied — please type your city manually.',
      regBtn: 'Create my workspace',
      regBusy: 'Creating your workspace…',
      regOpen: 'Opening your dashboard…',
      foot: 'Secure session · stays signed in automatically on this device.',
      badCreds: 'Incorrect email or password.',
      enterEmailFirst: 'Please enter your email address first.',
      resetSent: 'Password reset link sent by email.',
      resetErr: 'Could not send reset link right now.',
      regErr: 'Could not complete registration right now.',
    },
  };

  var curLang = 'fr';
  try {
    var qpLang = new URLSearchParams(location.search).get('lang');
    var savedLang = localStorage.getItem('sb-lang');
    if (qpLang && /^en/i.test(qpLang)) curLang = 'en';
    else if (savedLang && /^en/i.test(savedLang)) curLang = 'en';
  } catch (e) {}

  function applyLang(next) {
    curLang = next === 'en' ? 'en' : 'fr';
    try { localStorage.setItem('sb-lang', curLang); } catch (e) {}
    document.documentElement.lang = curLang;
    var dict = I18N[curLang];
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.dataset.i18n;
      if (dict[k]) el.textContent = dict[k];
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var k = el.dataset.i18nPh;
      if (dict[k]) el.placeholder = dict[k];
    });
    document.querySelectorAll('[data-lang-btn]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.langBtn === curLang));
    });
    if (window.StamupAnimatedLogo && window.StamupAnimatedLogo.setLang) {
      window.StamupAnimatedLogo.setLang(curLang);
    }
  }
  document.querySelectorAll('[data-lang-btn]').forEach(function (b) {
    b.addEventListener('click', function () { applyLang(b.dataset.langBtn); });
  });
  applyLang(curLang);

  // Tab switcher: Connexion / Inscrire mon commerce
  var tabs = document.querySelectorAll('[data-auth-tab]');
  var panes = document.querySelectorAll('[data-auth-pane]');
  function setTab(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.authTab === name)); });
    panes.forEach(function (p) { p.hidden = p.dataset.authPane !== name; });
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () { setTab(t.dataset.authTab); });
  });
  if (location.hash === '#register') setTab('register');

  // Searchable country flag & dial code picker + auto-detection
  var COUNTRIES = [
    ['FR', 'France', '+33', '🇫🇷'],
    ['MA', 'Maroc', '+212', '🇲🇦'],
    ['BE', 'Belgique', '+32', '🇧🇪'],
    ['CH', 'Suisse', '+41', '🇨🇭'],
    ['LU', 'Luxembourg', '+352', '🇱🇺'],
    ['MC', 'Monaco', '+377', '🇲🇨'],
    ['DZ', 'Algérie', '+213', '🇩🇿'],
    ['TN', 'Tunisie', '+216', '🇹🇳'],
    ['CA', 'Canada', '+1', '🇨🇦'],
    ['US', 'États-Unis', '+1', '🇺🇸'],
    ['GB', 'Royaume-Uni', '+44', '🇬🇧'],
    ['ES', 'Espagne', '+34', '🇪🇸'],
    ['IT', 'Italie', '+39', '🇮🇹'],
    ['DE', 'Allemagne', '+49', '🇩🇪'],
    ['PT', 'Portugal', '+351', '🇵🇹'],
    ['NL', 'Pays-Bas', '+31', '🇳🇱'],
    ['AE', 'Émirats arabes unis', '+971', '🇦🇪'],
    ['SA', 'Arabie saoudite', '+966', '🇸🇦'],
    ['QA', 'Qatar', '+974', '🇶🇦'],
    ['TR', 'Turquie', '+90', '🇹🇷'],
    ['SN', 'Sénégal', '+221', '🇸🇳'],
    ['CI', 'Côte d’Ivoire', '+225', '🇨🇮'],
    ['CM', 'Cameroun', '+237', '🇨🇲'],
    ['IE', 'Irlande', '+353', '🇮🇪'],
    ['AT', 'Autriche', '+43', '🇦🇹'],
    ['SE', 'Suède', '+46', '🇸🇪'],
    ['NO', 'Norvège', '+47', '🇳🇴'],
    ['DK', 'Danemark', '+45', '🇩🇰'],
    ['PL', 'Pologne', '+48', '🇵🇱'],
    ['GR', 'Grèce', '+30', '🇬🇷'],
    ['BR', 'Brésil', '+55', '🇧🇷'],
    ['MX', 'Mexique', '+52', '🇲🇽'],
    ['AU', 'Australie', '+61', '🇦🇺'],
    ['JP', 'Japon', '+81', '🇯🇵'],
    ['IN', 'Inde', '+91', '🇮🇳'],
  ];

  var TZ_TO_CC = {
    'Europe/Paris': 'FR', 'Africa/Casablanca': 'MA', 'Europe/Brussels': 'BE',
    'Europe/Zurich': 'CH', 'Europe/Luxembourg': 'LU', 'Europe/Monaco': 'MC',
    'Africa/Algiers': 'DZ', 'Africa/Tunis': 'TN', 'Europe/London': 'GB',
    'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Berlin': 'DE',
    'Europe/Lisbon': 'PT', 'Europe/Amsterdam': 'NL', 'Asia/Dubai': 'AE',
    'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA', 'Europe/Istanbul': 'TR',
    'America/Toronto': 'CA', 'America/Montreal': 'CA', 'America/New_York': 'US',
    'America/Los_Angeles': 'US', 'Africa/Dakar': 'SN', 'Africa/Abidjan': 'CI',
  };

  function detectCountryCode() {
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && TZ_TO_CC[tz]) return TZ_TO_CC[tz];
    } catch (e) {}
    var lang = (navigator.language || '').split('-')[1];
    if (lang && COUNTRIES.some(function (c) { return c[0] === lang.toUpperCase(); })) return lang.toUpperCase();
    return 'FR';
  }

  var selectedCountry = COUNTRIES.find(function (c) { return c[0] === detectCountryCode(); }) || COUNTRIES[0];
  var cBtn = document.querySelector('[data-country-btn]');
  var cFlag = document.querySelector('[data-country-flag]');
  var cDial = document.querySelector('[data-country-dial]');
  var cPop = document.querySelector('[data-country-pop]');
  var cSearch = document.querySelector('[data-country-search]');
  var cList = document.querySelector('[data-country-list]');

  function applyCountry(code) {
    var found = COUNTRIES.find(function (c) { return c[0] === String(code || '').toUpperCase(); });
    if (!found) return;
    selectedCountry = found;
    if (cFlag) cFlag.textContent = found[3];
    if (cDial) cDial.textContent = found[2];
  }

  function renderCountries(filter) {
    if (!cList) return;
    var q = String(filter || '').trim().toLowerCase();
    var matches = COUNTRIES.filter(function (c) {
      return !q || c[1].toLowerCase().indexOf(q) >= 0 || c[2].indexOf(q) >= 0 || c[0].toLowerCase().indexOf(q) >= 0;
    });
    cList.innerHTML = matches.length
      ? matches.map(function (c) {
          return '<button type="button" class="lp-country-item' + (c[0] === selectedCountry[0] ? ' is-active' : '') + '" data-pick-cc="' + c[0] + '"><span><i>' + c[3] + '</i> ' + c[1] + '</span><b>' + c[2] + '</b></button>';
        }).join('')
      : '<p style="margin:8px;font-size:12px;color:#6E6A5E">Aucun pays trouvé</p>';
    cList.querySelectorAll('[data-pick-cc]').forEach(function (b) {
      b.onclick = function () {
        applyCountry(b.dataset.pickCc);
        if (cPop) cPop.hidden = true;
        if (cBtn) cBtn.setAttribute('aria-expanded', 'false');
        if (regForm && regForm.elements.phone_local) regForm.elements.phone_local.focus();
      };
    });
  }

  applyCountry(selectedCountry[0]);
  if (cBtn && cPop) {
    cBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = cPop.hidden;
      cPop.hidden = !open;
      cBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        if (cSearch) cSearch.value = '';
        renderCountries('');
        if (cSearch) cSearch.focus();
      }
    });
    if (cSearch) {
      cSearch.addEventListener('input', function () { renderCountries(cSearch.value); });
      cSearch.addEventListener('keydown', function (ev) {
        var items = Array.prototype.slice.call(cList.querySelectorAll('[data-pick-cc]'));
        if (!items.length) return;
        var idx = items.findIndex(function (x) { return x.classList.contains('is-active'); });
        if (ev.key === 'ArrowDown') {
          ev.preventDefault();
          if (idx >= 0) items[idx].classList.remove('is-active');
          var next = items[(idx + 1) % items.length];
          next.classList.add('is-active'); next.scrollIntoView({ block: 'nearest' });
        } else if (ev.key === 'ArrowUp') {
          ev.preventDefault();
          if (idx >= 0) items[idx].classList.remove('is-active');
          var prev = items[(idx - 1 + items.length) % items.length];
          prev.classList.add('is-active'); prev.scrollIntoView({ block: 'nearest' });
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          (items[idx >= 0 ? idx : 0]).click();
        } else if (ev.key === 'Escape') {
          cPop.hidden = true; cBtn.setAttribute('aria-expanded', 'false'); cBtn.focus();
        }
      });
    }
    document.addEventListener('click', function (ev) {
      if (!cPop.hidden && !ev.target.closest('[data-phone-wrap]')) {
        cPop.hidden = true;
        cBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Smart phone auto-formatting & inline field validation (✓)
  var STRIP_ZERO_CC = ['FR', 'MA', 'BE', 'CH', 'GB', 'DE', 'IT', 'DZ', 'TN', 'NL', 'LU'];
  function formatLocalPhone(raw, cc) {
    var digits = String(raw || '').replace(/[^\d]/g, '');
    if (STRIP_ZERO_CC.indexOf(cc) >= 0 && digits.length > 1 && digits.charAt(0) === '0') {
      digits = digits.slice(1);
    }
    digits = digits.slice(0, 12);
    if (cc === 'FR' || cc === 'MA' || cc === 'BE' || cc === 'CH') {
      return digits.replace(/^(\d)(\d{2})(\d{2})?(\d{2})?(\d{2})?.*/, function (_, a, b, c, d, e) {
        return [a, b, c, d, e].filter(Boolean).join(' ');
      });
    }
    return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
  }

  function updateFieldValid(name) {
    if (!regForm || !regForm.elements[name]) return;
    var wrap = regForm.querySelector('[data-val-field="' + name + '"]');
    if (!wrap) return;
    var val = String(regForm.elements[name].value || '').trim();
    var ok = false;
    if (name === 'business_name' || name === 'location') ok = val.length >= 2;
    else if (name === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    else if (name === 'phone_local') ok = val.replace(/[^\d]/g, '').length >= 7;
    wrap.classList.toggle('is-valid', ok);
  }

  if (regForm) {
    ['business_name', 'email', 'location'].forEach(function (n) {
      if (regForm.elements[n]) {
        regForm.elements[n].addEventListener('input', function () { updateFieldValid(n); });
      }
    });
    if (regForm.elements.phone_local) {
      regForm.elements.phone_local.addEventListener('input', function () {
        var el = regForm.elements.phone_local;
        if (el.value.trim().charAt(0) !== '+') {
          el.value = formatLocalPhone(el.value, selectedCountry[0]);
        }
        updateFieldValid('phone_local');
      });
    }
  }

  // Live city autocomplete while typing (3+ chars, Open-Meteo Geocoding API) + arrow-key nav + clear (×)
  var detectedCoords = { lat: null, lng: null };
  var cityPop = document.querySelector('[data-city-pop]');
  var clearLocBtn = document.querySelector('[data-clear-loc]');
  var cityTimer = null;
  var cityActiveIdx = -1;
  function syncClearLoc() {
    if (clearLocBtn && regForm && regForm.elements.location) {
      clearLocBtn.hidden = !regForm.elements.location.value.trim();
    }
  }
  if (clearLocBtn && regForm && regForm.elements.location) {
    clearLocBtn.onclick = function () {
      regForm.elements.location.value = '';
      detectedCoords.lat = null;
      detectedCoords.lng = null;
      if (cityPop) cityPop.hidden = true;
      syncClearLoc();
      updateFieldValid('location');
      regForm.elements.location.focus();
    };
  }
  if (regForm && regForm.elements.location && cityPop) {
    var locInput = regForm.elements.location;
    locInput.addEventListener('input', function () {
      detectedCoords.lat = null;
      detectedCoords.lng = null;
      cityActiveIdx = -1;
      syncClearLoc();
      clearTimeout(cityTimer);
      var q = locInput.value.trim();
      if (q.length < 3) { cityPop.hidden = true; cityPop.innerHTML = ''; return; }
      cityTimer = setTimeout(async function () {
        try {
          var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=' + curLang + '&format=json';
          var res = await fetch(url);
          var data = await res.json();
          var list = (data && data.results) || [];
          if (!list.length || document.activeElement !== locInput) { cityPop.hidden = true; return; }
          cityPop.innerHTML = list.map(function (c, idx) {
            var sub = [c.admin1, c.country].filter(Boolean).join(', ');
            return '<button type="button" class="lp-city-item" data-city-idx="' + idx + '"><span>' + c.name + '</span><small>' + sub + '</small></button>';
          }).join('');
          cityActiveIdx = -1;
          cityPop.hidden = false;
          cityPop.querySelectorAll('[data-city-idx]').forEach(function (b) {
            b.onclick = function () {
              var c = list[Number(b.dataset.cityIdx)];
              if (!c) return;
              locInput.value = [c.name, c.country].filter(Boolean).join(', ');
              detectedCoords.lat = c.latitude;
              detectedCoords.lng = c.longitude;
              if (c.country_code) applyCountry(c.country_code);
              syncClearLoc();
              updateFieldValid('location');
              cityPop.hidden = true;
            };
          });
        } catch (e) {
          cityPop.hidden = true;
        }
      }, 280);
    });
    locInput.addEventListener('keydown', function (ev) {
      if (cityPop.hidden) return;
      var items = Array.prototype.slice.call(cityPop.querySelectorAll('[data-city-idx]'));
      if (!items.length) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (cityActiveIdx >= 0 && items[cityActiveIdx]) items[cityActiveIdx].classList.remove('is-active');
        cityActiveIdx = (cityActiveIdx + 1) % items.length;
        items[cityActiveIdx].classList.add('is-active');
        items[cityActiveIdx].scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (cityActiveIdx >= 0 && items[cityActiveIdx]) items[cityActiveIdx].classList.remove('is-active');
        cityActiveIdx = (cityActiveIdx - 1 + items.length) % items.length;
        items[cityActiveIdx].classList.add('is-active');
        items[cityActiveIdx].scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter' && cityActiveIdx >= 0 && items[cityActiveIdx]) {
        ev.preventDefault();
        items[cityActiveIdx].click();
      } else if (ev.key === 'Escape') {
        cityPop.hidden = true;
      }
    });
    document.addEventListener('click', function (ev) {
      if (!cityPop.hidden && !ev.target.closest('[data-loc-wrap]')) cityPop.hidden = true;
    });
  }

  // Location auto-detect (GPS + reverse geocoding) with manual typing always available
  var locBtn = document.querySelector('[data-detect-loc]');
  if (locBtn && regForm) {
    locBtn.addEventListener('click', function () {
      if (!navigator.geolocation) {
        show(regMessage, 'Géolocalisation indisponible : saisissez votre ville manuellement.');
        return;
      }
      locBtn.disabled = true;
      locBtn.textContent = 'Recherche…';
      show(regMessage, '');
      navigator.geolocation.getCurrentPosition(
        async function (pos) {
          detectedCoords.lat = pos.coords.latitude;
          detectedCoords.lng = pos.coords.longitude;
          try {
            var res = await fetch(
              'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' +
                encodeURIComponent(detectedCoords.lat) +
                '&longitude=' +
                encodeURIComponent(detectedCoords.lng) +
                '&localityLanguage=fr'
            );
            var geo = await res.json();
            var city = geo.city || geo.locality || geo.principalSubdivision || '';
            var country = geo.countryName || '';
            if (geo.countryCode) applyCountry(geo.countryCode);
            var label = [city, country].filter(Boolean).join(', ');
            if (label) {
              regForm.elements.location.value = label;
              syncClearLoc();
              updateFieldValid('location');
              show(regMessage, I18N[curLang].locOk, true);
            } else {
              regForm.elements.location.value = detectedCoords.lat.toFixed(4) + ', ' + detectedCoords.lng.toFixed(4);
              syncClearLoc();
              updateFieldValid('location');
            }
          } catch (e) {
            regForm.elements.location.value = detectedCoords.lat.toFixed(4) + ', ' + detectedCoords.lng.toFixed(4);
            updateFieldValid('location');
          }
          locBtn.disabled = false;
          locBtn.textContent = I18N[curLang].detectBtn;
        },
        function () {
          locBtn.disabled = false;
          locBtn.textContent = I18N[curLang].detectBtn;
          show(regMessage, I18N[curLang].locDenied);
          regForm.elements.location.focus();
        },
        { enableHighAccuracy: false, timeout: 10000 }
      );
    });
  }

  if (!config || !window.supabase) {
    if (message) message.textContent = 'Configuration indisponible.';
    return;
  }

  var client = window.supabase.createClient(config.url, config.key, {
    auth: { persistSession: true, detectSessionInUrl: true },
  });

  function show(el, text, ok) {
    if (!el) return;
    el.textContent = text;
    el.style.color = ok ? '#15803D' : '';
  }

  async function enter() {
    var role = await client.rpc('is_platform_admin');
    location.replace(role.data === true ? '/loyalty/admin/' : '/loyalty/dashboard/');
  }

  // One-tap Google OAuth login/registration
  var googleBtn = document.querySelector('[data-google-auth]');
  if (googleBtn) {
    googleBtn.addEventListener('click', async function () {
      googleBtn.disabled = true;
      var r = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + '/loyalty/dashboard/' },
      });
      if (r.error) {
        googleBtn.disabled = false;
        var activeMsg = document.querySelector('[data-auth-pane="login"]').hidden ? regMessage : message;
        show(activeMsg, r.error.message || 'Google sign-in unavailable.');
      }
    });
  }

  // Smart "Already Have an Account" switch button
  var switchLoginBtn = document.querySelector('[data-switch-login]');
  if (switchLoginBtn && form && regForm) {
    switchLoginBtn.addEventListener('click', function () {
      var em = String(regForm.elements.email.value || '').trim();
      setTab('login');
      if (em && form.elements.email) form.elements.email.value = em;
      if (form.elements.password) form.elements.password.focus();
      switchLoginBtn.hidden = true;
    });
  }

  // Already signed in? Go straight to dashboard automatically!
  client.auth.getSession().then(function (result) {
    if (result.data && result.data.session) enter();
  });

  if (form) {
    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = form.querySelector('[type=submit]');
      var data = new FormData(form);
      button.disabled = true;
      button.textContent = 'Connexion…';
      show(message, '');
      var result = await client.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password')),
      });
      if (result.error) {
        show(message, 'E-mail ou mot de passe incorrect.');
        button.disabled = false;
        button.textContent = 'Accéder à mon espace';
        return;
      }
      enter();
    });
  }

  var magicBtn = document.querySelector('[data-magic-link]');
  if (magicBtn && form) {
    magicBtn.addEventListener('click', async function () {
      var email = form.elements.email.value.trim();
      if (!email) {
        show(message, I18N[curLang].enterEmailFirst);
        form.elements.email.focus();
        return;
      }
      magicBtn.disabled = true;
      var result = await client.auth.signInWithOtp({
        email: email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: location.origin + '/loyalty/dashboard/',
        },
      });
      magicBtn.disabled = false;
      show(message, result.error ? I18N[curLang].magicErr : I18N[curLang].magicSent, !result.error);
    });
  }

  var resetBtn = document.querySelector('[data-reset]');
  if (resetBtn && form) {
    resetBtn.addEventListener('click', async function () {
      var email = form.elements.email.value.trim();
      if (!email) {
        show(message, 'Saisissez d’abord votre adresse e-mail.');
        form.elements.email.focus();
        return;
      }
      resetBtn.disabled = true;
      var result = await client.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + '/loyalty/',
      });
      resetBtn.disabled = false;
      show(
        message,
        result.error
          ? 'Impossible d’envoyer le lien pour le moment.'
          : 'Lien de réinitialisation envoyé par e-mail.',
        !result.error
      );
    });
  }

  if (regForm) {
    regForm.addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = regForm.querySelector('[type=submit]');
      var data = new FormData(regForm);
      var rawPhone = String(data.get('phone_local') || '').trim();
      var fullPhone = rawPhone.charAt(0) === '+' ? rawPhone : (selectedCountry[2] + ' ' + rawPhone.replace(/^0+/, ''));
      var isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

      button.disabled = true;
      button.textContent = I18N[curLang].regBusy;
      show(regMessage, '');
      if (switchLoginBtn) switchLoginBtn.hidden = true;

      var res = await client.functions.invoke('loyalty-self-register', {
        body: {
          business_name: String(data.get('business_name') || '').trim(),
          email: String(data.get('email') || '').trim().toLowerCase(),
          phone: fullPhone,
          location: String(data.get('location') || '').trim(),
          latitude: detectedCoords.lat,
          longitude: detectedCoords.lng,
          source: isNative ? 'mobile_app_register' : 'web_login_register',
        },
      });

      var payload = res.data || {};
      if (res.error && !payload.error && res.error.context && typeof res.error.context.json === 'function') {
        try { payload = await res.error.context.json(); } catch (e) {}
      }
      if (res.error || payload.ok === false || payload.error || !payload.hashed_token) {
        var errMsg = payload.error || (res.error && res.error.message) || I18N[curLang].regErr;
        show(regMessage, errMsg);
        if (switchLoginBtn && /existe déjà|already|registered/i.test(errMsg)) {
          switchLoginBtn.hidden = false;
        }
        button.disabled = false;
        button.textContent = I18N[curLang].regBtn;
        return;
      }

      // Exchange one-time token for a persistent session, then redirect straight to dashboard to set password once.
      button.textContent = I18N[curLang].regOpen;
      var otp = await client.auth.verifyOtp({ token_hash: payload.hashed_token, type: 'magiclink' });
      if (otp.error) {
        show(regMessage, I18N[curLang].regErr);
        button.disabled = false;
        button.textContent = I18N[curLang].regBtn;
        return;
      }
      enter();
    });
  }
})();
