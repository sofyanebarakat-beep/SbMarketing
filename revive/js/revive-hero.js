(function () {
  "use strict";
  if (!window.gsap) return;

  var gsap = window.gsap;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };

  var data = {
    process: [
      { title: "Prima e dopo", description: "La trasformazione", hero: "La differenza è nei dettagli.", hint: "Trascina per scoprire la trasformazione.", comparison: true, thumbnail: "images/revive-before-after.webp", background: "images/revive-before-after.webp", headline: ["Prima e dopo", ""], desktop: "52% center", mobile: "57% center" },
      { title: "Snow Foam", description: "Prelavaggio professionale", motion: "foam", hero: "Una schiuma densa solleva lo sporco senza aggredire la vernice.", thumbnail: "images/revive-snow-foam.webp", background: "images/revive-snow-foam.webp", headline: ["Snow Foam.", "Prelavaggio professionale."], desktop: "54% center", mobile: "59% center" },
      { title: "Decontaminazione", description: "Rimozione delle impurità", hero: "Eliminiamo residui e contaminazioni per restituire alla superficie una purezza impeccabile.", thumbnail: "images/revive-decontamination.webp", background: "images/revive-decontamination.webp", headline: ["Decontaminazione.", "Purezza assoluta."], desktop: "56% center", mobile: "55% center" },
      { title: "Lucidatura", description: "Correzione della vernice", hero: "Correggiamo imperfezioni e micrograffi per rivelare profondità e brillantezza.", thumbnail: "images/revive-polishing.webp", background: "images/revive-polishing.webp", headline: ["Lucidatura.", "Perfezione della vernice."], desktop: "56% center", mobile: "58% center" },
      { title: "Protezione ceramica", description: "Protezione e brillantezza", hero: "Una barriera idrofobica evoluta protegge la vernice e mantiene la brillantezza più a lungo.", thumbnail: "images/revive-ceramic.webp", background: "images/revive-ceramic.webp", headline: ["Protezione ceramica.", "Brillantezza duratura."], desktop: "56% center", mobile: "58% center" }
    ],
    services: [
      { title: "Protezione ceramica", description: "Protezione e brillantezza", hero: "Protezione avanzata contro agenti esterni, contaminazioni e perdita di brillantezza.", thumbnail: "images/revive-ceramic.webp", background: "images/revive-ceramic.webp", headline: ["Protezione ceramica.", "Brillantezza duratura."], desktop: "56% center", mobile: "58% center" },
      { title: "Pellicola protettiva PPF", description: "Difesa invisibile della carrozzeria", hero: "Una protezione trasparente preserva le superfici più esposte senza alterare il design dell'auto.", thumbnail: "images/revive-hero.webp", background: "images/revive-hero.webp", headline: ["Pellicola PPF.", "Protezione invisibile."], desktop: "58% center", mobile: "61% center" },
      { title: "Detailing interni", description: "Cura completa dell'abitacolo", hero: "Pulizia, nutrimento e finitura dei materiali per un abitacolo curato in ogni particolare.", thumbnail: "images/revive-interior.webp", background: "images/revive-interior.webp", headline: ["Detailing interni.", "Comfort senza compromessi."], desktop: "48% center", mobile: "42% center" },
      { title: "Cerchi e pinze", description: "Pulizia e finitura specializzata", hero: "Rimuoviamo i residui ostinati e valorizziamo cerchi e pinze con una finitura precisa.", thumbnail: "images/revive-wheel-finish.webp", background: "images/revive-wheel-finish.webp", headline: ["Cerchi e pinze.", "Precisione in ogni dettaglio."], desktop: "51% center", mobile: "52% center" }
    ]
  };

  var state = { tab: "process", index: 0, layer: 0, token: 0 };
  var items = document.getElementById("experienceItems");
  var panel = document.getElementById("experiencePanel");
  var panelToggle = document.getElementById("experiencePanelToggle");
  var backgroundStack = document.getElementById("experienceBackgrounds");
  var layers = $$(".experience-background");
  var comparison = document.getElementById("beforeAfterComparison");
  var comparisonHandle = document.getElementById("comparisonHandle");
  var split = { value: 50 };
  var dragging = false;
  var demoPlayed = false;
  var demoCancelled = false;
  var copyTimeline;

  function eyebrow() {
    var total = data[state.tab].length;
    return (state.tab === "process" ? "IL PROCESSO" : "SERVIZI") + " · " + String(state.index + 1).padStart(2, "0") + "/" + String(total).padStart(2, "0");
  }

  function updateCopy(item) {
    var lines = $$(".hero__title .line > span");
    var description = document.getElementById("treatmentDescription");
    var hint = document.getElementById("interactionHint");
    var label = document.querySelector(".hero__eyebrow");
    if (copyTimeline) copyTimeline.kill();
    function replace() {
      lines.forEach(function (line, index) { line.textContent = item.headline[index] || ""; });
      description.textContent = item.hero;
      hint.textContent = item.hint || "";
      label.textContent = eyebrow();
    }
    if (reduced) { replace(); return; }
    copyTimeline = gsap.timeline()
      .to(lines.concat([description, hint, label]), { opacity: 0, y: -8, duration: 0.16, stagger: 0.015, ease: "power1.in" })
      .add(replace)
      .fromTo([label].concat(lines, [description, hint]), { opacity: 0, y: 16 }, { opacity: function (_, target) { return target === hint && !item.hint ? 0 : 1; }, y: 0, duration: 0.6, stagger: 0.06, ease: "power3.out" });
  }

  function renderSplit() {
    split.value = Math.max(2, Math.min(98, split.value));
    comparison.style.setProperty("--split", split.value.toFixed(2) + "%");
    comparisonHandle.setAttribute("aria-valuenow", Math.round(split.value));
    comparisonHandle.setAttribute("aria-valuetext", Math.round(split.value) + "% dopo");
  }
  function cancelDemo(interacted) {
    if (interacted) demoCancelled = true;
    gsap.killTweensOf(split);
  }
  function runDemo() {
    if (demoPlayed || demoCancelled || reduced) return;
    demoPlayed = true;
    gsap.timeline({ defaults: { ease: "power1.inOut", onUpdate: renderSplit } })
      .to(split, { value: 75, duration: 0.8, delay: 0.25 })
      .to(split, { value: 50, duration: 0.8 });
  }
  function showComparison() {
    var images = $$(".comparison__image", comparison);
    Promise.all(images.map(function (image) { return image.decode ? image.decode().catch(function () {}) : Promise.resolve(); })).then(function () {
      split.value = 50; renderSplit();
      comparison.classList.add("is-active");
      gsap.to(comparison, { autoAlpha: 1, duration: reduced ? 0 : 0.9, onComplete: runDemo });
    });
  }
  function hideComparison() {
    cancelDemo(false);
    comparison.classList.remove("is-active");
    gsap.to(comparison, { autoAlpha: 0, duration: reduced ? 0 : 0.45 });
  }
  function pointerValue(event) {
    var bounds = comparison.getBoundingClientRect();
    split.value = ((event.clientX - bounds.left) / bounds.width) * 100;
    renderSplit();
  }
  comparisonHandle.addEventListener("pointerdown", function (event) {
    dragging = true; cancelDemo(true); userInteracted(); comparisonHandle.setPointerCapture(event.pointerId); pointerValue(event); event.preventDefault();
  });
  comparisonHandle.addEventListener("pointermove", function (event) { if (dragging) { pointerValue(event); event.preventDefault(); } });
  comparisonHandle.addEventListener("pointerup", function (event) { dragging = false; if (comparisonHandle.hasPointerCapture(event.pointerId)) comparisonHandle.releasePointerCapture(event.pointerId); });
  comparisonHandle.addEventListener("pointercancel", function () { dragging = false; });
  comparisonHandle.addEventListener("keydown", function (event) {
    var handled = true;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") split.value -= 2;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") split.value += 2;
    else if (event.key === "Home") split.value = 2;
    else if (event.key === "End") split.value = 98;
    else handled = false;
    if (handled) { cancelDemo(true); renderSplit(); event.preventDefault(); }
  });

  function showBackground(item) {
    updateCopy(item);
    if (item.comparison) { showComparison(); return; }
    hideComparison();
    gsap.set(backgroundStack, { autoAlpha: 1 });
    var token = ++state.token;
    var nextIndex = state.layer ? 0 : 1;
    var current = layers[state.layer];
    var next = layers[nextIndex];
    next.style.setProperty("--position-desktop", item.desktop);
    next.style.setProperty("--position-mobile", item.mobile);
    next.src = item.background;
    var ready = next.decode ? next.decode().catch(function () {}) : Promise.resolve();
    ready.then(function () {
      if (token !== state.token) return;
      gsap.killTweensOf(layers);
      if (reduced) {
        gsap.set(current, { opacity: 0, scale: 1 }); gsap.set(next, { opacity: 1, scale: 1 }); state.layer = nextIndex; return;
      }
      gsap.set(next, { opacity: 0, scale: 1.04, xPercent: 0, yPercent: 0 });
      gsap.timeline({ onComplete: function () { gsap.set(current, { opacity: 0, scale: 1, xPercent: 0, yPercent: 0 }); state.layer = nextIndex; drift(next, item); } })
        .to(current, { opacity: 0, duration: 0.9, ease: "power1.inOut" }, 0)
        .to(next, { opacity: 1, scale: 1, duration: 0.9, ease: "power2.out" }, 0);
    });
  }

  /* Slow, barely noticeable camera movement on the "Il processo" photographs;
     Snow Foam gets a slightly deeper push-in towards the car. */
  function drift(image, item) {
    if (reduced || state.tab !== "process") return;
    var foam = item.motion === "foam";
    gsap.to(image, {
      scale: foam ? 1.08 : 1.035, xPercent: foam ? -1.8 : -0.7, yPercent: foam ? -0.8 : -0.3,
      duration: foam ? 9 : 14, ease: "sine.inOut", yoyo: true, repeat: -1
    });
  }

  function buildItem(item, index) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "experience-item" + (index === state.index ? " is-active" : "");
    button.setAttribute("aria-pressed", index === state.index ? "true" : "false");
    var thumb = document.createElement("span"); thumb.className = "experience-item__thumb";
    var image = document.createElement("img"); image.src = item.thumbnail; image.alt = ""; image.loading = "lazy"; thumb.appendChild(image);
    var copy = document.createElement("span"); copy.className = "experience-item__copy";
    var strong = document.createElement("strong"); strong.textContent = item.title;
    var small = document.createElement("span"); small.textContent = item.description;
    var progress = document.createElement("span"); progress.className = "experience-item__progress"; progress.setAttribute("aria-hidden", "true");
    copy.append(strong, small); button.append(thumb, copy, progress);
    button.addEventListener("click", function () { userInteracted(); setActive(index); showBackground(item); });
    return button;
  }
  function setActive(index) {
    state.index = index;
    Array.prototype.forEach.call(items.children, function (button, position) {
      button.classList.toggle("is-active", position === index);
      button.setAttribute("aria-pressed", position === index ? "true" : "false");
      var bar = button.querySelector(".experience-item__progress"); if (bar) bar.style.transform = "scaleX(0)";
    });
    var active = items.children[index];
    if (active && items.scrollWidth > items.clientWidth + 4) {
      items.scrollTo({ left: Math.max(0, active.offsetLeft - 12), behavior: reduced ? "auto" : "smooth" });
    }
  }

  /* Cinematic autoplay: the steps advance on their own, with a progress line on the active one.
     It pauses after any interaction and while the hero is off-screen or the booking is open. */
  var auto = { tween: null, started: false, paused: false, visible: true, timer: 0 };
  var STEP_SECONDS = 5.5;
  function stopProgress() { if (auto.tween) { auto.tween.kill(); auto.tween = null; } }
  function scheduleNext() {
    stopProgress();
    if (reduced || !auto.started || auto.paused || !auto.visible || document.hidden || document.body.classList.contains("booking-open")) return;
    var active = items.children[state.index];
    var bar = active && active.querySelector(".experience-item__progress");
    var progress = { value: 0 };
    auto.tween = gsap.to(progress, {
      value: 1, duration: STEP_SECONDS, ease: "none",
      onUpdate: function () { if (bar) bar.style.transform = "scaleX(" + progress.value + ")"; },
      onComplete: function () {
        var list = data[state.tab];
        setActive((state.index + 1) % list.length);
        showBackground(list[state.index]);
        scheduleNext();
      }
    });
  }
  function startAutoplay() { auto.started = true; scheduleNext(); }
  function userInteracted() {
    auto.paused = true; stopProgress();
    window.clearTimeout(auto.timer);
    auto.timer = window.setTimeout(function () { auto.paused = false; scheduleNext(); }, 12000);
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      auto.visible = entries[0].intersectionRatio > 0.4;
      if (auto.visible) scheduleNext(); else stopProgress();
    }, { threshold: [0, 0.4, 1] }).observe(document.getElementById("hero"));
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stopProgress(); else scheduleNext(); });

  function renderItems(switchingTab) {
    items.replaceChildren();
    data[state.tab].forEach(function (item, index) { items.appendChild(buildItem(item, index)); });
    if (switchingTab && !reduced) gsap.fromTo(items.children, { opacity: 0, x: 14 }, { opacity: 1, x: 0, duration: 0.4, stagger: 0.055, ease: "power2.out" });
  }
  function setTab(tabName) {
    state.tab = tabName; state.index = 0;
    $$("[data-revive-tab]").forEach(function (tab) { tab.setAttribute("aria-selected", tab.dataset.reviveTab === tabName ? "true" : "false"); });
    document.querySelector(".experience-panel__tabs").classList.toggle("is-services", tabName === "services");
    renderItems(true); showBackground(data[tabName][0]);
  }
  $$("[data-revive-tab]").forEach(function (tab) { tab.addEventListener("click", function () { userInteracted(); setTab(tab.dataset.reviveTab); }); });
  panelToggle.addEventListener("click", function () {
    var open = panel.classList.toggle("is-expanded"); panelToggle.setAttribute("aria-expanded", String(open));
  });
  $$('[data-show-services]').forEach(function (button) { button.addEventListener("click", function () { setTab("services"); panel.classList.add("is-expanded"); panelToggle.setAttribute("aria-expanded", "true"); }); });

  var menuButton = document.getElementById("mobileMenuToggle");
  var navigation = document.getElementById("primaryNavigation");
  function closeMenu() { document.body.classList.remove("is-menu-open"); menuButton.setAttribute("aria-expanded", "false"); }
  menuButton.addEventListener("click", function () { var open = document.body.classList.toggle("is-menu-open"); menuButton.setAttribute("aria-expanded", String(open)); });
  $$("a", navigation).forEach(function (link) { link.addEventListener("click", closeMenu); });

  /* The original introduction remains the opening act: the official logo is revealed at the
     centre, glides into the header, the headlights ignite and the studio lights come on. */
  var intro = gsap.timeline({ defaults: { ease: "power2.out" } });
  var logo = document.getElementById("logo");
  var logoMark = logo.querySelector(".logo__mark");
  var headerBrand = document.querySelector(".site-header__brand");
  var blooms = $$(".bloom");
  var sweep = { value: 120 };
  function brandDelta(axis) {
    var from = logo.getBoundingClientRect(); var to = headerBrand.getBoundingClientRect();
    if (!from.width || !to.width) return 0;
    return axis === "x" ? (to.left + to.width / 2) - (from.left + from.width / 2) : (to.top + to.height / 2) - (from.top + from.height / 2);
  }
  function brandScale() {
    var from = logo.getBoundingClientRect(); var to = headerBrand.getBoundingClientRect();
    return from.width && to.width ? to.width / from.width : 0.3;
  }
  gsap.set(logo, { xPercent: -50, yPercent: -50, x: 0, y: 0 });
  var compactQuery = window.matchMedia("(max-width: 767px), (max-aspect-ratio: 1/1)");
  function placePanel() { gsap.set(panel, { y: 0, yPercent: compactQuery.matches ? 0 : -50 }); }
  placePanel();
  if (compactQuery.addEventListener) compactQuery.addEventListener("change", placePanel);
  gsap.set("#frame", { xPercent: -50, yPercent: -50, x: 0, y: 0 });
  if (reduced) {
    gsap.set(["#siteHeader", "#copy", "#experiencePanel"], { autoAlpha: 1, x: 0 });
    gsap.set(".hero__eyebrow", { opacity: 1 });
    gsap.set(".hero__title .line > span", { y: 0, yPercent: 0 });
    gsap.set(logo, { autoAlpha: 0 });
    gsap.set("#litHeadlights", { "--hw": "16%", "--hh": "12%" });
    gsap.set("#litCeiling", { opacity: 1 });
    gsap.set("#dark", { opacity: 0 });
    gsap.set(blooms, { opacity: 0.45 });
  } else {
    gsap.set(["#siteHeader", "#copy", "#experiencePanel"], { autoAlpha: 0 });
    gsap.set(".hero__title .line > span", { y: 0, yPercent: 110 });
    gsap.fromTo("#camera", { scale: 1.07 }, { scale: 1.015, duration: 9, ease: "power2.out" });
    gsap.to("#frame", { x: "+=6", y: "-=4", rotation: 0.12, duration: 7, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 3 });
    intro
      // 1. Official logo emerges from the dark at the centre (the black opening is kept)
      .fromTo(logo, { autoAlpha: 0, scale: 1.06, filter: "blur(14px)" }, { autoAlpha: 1, scale: 1, filter: "blur(0px)", duration: 1.1, ease: "power3.out" }, 0.15)
      .add(function () { logoMark.classList.add("is-sweeping"); }, 0.7)
      .fromTo(sweep, { value: 120 }, { value: -20, duration: 0.8, ease: "power2.inOut", onUpdate: function () { logoMark.style.setProperty("--sweep", sweep.value + "%"); } }, 0.7)
      .add(function () { logoMark.classList.remove("is-sweeping"); }, 1.5)
      // 2. Straight into the scene: the logo glides to the header while the lights come on
      .to(logo, { x: function () { return brandDelta("x"); }, y: function () { return brandDelta("y"); }, scale: brandScale, duration: 0.9, ease: "power3.inOut" }, 1.5)
      .to(blooms, { opacity: 0.9, duration: 0.05 }, 1.55)
      .to(blooms, { opacity: 0.2, duration: 0.06 }, 1.63)
      .to(blooms, { opacity: 0.85, duration: 0.3 }, 1.72)
      .to("#litHeadlights", { "--hw": "16%", "--hh": "12%", duration: 1.4, ease: "power2.inOut" }, 1.6)
      .to("#litCeiling", { opacity: 1, duration: 0.06 }, 1.75)
      .to("#litCeiling", { opacity: 0.25, duration: 0.06 }, 1.83)
      .to("#litCeiling", { opacity: 1, duration: 0.25 }, 1.92)
      .to("#dark", { opacity: 0, duration: 1.2, ease: "power1.inOut" }, 1.8)
      .to(blooms, { opacity: 0.45, duration: 1.2 }, 2.1)
      .fromTo("#siteHeader", { y: -10, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, 2.3)
      .to(logo, { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, 2.45)
      // 3. Title and the interactive panel
      .to("#copy", { autoAlpha: 1, duration: 0.01 }, 2.2)
      .to(".hero__title .line > span", { yPercent: 0, duration: 0.9, stagger: 0.1, ease: "power4.out" }, 2.25)
      .fromTo([".hero__eyebrow", "#heroActions"], { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.08 }, 2.45)
      .fromTo("#experiencePanel", { x: 36, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.75, ease: "power3.out" }, 2.55)
      .add(function () { startAutoplay(); });
    // Visitors who start scrolling or clicking don't have to wait for the full introduction.
    var hurry = function () { if (intro.progress() < 1) intro.timeScale(4); };
    ["wheel", "touchstart", "keydown", "pointerdown"].forEach(function (type) { window.addEventListener(type, hurry, { once: true, passive: true }); });
  }

  /* Booking */
  var modal = document.getElementById("bookingModal");
  var form = document.getElementById("bookingForm");
  var steps = $$("[data-booking-step]");
  var currentStep = 0;
  var lastFocused;
  function setStep(index) {
    currentStep = Math.max(0, Math.min(steps.length - 1, index));
    steps.forEach(function (step, position) { step.classList.toggle("is-active", position === currentStep); });
    document.getElementById("bookingProgressText").textContent = "Passaggio " + (currentStep + 1) + " di " + steps.length;
    document.getElementById("bookingProgressBar").style.width = ((currentStep + 1) / steps.length * 100) + "%";
    document.getElementById("bookingPrevious").hidden = currentStep === 0;
    document.getElementById("bookingNext").hidden = currentStep === steps.length - 1;
    document.getElementById("bookingSubmit").hidden = currentStep !== steps.length - 1;
    if (currentStep === steps.length - 1) updateSummary();
  }
  var configurationField = form.querySelector('[name="configuration"]');
  function applyPreset(preset) {
    var holder = form.querySelector(".booking__choices--services");
    var previous = holder.querySelector("[data-config-choice]");
    if (previous) previous.remove();
    configurationField.value = preset ? preset.details : "";
    if (!preset) return;
    $$('[name="services"]', form).forEach(function (input) { input.checked = false; });
    var label = document.createElement("label"); label.setAttribute("data-config-choice", "");
    var input = document.createElement("input"); input.type = "checkbox"; input.name = "services"; input.value = preset.service; input.checked = true;
    var span = document.createElement("span");
    var image = document.createElement("img"); image.src = preset.image || "images/revive-hero.webp"; image.alt = ""; image.loading = "lazy";
    var title = document.createElement("b"); title.textContent = preset.service;
    var small = document.createElement("small"); small.textContent = preset.summary || ""; title.appendChild(small);
    span.append(image, title); label.append(input, span); holder.prepend(label);
    if (preset.vehicleType) {
      var radio = form.querySelector('[name="vehicle_type"][value="' + preset.vehicleType.replace(/"/g, '\\"') + '"]');
      if (radio) radio.checked = true;
    }
  }
  function openBooking(preset) {
    if (preset && preset.target) preset = null;
    lastFocused = document.activeElement; modal.hidden = false; document.body.classList.add("booking-open"); stopProgress();
    applyPreset(preset || null);
    document.getElementById("bookingSuccess").hidden = true;
    document.querySelector(".booking__actions").hidden = false;
    document.getElementById("bookingSubmit").disabled = false;
    document.getElementById("bookingStatus").textContent = "";
    setStep(0);
    if (!preset && state.tab === "services") {
      var selected = data.services[state.index].title;
      var checkbox = form.querySelector('[name="services"][value="' + selected.replace(/"/g, '\\"') + '"]');
      if (checkbox) checkbox.checked = true;
    }
    requestAnimationFrame(function () { modal.classList.add("is-open"); modal.querySelector(".booking__close").focus(); });
  }
  function closeBooking() {
    modal.classList.remove("is-open"); document.body.classList.remove("booking-open");
    window.setTimeout(scheduleNext, 400);
    window.setTimeout(function () { modal.hidden = true; if (lastFocused) lastFocused.focus(); }, reduced ? 0 : 250);
  }
  $$('[data-booking-open]').forEach(function (button) { button.addEventListener("click", function () { closeMenu(); openBooking(); }); });
  $$('[data-booking-close]').forEach(function (button) { button.addEventListener("click", closeBooking); });
  function validStep() {
    var controls = $$('input, textarea, select', steps[currentStep]);
    if (currentStep === 1 && !form.querySelector('[name="services"]:checked')) {
      document.getElementById("serviceError").textContent = "Seleziona almeno un servizio."; return false;
    }
    document.getElementById("serviceError").textContent = "";
    for (var i = 0; i < controls.length; i += 1) if (!controls[i].checkValidity()) { controls[i].reportValidity(); return false; }
    return true;
  }
  document.getElementById("bookingNext").addEventListener("click", function () { if (validStep()) setStep(currentStep + 1); });
  document.getElementById("bookingPrevious").addEventListener("click", function () { setStep(currentStep - 1); });
  function formValues() { return new FormData(form); }
  function updateSummary() {
    var values = formValues();
    var rows = [
      ["Veicolo", [values.get("vehicle_type"), values.get("vehicle_brand"), values.get("vehicle_model")].filter(Boolean).join(" · ")],
      ["Servizi", values.getAll("services").join(", ")],
      ["Preferenza", values.get("preferred_date") + " · " + values.get("preferred_time")],
      ["Cliente", values.get("full_name")], ["Contatti", values.get("phone") + " · " + values.get("email")]
    ];
    if (values.get("configuration")) rows.splice(2, 0, ["Configurazione", values.get("configuration")]);
    var summary = document.getElementById("bookingSummary"); summary.replaceChildren();
    rows.forEach(function (row) { var dt = document.createElement("dt"); var dd = document.createElement("dd"); dt.textContent = row[0]; dd.textContent = row[1]; summary.append(dt, dd); });
  }
  form.querySelector('[name="preferred_date"]').min = new Date().toISOString().slice(0, 10);
  form.addEventListener("submit", function (event) {
    event.preventDefault(); if (!validStep()) return;
    var config = window.SB_SUPABASE;
    var status = document.getElementById("bookingStatus"); var submit = document.getElementById("bookingSubmit");
    var publicKey = config && (config.anonKey || config.key);
    if (!config || !config.url || !publicKey) { status.textContent = "Il servizio non è disponibile. Riprova più tardi."; return; }
    var values = formValues(); var services = values.getAll("services");
    var payload = {
      language: "fr", full_name: values.get("full_name"), company: "REVIVE — " + [values.get("vehicle_type"), values.get("vehicle_brand"), values.get("vehicle_model")].filter(Boolean).join(" · "),
      email: values.get("email"), country: "Italia", phone: values.get("phone"), service: "Richiesta appuntamento REVIVE — " + services.join(", "),
      message: [values.get("configuration") ? "Configurazione:\n" + values.get("configuration") + "\n" : "", "Data preferita: " + values.get("preferred_date"), "Ora preferita: " + values.get("preferred_time"), values.get("address") ? "Indirizzo: " + values.get("address") : "", values.get("notes") ? "Note: " + values.get("notes") : ""].filter(Boolean).join("\n"),
      source_page: window.location.pathname, privacy_consent: true
    };
    submit.disabled = true; status.textContent = "Invio in corso…";
    fetch(config.url + "/rest/v1/contact_submissions", { method: "POST", headers: { apikey: publicKey, Authorization: "Bearer " + publicKey, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(payload) })
      .then(function (response) { if (!response.ok) throw new Error("submit_failed"); document.getElementById("bookingSuccess").hidden = false; steps[currentStep].classList.remove("is-active"); document.querySelector(".booking__actions").hidden = true; status.textContent = ""; })
      .catch(function () { status.textContent = "Non è stato possibile inviare la richiesta. Controlla i dati e riprova."; submit.disabled = false; });
  });
  document.addEventListener("keydown", function (event) { if (event.key === "Escape") { if (!modal.hidden) closeBooking(); else closeMenu(); } });

  renderItems(false); renderSplit();
  window.REVIVE = { intro: intro, experience: data, openBooking: openBooking };
}());
