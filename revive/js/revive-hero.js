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
  var letters = $$(".logo__mark > *");
  var blooms = $$(".bloom");
  var titleLines = $$(".hero__title .line > span");

  function logoCentreOffset() {
    var r = logo.getBoundingClientRect();
    return window.innerHeight / 2 - (r.top + r.height / 2);
  }

  /* ---------------- 1. Intro ---------------- */
  var intro = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });

  intro
    // Logo fades in at the centre, then settles at the top
    .set(logo, { y: logoCentreOffset, scale: 1.8 })
    .addLabel("logo", 0.5)
    .fromTo(letters,
      { opacity: 0, filter: "blur(14px)", y: 6 },
      { opacity: 1, filter: "blur(0px)", y: 0, duration: 1.5, stagger: 0.11, ease: "power3.out" }, "logo")
    .to(".logo__sub", { opacity: 1, duration: 1.1 }, "logo+=1.1")
    .to(logo, { y: 0, scale: 1, duration: 1.4, ease: "power3.inOut" }, "logo+=2.5")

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
    .to("#location", { opacity: 1, duration: 1.1 }, "copy+=0.7")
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
      end: function () { return "+=" + window.innerHeight * 9; },
      pin: true,
      scrub: 1.2,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: function (self) {
        if (self.progress > 0.005 && intro.progress() < 1) intro.progress(1);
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

  // Upcoming stages (one unit each, empty for now).
  //  water    → pressure rinse (not implemented yet)
  //  cleaning → contact wash / decontamination
  //  finish   → clean, glossy reveal
  ["water", "cleaning", "finish"].forEach(function (name) {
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

  window.REVIVE = { intro: intro, scrollTl: scrollTl, addStage: addStage };
})();
