/* REVIVE — cinematic hero foundation (GSAP + ScrollTrigger)
 *
 * 1. Intro (autoplay): black → logo → masked headlights → studio + Ferrari
 *    illuminated → headline reveal.
 * 2. Subtle camera drift (+ pointer parallax on desktop).
 * 3. Pinned, scrubbed scroll timeline: zoom towards the Ferrari, then empty
 *    labelled stages for the upcoming foam / water / cleaning transformation.
 *    Stage 1 (dirt): aligned dirty-car layer revealed with a mask + opacity,
 *    headline "Ogni dettaglio conta."
 *
 * Public handle: window.REVIVE = { intro, scrollTl, addStage }
 *   REVIVE.addStage("foam", tl => tl.to("#fx .foam", { opacity: 1 }));
 */
(function () {
  "use strict";
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  var $$ = function (s) { return gsap.utils.toArray(s); };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isPortrait = function () { return window.innerWidth <= window.innerHeight; };

  var camera = document.getElementById("camera");
  var logo = document.getElementById("logo");
  var letters = $$(".logo__mark");
  var blooms = $$(".bloom");
  var titleLines = $$(".hero__title .line > span");

  /* ---------------- Experience panel ---------------- */
  var experienceData = {
    process: [
      { title: "Prima e dopo", description: "La trasformazione", heroDescription: "La differenza è nei dettagli.", interactionHint: "Trascina per scoprire la trasformazione.", comparison: true, thumbnail: "images/revive-before-after.webp", background: "images/revive-before-after.webp", headline: ["Prima e dopo", ""], positionDesktop: "52% center", positionMobile: "57% center" },
      { title: "Snow Foam", description: "Prelavaggio professionale", heroDescription: "Una schiuma densa avvolge la carrozzeria e solleva lo sporco senza aggredire la vernice.", thumbnail: "images/revive-snow-foam.webp", background: "images/revive-snow-foam.webp", headline: ["Snow Foam.", "Prelavaggio professionale."], positionDesktop: "54% center", positionMobile: "59% center" },
      { title: "Decontaminazione", description: "Rimozione delle impurità", heroDescription: "Eliminiamo residui e contaminazioni per restituire alla superficie una purezza impeccabile.", thumbnail: "images/revive-decontamination.webp", background: "images/revive-decontamination.webp", headline: ["Decontaminazione.", "Purezza assoluta."], positionDesktop: "56% center", positionMobile: "55% center" },
      { title: "Lucidatura", description: "Correzione della vernice", heroDescription: "Correggiamo imperfezioni e micrograffi per rivelare profondità, riflessi e brillantezza.", thumbnail: "images/revive-polishing.webp", background: "images/revive-polishing.webp", headline: ["Lucidatura.", "Perfezione della vernice."], positionDesktop: "56% center", positionMobile: "58% center" },
      { title: "Protezione ceramica", description: "Protezione e brillantezza", heroDescription: "Una barriera idrofobica evoluta protegge la vernice e mantiene la brillantezza più a lungo.", thumbnail: "images/revive-ceramic.webp", background: "images/revive-ceramic.webp", headline: ["Protezione ceramica.", "Brillantezza duratura."], positionDesktop: "56% center", positionMobile: "58% center" }
    ],
    services: [
      { title: "Protezione ceramica", description: "Protezione e brillantezza", heroDescription: "Protezione avanzata contro agenti esterni, contaminazioni e perdita di brillantezza.", thumbnail: "images/revive-ceramic.webp", background: "images/revive-ceramic.webp", headline: ["Protezione ceramica.", "Brillantezza duratura."], positionDesktop: "56% center", positionMobile: "58% center" },
      { title: "Pellicola protettiva PPF", description: "Difesa invisibile della carrozzeria", heroDescription: "Una protezione trasparente preserva le superfici più esposte senza alterare il design dell'auto.", thumbnail: "images/revive-hero.webp", background: "images/revive-hero.webp", headline: ["Pellicola PPF.", "Protezione invisibile."], positionDesktop: "58% center", positionMobile: "61% center" },
      { title: "Detailing interni", description: "Cura completa dell'abitacolo", heroDescription: "Pulizia, nutrimento e finitura dei materiali per un abitacolo curato in ogni particolare.", thumbnail: "images/revive-interior.webp", background: "images/revive-interior.webp", headline: ["Detailing interni.", "Comfort senza compromessi."], positionDesktop: "48% center", positionMobile: "42% center" },
      { title: "Cerchi e pinze", description: "Pulizia e finitura specializzata", heroDescription: "Rimuoviamo residui ostinati e valorizziamo cerchi e pinze con una finitura precisa e profonda.", thumbnail: "images/revive-wheel-finish.webp", background: "images/revive-wheel-finish.webp", headline: ["Cerchi e pinze.", "Precisione in ogni dettaglio."], positionDesktop: "51% center", positionMobile: "52% center" }
    ]
  };
  var experienceItems = document.getElementById("experienceItems");
  var experiencePanel = document.getElementById("experiencePanel");
  var experienceToggle = document.getElementById("experiencePanelToggle");
  var experienceLayers = $$(".experience-background");
  var treatmentDescription = document.getElementById("treatmentDescription");
  var interactionHint = document.getElementById("interactionHint");
  var heroEyebrow = document.querySelector(".hero__eyebrow");
  var comparison = document.getElementById("beforeAfterComparison");
  var comparisonHandle = document.getElementById("comparisonHandle");
  var comparisonImages = $$(".comparison__image");
  var activeExperienceTab = "process";
  var activeExperienceIndex = 0;
  var activeExperienceLayer = 0;
  var experienceSwitchToken = 0;
  var comparisonState = { value: 50 };
  var comparisonDragging = false;
  var comparisonDemoPlayed = false;
  var comparisonUserInteracted = false;
  var comparisonSelected = false;

  function experienceEyebrow() {
    var section = activeExperienceTab === "process" ? "IL PROCESSO" : "SERVIZI";
    var total = experienceData[activeExperienceTab].length;
    return section + " · " + String(activeExperienceIndex + 1).padStart(2, "0") + "/" + String(total).padStart(2, "0");
  }

  function renderComparison() {
    var value = Math.max(2, Math.min(98, comparisonState.value));
    comparisonState.value = value;
    comparison.style.setProperty("--split", value.toFixed(2) + "%");
    comparisonHandle.setAttribute("aria-valuenow", Math.round(value));
    comparisonHandle.setAttribute("aria-valuetext", Math.round(value) + "% dopo");
  }

  function stopComparisonDemo(userInteracted) {
    if (userInteracted) comparisonUserInteracted = true;
    gsap.killTweensOf(comparisonState);
  }

  function runComparisonDemo() {
    if (comparisonDemoPlayed || comparisonUserInteracted || reduced) return;
    comparisonDemoPlayed = true;
    gsap.timeline({ defaults: { ease: "power1.inOut", onUpdate: renderComparison } })
      .to(comparisonState, { value: 62, duration: 0.65, delay: 0.25 })
      .to(comparisonState, { value: 38, duration: 1.05 })
      .to(comparisonState, { value: 50, duration: 0.7 });
  }

  function activateComparison() {
    comparisonSelected = true;
    comparison.classList.remove("is-scroll-hidden");
    var ready = Promise.all(comparisonImages.map(function (image) {
      return image.decode ? image.decode().catch(function () {}) : Promise.resolve();
    }));
    ready.then(function () {
      comparisonState.value = 50;
      renderComparison();
      comparison.classList.add("is-active");
      gsap.to(comparison, { autoAlpha: 1, duration: reduced ? 0 : 0.8, ease: "power1.inOut", onComplete: runComparisonDemo });
      gsap.to(["#location", "#heroActions"], { opacity: 0, duration: 0.35, pointerEvents: "none" });
    });
  }

  function deactivateComparison() {
    comparisonSelected = false;
    stopComparisonDemo(false);
    comparison.classList.remove("is-active");
    gsap.to(comparison, { autoAlpha: 0, duration: reduced ? 0 : 0.55, ease: "power1.inOut" });
    gsap.to(["#location", "#heroActions"], { opacity: 1, duration: 0.45, pointerEvents: "auto" });
  }

  function comparisonValueFromPointer(event) {
    var bounds = comparison.getBoundingClientRect();
    comparisonState.value = (event.clientX - bounds.left) / bounds.width * 100;
    renderComparison();
  }

  comparisonHandle.addEventListener("pointerdown", function (event) {
    comparisonDragging = true;
    stopComparisonDemo(true);
    comparisonHandle.setPointerCapture(event.pointerId);
    comparisonValueFromPointer(event);
    event.preventDefault();
  });
  comparisonHandle.addEventListener("pointermove", function (event) {
    if (!comparisonDragging) return;
    comparisonValueFromPointer(event);
  });
  comparisonHandle.addEventListener("pointerup", function (event) {
    comparisonDragging = false;
    if (comparisonHandle.hasPointerCapture(event.pointerId)) comparisonHandle.releasePointerCapture(event.pointerId);
  });
  comparisonHandle.addEventListener("pointercancel", function () { comparisonDragging = false; });
  comparisonHandle.addEventListener("keydown", function (event) {
    var handled = true;
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") comparisonState.value -= 2;
    else if (event.key === "ArrowRight" || event.key === "ArrowUp") comparisonState.value += 2;
    else if (event.key === "Home") comparisonState.value = 2;
    else if (event.key === "End") comparisonState.value = 98;
    else handled = false;
    if (!handled) return;
    stopComparisonDemo(true);
    renderComparison();
    event.preventDefault();
  });

  function updateExperienceCopy(item) {
    var lines = $$(".hero__title .line > span");
    if (reduced) {
      lines.forEach(function (line, index) { line.textContent = item.headline[index] || ""; });
      treatmentDescription.textContent = item.heroDescription;
      interactionHint.textContent = item.interactionHint || "";
      interactionHint.style.opacity = item.interactionHint ? "1" : "0";
      heroEyebrow.textContent = experienceEyebrow();
      return;
    }
    gsap.timeline()
      .to(lines.concat([treatmentDescription, interactionHint, heroEyebrow]), { opacity: 0, y: -8, duration: 0.18, ease: "power1.in" })
      .add(function () {
        lines.forEach(function (line, index) { line.textContent = item.headline[index] || ""; });
        treatmentDescription.textContent = item.heroDescription;
        interactionHint.textContent = item.interactionHint || "";
        heroEyebrow.textContent = experienceEyebrow();
      })
      .fromTo(lines, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.06, ease: "power3.out" })
      .fromTo([treatmentDescription, heroEyebrow], { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" }, "-=0.38")
      .fromTo(interactionHint, { y: 8, opacity: 0 }, { y: 0, opacity: item.interactionHint ? 1 : 0, duration: 0.4, ease: "power2.out" }, "-=0.32");
  }

  function updateExperienceHero(item) {
    if (item.comparison) {
      updateExperienceCopy(item);
      activateComparison();
      return;
    }
    deactivateComparison();
    var token = ++experienceSwitchToken;
    var nextLayerIndex = activeExperienceLayer === 0 ? 1 : 0;
    var currentLayer = experienceLayers[activeExperienceLayer];
    var nextLayer = experienceLayers[nextLayerIndex];
    nextLayer.style.setProperty("--position-desktop", item.positionDesktop);
    nextLayer.style.setProperty("--position-mobile", item.positionMobile);
    nextLayer.src = item.background;
    var ready = nextLayer.decode ? nextLayer.decode().catch(function () {}) : Promise.resolve();
    ready.then(function () {
      if (token !== experienceSwitchToken) return;
      updateExperienceCopy(item);
      if (reduced) {
        currentLayer.classList.remove("is-active");
        nextLayer.classList.add("is-active");
        gsap.set(currentLayer, { opacity: 0, scale: 1 });
        gsap.set(nextLayer, { opacity: 1, scale: 1 });
        activeExperienceLayer = nextLayerIndex;
        return;
      }
      gsap.killTweensOf(experienceLayers);
      gsap.set(nextLayer, { opacity: 0, scale: 1 });
      gsap.timeline({
        onComplete: function () {
          currentLayer.classList.remove("is-active");
          nextLayer.classList.add("is-active");
          gsap.set(currentLayer, { opacity: 0, scale: 1 });
          activeExperienceLayer = nextLayerIndex;
        }
      })
        .to(currentLayer, { opacity: 0, duration: 0.8, ease: "power1.inOut" }, 0)
        .to(nextLayer, { opacity: 1, scale: 1.04, duration: 0.8, ease: "power1.inOut" }, 0);
    });
  }

  function makeExperienceItem(item, index) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "experience-item" + (index === activeExperienceIndex ? " is-active" : "");
    button.setAttribute("aria-pressed", index === activeExperienceIndex ? "true" : "false");

    var thumb = document.createElement("span");
    thumb.className = "experience-item__thumb";
    var image = document.createElement("img");
    image.src = item.thumbnail;
    image.alt = "";
    image.loading = "lazy";
    thumb.appendChild(image);

    var copy = document.createElement("span");
    copy.className = "experience-item__copy";
    var title = document.createElement("strong");
    title.textContent = item.title;
    var description = document.createElement("span");
    description.textContent = item.description;
    copy.append(title, description);
    button.append(thumb, copy);
    button.addEventListener("click", function () {
      activeExperienceIndex = index;
      renderExperienceItems(true);
      updateExperienceHero(item);
    });
    return button;
  }

  function renderExperienceItems(animate) {
    experienceItems.replaceChildren();
    experienceData[activeExperienceTab].forEach(function (item, index) {
      experienceItems.appendChild(makeExperienceItem(item, index));
    });
    if (animate && !reduced) gsap.fromTo(experienceItems.children, { opacity: 0, x: 10 }, { opacity: 1, x: 0, duration: 0.35, stagger: 0.035, ease: "power2.out" });
  }

  $$('[data-revive-tab]').forEach(function (tab) {
    tab.addEventListener("click", function () {
      activeExperienceTab = tab.dataset.reviveTab;
      activeExperienceIndex = 0;
      $$('[data-revive-tab]').forEach(function (candidate) {
        candidate.setAttribute("aria-selected", candidate === tab ? "true" : "false");
      });
      renderExperienceItems(true);
      updateExperienceHero(experienceData[activeExperienceTab][0]);
    });
  });
  experienceToggle.addEventListener("click", function () {
    var open = experiencePanel.classList.toggle("is-open");
    experienceToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  renderExperienceItems(false);

  function logoCentreOffset() {
    var r = logo.getBoundingClientRect();
    return window.innerHeight / 2 - (r.top + r.height / 2);
  }

  /* ---------------- 1. Intro ---------------- */
  var intro = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });

  intro
    // Logo fades in at the centre, then settles at the top
    .set(logo, { y: logoCentreOffset, scale: 1.16 })
    .addLabel("logo", 0.5)
    .fromTo(letters,
      { opacity: 0, filter: "blur(14px)", y: 6 },
      { opacity: 1, filter: "blur(0px)", y: 0, duration: 1.5, stagger: 0.11, ease: "power3.out" }, "logo")
    .to(logo, { opacity: 0, scale: 1, duration: 1.1, ease: "power3.inOut" }, "logo+=2.5")

    // Headlights: masked reveal with a short ignition flicker
    .addLabel("headlights", "logo+=3.2")
    .to(blooms, { opacity: 0.9, duration: 0.05 }, "headlights")
    .to(blooms, { opacity: 0.15, duration: 0.07 }, "headlights+=0.1")
    .to(blooms, { opacity: 1, duration: 0.05 }, "headlights+=0.24")
    .to(blooms, { opacity: 0.3, duration: 0.06 }, "headlights+=0.32")
    .to(blooms, { opacity: 0.85, duration: 0.4 }, "headlights+=0.44")
    .to("#litHeadlights", { "--hw": "9%", "--hh": "6.5%", duration: 1.6, ease: "power2.inOut" }, "headlights+=0.3")

    // Studio ceiling lights flick on, then the whole scene is illuminated
    .addLabel("studio", "headlights+=1.4")
    .to("#litCeiling", { opacity: 1, duration: 0.06 }, "studio")
    .to("#litCeiling", { opacity: 0.2, duration: 0.06 }, "studio+=0.1")
    .to("#litCeiling", { opacity: 1, duration: 0.3 }, "studio+=0.22")
    .to("#dark", { opacity: 0, duration: 3.6, ease: "power1.inOut" }, "studio+=0.5")
    .to("#litHeadlights", { "--hw": "16%", "--hh": "12%", duration: 3.6, ease: "power1.inOut" }, "studio+=0.5")
    .to(blooms, { opacity: 0.45, duration: 3 }, "studio+=1")

    // Headline
    .addLabel("copy", "studio+=2.8")
    .to(titleLines, { y: "0%", duration: 1.4, stagger: 0.15, ease: "power4.out" }, "copy")
    .to(".hero__eyebrow", { opacity: 1, duration: 1 }, "copy+=0.2")
    .to("#treatmentDescription", { opacity: 1, duration: 1 }, "copy+=0.5")
    .to("#location", { opacity: 1, duration: 1.1 }, "copy+=0.7")
    .to("#heroActions", { opacity: 1, duration: 1 }, "copy+=0.85")
    .to("#siteHeader", { autoAlpha: 1, duration: 1 }, "copy+=0.75")
    .to("#experienceBackgrounds", { autoAlpha: 1, duration: 0.8 }, "copy+=0.7")
    .to("#experiencePanel", { autoAlpha: 1, duration: 1 }, "copy+=0.9")
    .to("#scrollCue", { opacity: 1, duration: 1 }, "copy+=1.1");

  /* ---------------- 2. Camera ---------------- */
  if (!reduced) {
    gsap.fromTo(camera, { scale: 1.07 }, { scale: 1, duration: 10, ease: "power2.out" });
    gsap.to("#frame", {
      x: "+=8", y: "-=5", rotation: 0.2,
      duration: 7, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 2
    });
    if (window.matchMedia("(pointer: fine)").matches) {
      var px = gsap.quickTo(".frame", "xPercent", { duration: 1.8, ease: "power3.out" });
      var py = gsap.quickTo(".frame", "yPercent", { duration: 1.8, ease: "power3.out" });
      window.addEventListener("pointermove", function (e) {
        if (comparisonDragging) return;
        px(-50 - (e.clientX / window.innerWidth - 0.5) * 1.2);
        py(-50 - (e.clientY / window.innerHeight - 0.5) * 0.8);
      }, { passive: true });
    }
  }
  // GSAP owns the centring transform so drift/parallax compose with it
  gsap.set(".frame", { xPercent: -50, yPercent: -50, x: 0, y: 0 });

  /* ---------------- 3. Pinned scroll timeline ---------------- */
  var steps = $$("#steps li");
  var scrollTl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: "#hero",
      start: "top top",
      end: function () { return "+=" + window.innerHeight * 12; },
      pin: true,
      scrub: 1.2,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: function (self) {
        if (self.progress > 0.005 && intro.progress() < 1) intro.progress(1);
        comparison.classList.toggle("is-scroll-hidden", comparisonSelected && self.progress > 0.005);
        // run the water-flow loop only while the bodywork is wet
        if (typeof waterStart === "number") {
          var t = scrollTl.time();
          rinse.classList.toggle("is-wet", t > waterStart + 1 && t < waterStart + 5.4);
        }
        var label = scrollTl.currentLabel();
        steps.forEach(function (li) { li.classList.toggle("is-active", li.dataset.step === label); });
      }
    }
  });

  var zoomTo = function () { return reduced ? 1 : (isPortrait() ? 1.25 : 1.22); };

  scrollTl
    // Stage 0 — intro copy leaves, slow push-in towards the Ferrari
    .addLabel("zoom")
    .fromTo("#copy", { opacity: 1, y: 0 }, { opacity: 0, y: -30, duration: 0.6, immediateRender: false }, "zoom")
    .fromTo("#experiencePanel", { opacity: 1 }, { opacity: 0, duration: 0.45, immediateRender: false }, "zoom")
    .fromTo("#experienceBackgrounds", { opacity: 1 }, { opacity: 0, duration: 0.45, immediateRender: false }, "zoom")
    .fromTo("#scrollCue", { opacity: 1 }, { opacity: 0, duration: 0.25, immediateRender: false }, "zoom")
    .to(camera, { scale: zoomTo, duration: 3.2, ease: "power1.inOut" }, "zoom")

    // Stage 1 — dust, dirt and road residue spread over the bodywork
    .addLabel("dirt", "zoom+=0.6")
    .to("#dirty", { opacity: 1, duration: 1.4, ease: "power1.inOut" }, "dirt")
    .to("#dirty", { "--dw": "64%", "--dh": "60%", duration: 2.2, ease: "power1.inOut" }, "dirt")

    // Stage 1 headline
    .addLabel("detail", "dirt+=1.3")
    .fromTo("#detail", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01, immediateRender: false }, "detail")
    .to("#detail .detail__title .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "detail")
    .to("#detail .detail__sub .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "detail+=0.25")
    .to("#steps", { opacity: 1, duration: 0.3 }, "detail+=0.9")
    .to({}, { duration: 0.6 }); // hold on the dirty car before the next stage

  // Stage 2 — snow foam ----------------------------------------------------
  // Generated elements stay light: fewer on small screens.
  var small = window.matchMedia("(max-width: 767px)").matches;
  var rand = gsap.utils.random;

  // Drips along the hood edge and the lower bumper (photo coordinates).
  var svgNS = "http://www.w3.org/2000/svg";
  var dripSvg = document.getElementById("foamDrips");
  var dripRows = [
    { n: small ? 6 : 11, x: [450, 1230], y: [598, 625], len: [45, 95] },
    { n: small ? 7 : 13, x: [370, 1320], y: [698, 728], len: [30, 75] }
  ];
  var drips = [];
  dripRows.forEach(function (row) {
    for (var k = 0; k < row.n; k++) {
      var x = rand(row.x[0], row.x[1], 1), y = rand(row.y[0], row.y[1], 1);
      var line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", x); line.setAttribute("x2", x);
      line.setAttribute("y1", y); line.setAttribute("y2", y);
      line.setAttribute("stroke-width", rand(4, 9, 0.5));
      line.dataset.end = y + rand(row.len[0], row.len[1], 1);
      dripSvg.appendChild(line);
      drips.push(line);
    }
  });
  drips.sort(function (a, b) { return a.getAttribute("x1") - b.getAttribute("x1"); });

  // Foam particles over the bodywork, ordered left → right with the foam front.
  var pWrap = document.getElementById("foamParticles");
  var particles = [];
  for (var n = 0; n < (small ? 12 : 26); n++) {
    var dot = document.createElement("i");
    var size = rand(3, 10, 0.5);
    dot.style.width = dot.style.height = size + "px";
    dot.style.left = rand(24, 78, 0.1) + "%";
    dot.style.top = rand(30, 78, 0.1) + "%";
    pWrap.appendChild(dot);
    particles.push(dot);
  }
  particles.sort(function (a, b) { return parseFloat(a.style.left) - parseFloat(b.style.left); });
  var mists = $$(".foam__mist span");

  var zoomFoam = function () { return reduced ? 1 : (isPortrait() ? 1.31 : 1.28); };

  scrollTl
    .addLabel("foam")
    // previous text leaves first
    .to("#detail", { autoAlpha: 0, y: -24, duration: 0.5 }, "foam")
    // subtle extra push-in, same centre and angle
    .to(camera, { scale: zoomFoam, duration: 3, ease: "power1.inOut" }, "foam")
    // foam sweeps across from left to right
    .to("#foamImg", { "--fp": "114%", duration: 2.2, ease: "power1.inOut" }, "foam+=0.25")
    // cleaning mist travels with the foam front, then settles
    .fromTo(mists,
      { xPercent: -110, opacity: 0 },
      { xPercent: 150, opacity: 0.4, duration: 2.2, stagger: 0.18, ease: "power1.inOut", immediateRender: false }, "foam+=0.25")
    .to(mists, { opacity: 0.12, duration: 0.8 }, "foam+=2.6")
    // particles appear as the front passes, then float up slightly
    .fromTo(particles,
      { opacity: 0, y: 14 },
      { opacity: function () { return rand(0.45, 0.95); }, y: function () { return rand(-30, -8); },
        duration: 1.1, stagger: 1.9 / particles.length, ease: "power1.out", immediateRender: false }, "foam+=0.4")
    // drips run down the bodywork behind the front
    .to(drips, {
      attr: { y2: function (i, el) { return el.dataset.end; } },
      opacity: 1, duration: 1.4, stagger: 1.8 / drips.length, ease: "power1.in"
    }, "foam+=0.7")
    // stage 2 headline
    .fromTo("#foamCopy", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01, immediateRender: false }, "foam+=1.4")
    .to("#foamCopy .detail__title .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "foam+=1.4")
    .to("#foamCopy .detail__sub .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "foam+=1.65")
    .to({}, { duration: 0.6 }); // hold on the foamed car

  // Stage 3 — pressure rinse ----------------------------------------------
  // One scroll-driven value (wash.p 0→1) moves the jet impact point from
  // right to left; everything else (mask front --wx, jet, splash, mist)
  // is derived from it, so it stays in sync forwards and in reverse.
  var frame = document.getElementById("frame");
  var rinse = document.getElementById("rinse");
  var jetCone = document.getElementById("jetCone");
  var jetCore = document.getElementById("jetCore");
  var splash = document.getElementById("splash");
  var waterMists = $$(".water__mist span");
  var lance = document.getElementById("lance");
  var jetEl = document.getElementById("jet");
  var gJet = document.getElementById("g-jet");
  var gJetCore = document.getElementById("g-jet-core");
  var TIP = { x: 0.08, y: 0.89 };               // nozzle tip inside the lance cut-out
  var W = 1672, H = 941;

  // Nozzle position (screen) → photo coordinates of the (zoomed) frame
  function nozzleInPhoto() {
    var lr = lance.getBoundingClientRect(), fr = frame.getBoundingClientRect();
    return {
      x: (lr.left + lr.width * TIP.x - fr.left) / fr.width * W,
      y: (lr.top + lr.height * TIP.y - fr.top) / fr.height * H
    };
  }

  // Splash droplets (CSS-animated loop, only running while the jet is on)
  for (var s = 0; s < (small ? 12 : 28); s++) {
    var d = document.createElement("i");
    var sz = rand(2, 6, 0.5);
    var ang = rand(-170, -10) * Math.PI / 180;    // mostly upwards / sideways
    var dist = rand(30, small ? 70 : 140);
    d.style.width = d.style.height = sz + "px";
    d.style.setProperty("--dx", (Math.cos(ang) * dist).toFixed(1) + "px");
    d.style.setProperty("--dy", (Math.sin(ang) * dist * 0.7 + rand(10, 40)).toFixed(1) + "px");
    d.style.setProperty("--d", rand(0.5, 1.1).toFixed(2) + "s");
    d.style.setProperty("--delay", rand(0, 0.9).toFixed(2) + "s");
    splash.appendChild(d);
  }

  // Water running down the rinsed bodywork (dash-animated lines)
  var flowSvg = document.getElementById("waterFlow");
  var flowRows = [
    { n: small ? 5 : 11, x: [420, 1250], y: [420, 470], len: [60, 130] },
    { n: small ? 5 : 11, x: [370, 1320], y: [600, 650], len: [50, 110] }
  ];
  flowRows.forEach(function (row) {
    for (var k = 0; k < row.n; k++) {
      var fx = rand(row.x[0], row.x[1], 1), fy = rand(row.y[0], row.y[1], 1);
      var fl = document.createElementNS(svgNS, "line");
      fl.setAttribute("x1", fx); fl.setAttribute("x2", fx + rand(-6, 6, 1));
      fl.setAttribute("y1", fy); fl.setAttribute("y2", fy + rand(row.len[0], row.len[1], 1));
      fl.setAttribute("stroke-width", rand(1.5, 3.5, 0.5));
      fl.style.animationDelay = rand(0, 0.9).toFixed(2) + "s";
      flowSvg.appendChild(fl);
    }
  });

  var wash = { p: 0 };
  function renderWash() {
    var p = wash.p;
    var wx = 112 - p * 127;                                  // front: 112% → -15%
    var tx = gsap.utils.clamp(330, 1300, (wx - 2) / 100 * W); // impact point on the car
    var ty = 455 + Math.sin(p * Math.PI) * 25 + p * 45;
    frame.style.setProperty("--wx", wx.toFixed(2) + "%");

    // jet cone: narrow at the nozzle, fanning out towards the impact
    var N = nozzleInPhoto();
    var dx = tx - N.x, dy = ty - N.y, len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    jetCone.setAttribute("points", [
      (N.x + nx * 2) + "," + (N.y + ny * 2),
      (tx + nx * 30) + "," + (ty + ny * 30),
      (tx - nx * 30) + "," + (ty - ny * 30),
      (N.x - nx * 2) + "," + (N.y - ny * 2)
    ].join(" "));
    jetCore.setAttribute("x1", N.x); jetCore.setAttribute("y1", N.y);
    jetCore.setAttribute("x2", tx);  jetCore.setAttribute("y2", ty);
    [gJet, gJetCore].forEach(function (g) {
      g.setAttribute("x1", N.x); g.setAttribute("y1", N.y);
      g.setAttribute("x2", tx);  g.setAttribute("y2", ty);
    });

    var left = (tx / W * 100) + "%", top = (ty / H * 100) + "%";
    splash.style.left = left; splash.style.top = top;
    waterMists.forEach(function (m, i) { m.style.left = (tx / W * 100 - (i ? 8 : 20)) + "%"; });
    splash.classList.toggle("is-on", p > 0.002 && p < 0.998);
  }

  // Keep the jet attached to the nozzle while the camera drifts between scroll updates
  gsap.ticker.add(function () {
    if (parseFloat(gsap.getProperty(jetEl, "opacity")) > 0.01) renderWash();
  });

  var zoomWash = function () { return reduced ? 1 : (isPortrait() ? 1.33 : 1.3); };
  var waterStart;

  scrollTl
    .addLabel("water")
    // previous text out
    .to("#foamCopy", { autoAlpha: 0, y: -24, duration: 0.5 }, "water")
    // pressure washer enters from the upper-right corner
    .fromTo("#lance", { xPercent: 22, yPercent: -40, opacity: 0 },
      { xPercent: 0, yPercent: 0, opacity: 1, duration: 0.8, ease: "power2.out", immediateRender: false }, "water+=0.1")
    .to(camera, { scale: zoomWash, duration: 4.4, ease: "power1.inOut" }, "water")
    // jet on
    .fromTo("#jet", { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, "water+=0.85")
    .fromTo(splash, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, "water+=0.85")
    .fromTo(waterMists, { opacity: 0 }, { opacity: 0.45, duration: 0.6, stagger: 0.2, immediateRender: false }, "water+=0.9")
    .fromTo("#waterFlow", { opacity: 0 }, { opacity: 0.85, duration: 0.8, immediateRender: false }, "water+=1.1")
    // the jet sweeps right → left, foam is washed away behind it
    .to(wash, { p: 1, duration: 3, ease: "none", onUpdate: renderWash }, "water+=0.9")
    .addLabel("cleaning", "water+=2.4")
    // metallic reflections build up on the rinsed paint
    .to("#rinseGloss", { opacity: 0.32, duration: 2.6, ease: "power1.in" }, "water+=1.6")
    .fromTo("#rinseSheen", { xPercent: 190, opacity: 0 },
      { xPercent: -110, opacity: 1, duration: 1.8, ease: "power1.inOut", immediateRender: false }, "water+=3.2")
    // jet off, washer leaves, water drains away
    .to(["#jet", splash], { opacity: 0, duration: 0.25 }, "water+=3.9")
    .to(waterMists, { opacity: 0, duration: 1 }, "water+=3.9")
    .to("#lance", { xPercent: 22, yPercent: -40, opacity: 0, duration: 0.8, ease: "power2.in" }, "water+=4.0")
    .to("#waterFlow", { opacity: 0, duration: 1.2 }, "water+=4.2")
    // stage 3 headline
    .fromTo("#rinseCopy", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01, immediateRender: false }, "water+=1.6")
    .to("#rinseCopy .detail__title .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "water+=1.6")
    .to("#rinseCopy .detail__sub .line > span", { y: "0%", duration: 1, ease: "power3.out" }, "water+=1.85")
    .to({}, { duration: 0.6 }); // hold on the clean, glossy car

  waterStart = scrollTl.labels.water;

  // Next stage (empty for now):
  //  finish → drying & final finishing (not implemented yet)
  ["finish"].forEach(function (name) {
    scrollTl.addLabel(name).to({}, { duration: 1 });
  });

  function addStage(name, build) {
    var sub = gsap.timeline();
    build(sub);
    scrollTl.add(sub, name);
    ScrollTrigger.refresh();
    return sub;
  }

  /* ---------------- Start ---------------- */
  function start() {
    if (reduced) { intro.progress(1); return; }
    intro.play(0);
  }
  var img = document.querySelector(".shot--base");
  var ready = Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    img.decode ? img.decode().catch(function () {}) : Promise.resolve()
  ]);
  ready.then(start);

  window.REVIVE = { intro: intro, scrollTl: scrollTl, addStage: addStage, experience: experienceData };
})();
