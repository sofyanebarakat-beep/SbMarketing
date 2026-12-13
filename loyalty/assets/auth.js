(function () {
  'use strict';
  var config = window.SB_SUPABASE;
  var form = document.querySelector('[data-login-form]');
  var message = document.querySelector('[data-message]');
  var regForm = document.querySelector('[data-register-form]');
  var regMessage = document.querySelector('[data-register-message]');
  var intro = document.querySelector('[data-bloom-intro]');

  // Dismiss wing-by-wing Butterfly Bloom intro after animation (or tap to skip)
  function hideIntro() {
    if (!intro || intro.classList.contains('is-done')) return;
    intro.classList.add('is-done');
    setTimeout(function () { if (intro && intro.parentNode) intro.remove(); }, 500);
  }
  if (intro) {
    intro.addEventListener('click', hideIntro);
    setTimeout(hideIntro, 2050);
  }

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
    if (cSearch) cSearch.addEventListener('input', function () { renderCountries(cSearch.value); });
    document.addEventListener('click', function (ev) {
      if (!cPop.hidden && !ev.target.closest('[data-phone-wrap]')) {
        cPop.hidden = true;
        cBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Location auto-detect (GPS + reverse geocoding) with manual typing always available
  var detectedCoords = { lat: null, lng: null };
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
              show(regMessage, 'Position détectée ✓', true);
            } else {
              regForm.elements.location.value = detectedCoords.lat.toFixed(4) + ', ' + detectedCoords.lng.toFixed(4);
            }
          } catch (e) {
            regForm.elements.location.value = detectedCoords.lat.toFixed(4) + ', ' + detectedCoords.lng.toFixed(4);
          }
          locBtn.disabled = false;
          locBtn.textContent = '📍 Détecter';
        },
        function () {
          locBtn.disabled = false;
          locBtn.textContent = '📍 Détecter';
          show(regMessage, 'Position refusée : saisissez simplement votre ville.');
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
      button.textContent = 'Création de votre espace…';
      show(regMessage, '');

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
      if (res.error || payload.error || !payload.hashed_token) {
        var errMsg = payload.error || (res.error && res.error.message) || 'Inscription impossible pour le moment.';
        show(regMessage, errMsg);
        button.disabled = false;
        button.textContent = 'Créer mon espace';
        return;
      }

      // Exchange one-time token for a persistent session, then redirect straight to dashboard to set password once.
      button.textContent = 'Ouverture du tableau de bord…';
      var otp = await client.auth.verifyOtp({ token_hash: payload.hashed_token, type: 'magiclink' });
      if (otp.error) {
        show(regMessage, 'Compte créé, connectez-vous maintenant.');
        button.disabled = false;
        button.textContent = 'Créer mon espace';
        return;
      }
      enter();
    });
  }
})();
