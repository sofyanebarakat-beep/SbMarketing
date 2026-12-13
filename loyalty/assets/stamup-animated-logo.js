// Reusable Stamup Butterfly Bloom Animated Logo component (GSAP + official Stamup SVG).
// Usage: window.StamupAnimatedLogo.mount(element, { lang: 'fr' | 'en' })
(function (global) {
  'use strict';

  var COPY = {
    fr: {
      steps: ['Connecter.', 'Tamponner.', 'Fleurir.', 'Grandir.'],
      wordmark: 'stamup',
      tagline: 'Chaque tampon fait grandir votre commerce.',
      aria: 'Stamup — Chaque tampon fait grandir votre commerce.',
    },
    en: {
      steps: ['Connect.', 'Stamp.', 'Bloom.', 'Grow.'],
      wordmark: 'stamup',
      tagline: 'Every stamp grows your business.',
      aria: 'Stamup — Every stamp grows your business.',
    },
  };

  function resolveLang(explicit) {
    if (explicit && /^en/i.test(explicit)) return 'en';
    if (explicit && /^fr/i.test(explicit)) return 'fr';
    try {
      var qp = new URLSearchParams(global.location.search).get('lang');
      if (qp && /^en/i.test(qp)) return 'en';
      if (qp && /^fr/i.test(qp)) return 'fr';
      var stored = global.localStorage && (global.localStorage.getItem('sb-lang') || global.localStorage.getItem('lang'));
      if (stored && /^en/i.test(stored)) return 'en';
      if (stored && /^fr/i.test(stored)) return 'fr';
    } catch (e) {}
    var docLang = (global.document && global.document.documentElement && global.document.documentElement.lang) || 'fr';
    return /^en/i.test(docLang) ? 'en' : 'fr';
  }

  function injectStyles() {
    if (global.document.getElementById('stamup-animated-logo-css')) return;
    var style = global.document.createElement('style');
    style.id = 'stamup-animated-logo-css';
    style.textContent =
      '.sal-root{display:flex;flex-direction:column;align-items:center;text-align:center;user-select:none;width:100%}' +
      '.sal-icon-stage{position:relative;width:104px;height:82px;display:grid;place-items:center;margin-bottom:4px;cursor:pointer;border:0;background:transparent;padding:0;transition:transform .18s ease}' +
      '.sal-icon-stage:hover{transform:scale(1.04)}' +
      '.sal-icon-stage:active{transform:scale(.97)}' +
      '.sal-svg{width:88px;height:66px;overflow:visible;display:block}' +
      '.sal-ripple{fill:none;stroke:#F1CA4B;stroke-width:2.2;opacity:0;transform-box:fill-box;transform-origin:center}' +
      '.sal-petal{fill:#F1CA4B;stroke:#171717;stroke-width:0;transform-box:fill-box}' +
      '.sal-text-stage{position:relative;width:100%;height:62px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start}' +
      '.sal-step-word{position:absolute;top:6px;left:0;right:0;margin:0;font-family:"Plus Jakarta Sans",Inter,system-ui,sans-serif;font-size:21px;font-weight:800;letter-spacing:-.02em;color:#171717;opacity:0}' +
      '.sal-final{display:flex;flex-direction:column;align-items:center;gap:4px}' +
      '.sal-wordmark{margin:0;font-family:"Plus Jakarta Sans",Inter,system-ui,sans-serif;font-size:32px;font-weight:800;letter-spacing:-.035em;line-height:1.05;color:#171717;opacity:0}' +
      '.sal-wordmark i{font-style:normal;color:#F1CA4B}' +
      '.sal-tagline{margin:0;font-family:Inter,system-ui,sans-serif;font-size:12.5px;font-weight:500;line-height:1.35;color:#6B675C;opacity:0}';
    global.document.head.appendChild(style);
  }

  function mount(target, options) {
    var el = typeof target === 'string' ? global.document.querySelector(target) : target;
    if (!el || el.dataset.salMounted === '1') return null;
    el.dataset.salMounted = '1';
    injectStyles();

    var lang = resolveLang(options && options.lang);
    var copy = COPY[lang] || COPY.fr;

    // Official Stamup butterfly geometry split into its 4 petals + 2 discreet NFC ripple rings.
    el.innerHTML =
      '<div class="sal-root" role="img" aria-label="' + copy.aria + '">' +
        '<button type="button" class="sal-icon-stage" data-sal-replay title="' + (lang === 'en' ? 'Replay animation' : 'Rejouer l’animation') + '" aria-label="' + (lang === 'en' ? 'Replay Stamup animation' : 'Rejouer l’animation Stamup') + '">' +
          '<svg class="sal-svg" viewBox="0 0 160 120" aria-hidden="true">' +
            '<circle class="sal-ripple sal-r1" cx="80" cy="60" r="20"/>' +
            '<circle class="sal-ripple sal-r2" cx="80" cy="60" r="20"/>' +
            '<path class="sal-petal sal-p1" d="M76 57C25 57 8 25 25 10C46 -8 76 20 76 57Z"/>' +
            '<path class="sal-petal sal-p2" d="M84 57C135 57 152 25 135 10C114 -8 84 20 84 57Z"/>' +
            '<path class="sal-petal sal-p3" d="M76 64C25 58 16 92 37 105C59 118 76 86 76 64Z"/>' +
            '<path class="sal-petal sal-p4" d="M84 64C135 58 144 92 123 105C101 118 84 86 84 64Z"/>' +
          '</svg>' +
        '</button>' +
        '<div class="sal-text-stage">' +
          '<p class="sal-step-word" data-sal-step></p>' +
          '<div class="sal-final">' +
            '<p class="sal-wordmark" data-sal-wordmark>' + copy.wordmark + '<i>.</i></p>' +
            '<p class="sal-tagline" data-sal-tagline>' + copy.tagline + '</p>' +
          '</div>' +
        '</div>' +
      '</div>';

    var petals = [
      el.querySelector('.sal-p1'),
      el.querySelector('.sal-p2'),
      el.querySelector('.sal-p3'),
      el.querySelector('.sal-p4'),
    ];
    var origins = ['100% 100%', '0% 100%', '100% 0%', '0% 0%'];
    var startRot = [-16, 16, 14, -14];
    var r1 = el.querySelector('.sal-r1');
    var r2 = el.querySelector('.sal-r2');
    var stepWord = el.querySelector('[data-sal-step]');
    var wordmark = el.querySelector('[data-sal-wordmark]');
    var tagline = el.querySelector('[data-sal-tagline]');

    var reduced =
      global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var gsap = global.gsap;

    function showFinalStatic() {
      petals.forEach(function (p) {
        p.style.opacity = '1';
        p.style.transform = 'none';
      });
      if (stepWord) stepWord.style.opacity = '0';
      if (wordmark) wordmark.style.opacity = '1';
      if (tagline) tagline.style.opacity = '1';
    }

    if (reduced || !gsap) {
      showFinalStatic();
      return { setLang: updateLang };
    }

    // Initial hidden states for petals & final lockup (zero layout shift).
    petals.forEach(function (p, i) {
      gsap.set(p, {
        opacity: 0,
        scale: 0.12,
        rotation: startRot[i],
        transformOrigin: origins[i],
      });
    });
    gsap.set([wordmark, tagline, stepWord], { opacity: 0, y: 8 });
    gsap.set([r1, r2], { opacity: 0, scale: 0.45, transformOrigin: '50% 50%' });

    var tl = gsap.timeline({ defaults: { ease: 'power2.out' } });

    function addRipple(at) {
      tl.fromTo(
        r1,
        { opacity: 0.48, scale: 0.45 },
        { opacity: 0, scale: 2.35, duration: 1.15, ease: 'power2.out' },
        at
      );
      tl.fromTo(
        r2,
        { opacity: 0.3, scale: 0.45 },
        { opacity: 0, scale: 2.8, duration: 1.3, ease: 'power2.out' },
        at + 0.16
      );
    }

    var currentStepIdx = -1;
    // 0-2s: Petal 1 + Connecter. / Connect.
    // 2-4s: Petal 2 + Tamponner. / Stamp.
    // 4-6s: Petal 3 + Fleurir. / Bloom.
    // 6-8s: Petal 4 + Grandir. / Grow.
    for (var i = 0; i < 4; i++) {
      (function (idx) {
        var t = idx * 2;
        tl.to(
          petals[idx],
          {
            opacity: 1,
            scale: 1,
            rotation: 0,
            duration: 1.15,
            ease: 'elastic.out(1, 0.58)',
          },
          t
        );
        addRipple(t + 0.05);
        tl.call(
          function () {
            currentStepIdx = idx;
            if (stepWord) stepWord.textContent = (COPY[lang] || COPY.fr).steps[idx];
          },
          null,
          t
        );
        tl.fromTo(
          stepWord,
          { opacity: 0, y: 8 },
          { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' },
          t + 0.08
        );
        tl.to(
          stepWord,
          { opacity: 0, y: -6, duration: 0.38, ease: 'power2.in' },
          t + 1.56
        );
      })(i);
    }

    // 8-9.5s: Reveal stamup. wordmark + gentle completion ripple
    addRipple(8.0);
    tl.fromTo(
      wordmark,
      { opacity: 0, y: 10, scale: 0.96 },
      { opacity: 1, y: 0, scale: 1, duration: 0.85, ease: 'power3.out' },
      8.05
    );

    // 9.5-11s: Reveal tagline underneath and keep completed logo visible
    tl.fromTo(
      tagline,
      { opacity: 0, y: 7 },
      { opacity: 1, y: 0, duration: 0.9, ease: 'power2.out' },
      9.5
    );

    var replayBtn = el.querySelector('[data-sal-replay]');
    function replay() {
      if (reduced || !tl) return;
      currentStepIdx = 0;
      tl.restart();
    }
    if (replayBtn) {
      replayBtn.addEventListener('click', function () { replay(); });
    }

    function updateLang(nextLang) {
      lang = resolveLang(nextLang);
      var c = COPY[lang] || COPY.fr;
      if (tagline) tagline.textContent = c.tagline;
      if (stepWord && currentStepIdx >= 0 && currentStepIdx < 4) {
        stepWord.textContent = c.steps[currentStepIdx];
      }
      var root = el.querySelector('.sal-root');
      if (root) root.setAttribute('aria-label', c.aria);
      if (replayBtn) {
        replayBtn.title = lang === 'en' ? 'Replay animation' : 'Rejouer l’animation';
        replayBtn.setAttribute('aria-label', lang === 'en' ? 'Replay Stamup animation' : 'Rejouer l’animation Stamup');
      }
    }

    var inst = { timeline: tl, setLang: updateLang, replay: replay };
    instances.push(inst);
    return inst;
  }

  var instances = [];
  global.StamupAnimatedLogo = {
    mount: mount,
    COPY: COPY,
    setLang: function (nextLang) {
      instances.forEach(function (x) { if (x && x.setLang) x.setLang(nextLang); });
    },
  };

  // Auto-mount any declarative [data-stamup-animated-logo] container once on DOMContentLoaded.
  function autoMount() {
    global.document.querySelectorAll('[data-stamup-animated-logo]').forEach(function (node) {
      mount(node, { lang: node.getAttribute('data-lang') || undefined });
    });
  }
  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', autoMount);
  } else {
    autoMount();
  }
})(window);
