/* REVIVE — sections below the hero: interactive price list, extras, Esperienza REVIVE,
   business volumes and booking hand-off. All prices come from window.REVIVE_PRICING. */
(function () {
  "use strict";
  var P = window.REVIVE_PRICING;
  if (!P) return;

  var gsap = window.gsap;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var animate = !!gsap && !reduced;
  var byId = function (id) { return document.getElementById(id); };
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };
  var formatter = new Intl.NumberFormat("it-IT", { style: "currency", currency: P.currency || "EUR", maximumFractionDigits: 0 });
  var euro = function (value) { return formatter.format(Math.round(value)); };
  var VEHICLE_TYPE = { S: "City Car", M: "Berlina", L: "SUV / Crossover", XL: "Auto sportiva / Supercar" };

  var state = { customer: "private", size: 1, pkg: null, extras: {}, open: {}, volume: 3 };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }
  function isHeavy() { return state.customer === "heavy"; }
  function sizes() { return P.customers[state.customer].sizes; }
  function sizeLabel() { return sizes()[state.size]; }
  function packages() { return isHeavy() ? P.heavyPackages : P.carPackages; }
  function priceOf(item) {
    var row = item && item[state.customer];
    if (!row) return null;
    var value = row[state.size];
    return typeof value === "number" && value >= 0 ? value : null;
  }
  function groupIds() { return isHeavy() ? ["cabin"] : ["interior", "exterior"]; }
  function currentPackage() {
    var list = packages();
    return list.filter(function (item) { return item.id === state.pkg; })[0] || list.filter(function (item) { return item.recommended; })[0] || list[0];
  }
  function selectedExtras() {
    var out = [];
    groupIds().forEach(function (groupId) {
      P.extras[groupId].items.forEach(function (item) {
        var price = priceOf(item);
        if (state.extras[item.id] && price !== null) out.push({ item: item, price: price });
      });
    });
    return out;
  }
  function estimate() {
    var pkgPrice = priceOf(currentPackage()) || 0;
    return selectedExtras().reduce(function (sum, extra) { return sum + extra.price; }, pkgPrice);
  }

  /* Smoothly counts a price element from its current value to the next one. */
  function setPrice(node, value, fallback) {
    if (!node) return;
    node.classList.toggle("is-text", !value);
    if (value === null || value === undefined) { node.textContent = fallback || "Su preventivo"; node.dataset.value = ""; return; }
    if (value === 0) { node.textContent = "Su preventivo"; node.dataset.value = ""; return; }
    var from = parseFloat(node.dataset.value);
    node.dataset.value = String(value);
    if (!animate || isNaN(from) || from === value) { node.textContent = euro(value); return; }
    var counter = { value: from };
    gsap.killTweensOf(node._counter || {});
    node._counter = counter;
    gsap.to(counter, { value: value, duration: 0.6, ease: "power2.out", onUpdate: function () { node.textContent = euro(counter.value); } });
  }

  /* ---------- Category and size controls ---------- */
  var customerChoices = byId("customerChoices");
  var sizeChoices = byId("sizeChoices");

  function radioButton(label, checked, onSelect, title) {
    var button = el("button", "", label);
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", checked ? "true" : "false");
    button.tabIndex = checked ? 0 : -1;
    if (title) button.title = title;
    button.addEventListener("click", onSelect);
    return button;
  }
  function radioKeys(group) {
    group.addEventListener("keydown", function (event) {
      var buttons = $$("button", group);
      var index = buttons.indexOf(document.activeElement);
      if (index < 0) return;
      var next = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % buttons.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + buttons.length) % buttons.length;
      if (next === null) return;
      event.preventDefault();
      buttons[next].click();
      var refreshed = $$("button", group);
      if (refreshed[next]) refreshed[next].focus();
    });
  }
  radioKeys(customerChoices);
  radioKeys(sizeChoices);

  function renderControls() {
    customerChoices.replaceChildren();
    Object.keys(P.customers).forEach(function (key) {
      customerChoices.appendChild(radioButton(P.customers[key].label, key === state.customer, function () { setCustomer(key); }));
    });
    sizeChoices.replaceChildren();
    sizeChoices.setAttribute("aria-label", isHeavy() ? "Dimensione della cabina" : "Dimensione del veicolo");
    sizes().forEach(function (size, index) {
      sizeChoices.appendChild(radioButton(size, index === state.size, function () { setSize(index); }, P.sizeDescriptions[size]));
    });
    var tail = byId("pricingTitleTail");
    var tailText = isHeavy() ? "per il tuo mezzo." : "per la tua auto.";
    if (tail && tail.textContent !== tailText) {
      if (animate) gsap.timeline().to(tail, { opacity: 0, y: -10, duration: 0.2 }).add(function () { tail.textContent = tailText; }).fromTo(tail, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" });
      else tail.textContent = tailText;
    }
    byId("pricingContext").textContent = (isHeavy() ? "Cabina " : "Taglia ") + sizeLabel() + " · " + (P.sizeDescriptions[sizeLabel()] || "") + " · Listino " + P.customers[state.customer].label;
  }

  /* ---------- Service cards ---------- */
  var serviceGrid = byId("serviceGrid");

  function buildCard(item) {
    var card = el("article", "service-card" + (item.recommended ? " is-recommended" : ""));
    card.dataset.id = item.id;
    var image = el("img", "service-card__image");
    image.src = item.image; image.alt = ""; image.loading = "lazy";
    var tag = el("span", "service-card__tag", item.recommended ? "Consigliato" : item.tag);
    var content = el("div", "service-card__content");
    var title = el("h3", "", item.title);
    var description = el("p", "", item.description);
    var list = el("ul");
    item.includes.forEach(function (entry) { list.appendChild(el("li", "", entry)); });
    var bottom = el("div", "service-card__bottom");
    var price = el("div", "service-card__price");
    var priceLabel = el("small", "", "");
    var priceValue = el("strong");
    priceValue.dataset.price = "";
    price.append(priceLabel, priceValue);
    var actions = el("div", "service-card__actions");
    var select = el("button", "service-card__select", "Seleziona");
    select.type = "button";
    select.addEventListener("click", function () { selectPackage(item.id); });
    var request = el("button", "service-card__request", "Richiedi");
    request.type = "button";
    request.addEventListener("click", function () { selectPackage(item.id); requestConfiguration(item); });
    actions.append(select, request);
    bottom.append(price, actions);
    content.append(title, description, list, bottom);
    card.append(image, tag, content);
    return card;
  }
  function renderCards(withTransition) {
    var build = function () {
      serviceGrid.replaceChildren();
      packages().forEach(function (item) { serviceGrid.appendChild(buildCard(item)); });
      updateCards();
      if (withTransition && animate) gsap.fromTo(serviceGrid.children, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: "power3.out" });
    };
    if (withTransition && animate && serviceGrid.children.length) {
      gsap.to(serviceGrid.children, { opacity: 0, y: -12, duration: 0.22, stagger: 0.03, ease: "power1.in", onComplete: build });
    } else build();
  }
  function updateCards() {
    var selected = currentPackage();
    $$(".service-card", serviceGrid).forEach(function (card) {
      var item = packages().filter(function (entry) { return entry.id === card.dataset.id; })[0];
      if (!item) return;
      var isSelected = item.id === selected.id;
      card.classList.toggle("is-selected", isSelected);
      var select = card.querySelector(".service-card__select");
      select.setAttribute("aria-pressed", isSelected ? "true" : "false");
      select.textContent = isSelected ? "Selezionato ✓" : "Seleziona";
      card.querySelector(".service-card__price small").textContent = (isHeavy() ? "Cabina " : "Taglia ") + sizeLabel();
      setPrice(card.querySelector("[data-price]"), priceOf(item));
    });
  }

  /* ---------- Extras ---------- */
  var accordions = byId("extraAccordions");

  function toggleGroup(groupId, head, body) {
    var open = !state.open[groupId];
    state.open[groupId] = open;
    head.setAttribute("aria-expanded", String(open));
    if (!animate) { body.classList.toggle("is-open", open); return; }
    if (open) {
      body.classList.add("is-open");
      gsap.fromTo(body, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.45, ease: "power2.out" });
      gsap.fromTo(body.children, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.035, delay: 0.08 });
    } else {
      gsap.to(body, { height: 0, opacity: 0, duration: 0.35, ease: "power2.inOut", onComplete: function () { body.classList.remove("is-open"); gsap.set(body, { clearProps: "height,opacity" }); } });
    }
  }
  function buildGroup(groupId) {
    var group = P.extras[groupId];
    var wrapper = el("div", "extra-group");
    var head = el("button", "extra-group__head");
    head.type = "button";
    var bodyId = "extra-" + groupId;
    head.setAttribute("aria-controls", bodyId);
    head.setAttribute("aria-expanded", state.open[groupId] ? "true" : "false");
    var image = el("img"); image.src = group.image; image.alt = ""; image.loading = "lazy";
    var copy = el("span");
    copy.append(el("strong", "", group.label), el("small", "", group.subtitle));
    var counter = el("em", "extra-group__count");
    counter.dataset.groupCount = groupId;
    var plus = el("span", "extra-group__plus");
    plus.setAttribute("aria-hidden", "true");
    head.append(image, copy, counter, plus);
    var body = el("div", "extra-group__body" + (state.open[groupId] ? " is-open" : ""));
    body.id = bodyId;
    group.items.forEach(function (item) {
      var label = el("label", "extra-item");
      var input = el("input");
      input.type = "checkbox"; input.value = item.id; input.dataset.extra = item.id;
      input.addEventListener("change", function () { state.extras[item.id] = input.checked; updateTotals(); updateGroupCounts(); });
      var text = el("span");
      text.append(el("strong", "", item.title), el("small", "", item.description));
      var price = el("b");
      price.dataset.extraPrice = item.id;
      label.append(input, text, price);
      body.appendChild(label);
    });
    head.addEventListener("click", function () { toggleGroup(groupId, head, body); });
    wrapper.append(head, body);
    return wrapper;
  }
  function renderExtras(withTransition) {
    var build = function () {
      accordions.replaceChildren();
      groupIds().forEach(function (groupId) { accordions.appendChild(buildGroup(groupId)); });
      updateExtras();
      if (withTransition && animate) gsap.fromTo(accordions.children, { opacity: 0, x: 18 }, { opacity: 1, x: 0, duration: 0.5, stagger: 0.07, ease: "power2.out" });
    };
    if (withTransition && animate && accordions.children.length) {
      gsap.to(accordions.children, { opacity: 0, duration: 0.18, onComplete: build });
    } else build();
  }
  function updateExtras() {
    groupIds().forEach(function (groupId) {
      P.extras[groupId].items.forEach(function (item) {
        var input = accordions.querySelector('[data-extra="' + item.id + '"]');
        var priceNode = accordions.querySelector('[data-extra-price="' + item.id + '"]');
        if (!input || !priceNode) return;
        var price = priceOf(item);
        var available = price !== null;
        input.disabled = !available;
        if (!available) state.extras[item.id] = false;
        input.checked = !!state.extras[item.id];
        input.closest(".extra-item").classList.toggle("is-unavailable", !available);
        if (available) setPrice(priceNode, price);
        else { priceNode.textContent = "Non previsto"; priceNode.dataset.value = ""; }
      });
    });
    updateGroupCounts();
  }
  function updateGroupCounts() {
    $$("[data-group-count]", accordions).forEach(function (node) {
      var count = P.extras[node.dataset.groupCount].items.filter(function (item) { return state.extras[item.id] && priceOf(item) !== null; }).length;
      node.textContent = count ? count + " selezionat" + (count === 1 ? "o" : "i") : "";
    });
  }

  /* ---------- Totals, Esperienza REVIVE, business ---------- */
  function updateTotals() {
    var total = estimate();
    var pkg = currentPackage();
    setPrice(byId("quoteTotal"), total);
    setPrice(byId("quoteBarTotal"), total);
    var extrasCount = selectedExtras().length;
    var summary = byId("quoteSummary");
    if (summary) summary.textContent = pkg.title + (extrasCount ? " + " + extrasCount + " extra" : "") + " · " + (isHeavy() ? "cabina " : "taglia ") + sizeLabel() + ". Prezzo comunicato su WhatsApp dopo la valutazione.";
    byId("quoteBarLabel").textContent = pkg.title + (extrasCount ? " + " + extrasCount + " extra" : "") + " · " + P.customers[state.customer].label + " · " + sizeLabel();
    updateExperience();
    updateVolume();
  }
  function updateExperience() {
    var price = priceOf(P.experience);
    byId("experienceSize").textContent = isHeavy() ? "Disponibile per auto" : "Taglia " + sizeLabel() + " · " + P.customers[state.customer].label;
    setPrice(byId("experiencePrice"), price, "Solo auto");
  }
  function updateBusiness() {
    var card = document.querySelector('[data-business-request="Mantenimento flotta"]');
    if (!card) return;
    var article = card.closest("article");
    var note = article.querySelector(".business-price");
    if (!note) { note = el("p", "business-price"); article.insertBefore(note, card); }
    var row = P.business.maintenance[state.customer];
    var value = row ? row[state.size] : null;
    note.textContent = value ? "Da " + euro(value) + " / intervento · cabina " + sizeLabel() : "Tariffa per intervento su preventivo";
  }
  function volumeTier(count) {
    var tiers = P.business.volumeDiscounts;
    var match = tiers[0];
    tiers.forEach(function (tier) { if (count >= tier.from) match = tier; });
    return match;
  }
  function renderTiers() {
    var list = byId("volumeTiers");
    list.replaceChildren();
    P.business.volumeDiscounts.forEach(function (tier) {
      var item = el("li");
      item.dataset.from = tier.from;
      item.append(el("span", "", tier.label), el("b", "", tier.custom ? "Su misura" : (tier.discount ? "−" + tier.discount + "%" : "Listino")));
      list.appendChild(item);
    });
  }
  function updateVolume() {
    var count = state.volume;
    var tier = volumeTier(count);
    var unit = estimate();
    byId("volumeCount").textContent = count;
    byId("volumeBase").textContent = "Calcolato su " + currentPackage().title + (selectedExtras().length ? " con extra" : "") + " · " + (isHeavy() ? "cabina " : "taglia ") + sizeLabel() + (unit ? " (" + euro(unit) + " a veicolo)." : ".");
    byId("volumeDiscount").textContent = tier.custom ? "Su misura" : (tier.discount ? "−" + tier.discount + "%" : "—");
    if (tier.custom) setPrice(byId("volumeTotal"), null, "Preventivo dedicato");
    else setPrice(byId("volumeTotal"), unit * count * (1 - (tier.discount || 0) / 100));
    $$("li", byId("volumeTiers")).forEach(function (item) { item.classList.toggle("is-active", Number(item.dataset.from) === tier.from); });
    var range = byId("volumeRange");
    range.style.setProperty("--fill", ((count - range.min) / (range.max - range.min) * 100) + "%");
  }

  /* ---------- State changes ---------- */
  function setCustomer(key) {
    if (key === state.customer) return;
    var wasHeavy = isHeavy();
    state.customer = key;
    if (wasHeavy !== isHeavy()) { state.size = isHeavy() ? 0 : 1; state.pkg = null; state.open = {}; state.open[groupIds()[0]] = true; }
    state.size = Math.min(state.size, sizes().length - 1);
    renderControls();
    if (wasHeavy !== isHeavy()) { renderCards(true); renderExtras(true); }
    else { updateCards(); updateExtras(); }
    updateBusiness();
    updateTotals();
  }
  function setSize(index) {
    if (index === state.size) return;
    state.size = index;
    renderControls();
    updateCards(); updateExtras(); updateBusiness(); updateTotals();
  }
  function selectPackage(id) {
    state.pkg = id;
    updateCards(); updateTotals();
  }

  /* ---------- Requests: booking form, or WhatsApp when a number is configured ---------- */
  function configurationLines(service, extraLines) {
    var pkgPrice = priceOf(service);
    var lines = [
      "Profilo: " + P.customers[state.customer].label,
      (isHeavy() ? "Cabina: " : "Taglia: ") + sizeLabel() + " (" + (P.sizeDescriptions[sizeLabel()] || "") + ")",
      "Servizio: " + service.title + (pkgPrice ? " — " + euro(pkgPrice) : "")
    ];
    var extras = selectedExtras();
    if (extras.length) lines.push("Extra: " + extras.map(function (extra) { return extra.item.title + (extra.price ? " (" + euro(extra.price) + ")" : ""); }).join(", "));
    (extraLines || []).forEach(function (line) { lines.push(line); });
    var total = (pkgPrice || 0) + extras.reduce(function (sum, extra) { return sum + extra.price; }, 0);
    if (total) lines.push("Totale stimato: " + euro(total));

    return lines;
  }
  function sendRequest(service, details, summary, image) {
    if (window.REVIVE && window.REVIVE.openBooking) {
      window.REVIVE.openBooking({ service: service, summary: summary, details: details, image: image });
    }
  }
  function requestConfiguration(item) {
    var service = item || currentPackage();
    var lines = configurationLines(service);
    var extras = selectedExtras().length;
    var total = (priceOf(service) || 0) + selectedExtras().reduce(function (sum, extra) { return sum + extra.price; }, 0);
    sendRequest(service.title, lines.join("\n"), P.customers[state.customer].label + " · " + (isHeavy() ? "cabina " : "taglia ") + sizeLabel() + (extras ? " · " + extras + " extra" : "") + (total ? " · Stima " + euro(total) : ""), service.image);
  }
  byId("requestSelection").addEventListener("click", function () { requestConfiguration(); });
  byId("quoteBarRequest").addEventListener("click", function () { requestConfiguration(); });

  $$("[data-package-request]").forEach(function (button) {
    button.addEventListener("click", function () {
      var price = priceOf(P.experience);
      var lines = [
        "Profilo: " + P.customers[state.customer].label,
        (isHeavy() ? "Cabina: " : "Taglia: ") + sizeLabel(),
        "Pacchetto: " + P.experience.title + (price ? " — " + euro(price) : ""),
        "Inclusi: interni completi, correzione esterna, " + P.experience.includedExtras + " extra a scelta, report fotografico",
      ];
      sendRequest(P.experience.title, lines.join("\n"), price ? "Stima " + euro(price) : "Interni, esterni, 4 extra e report fotografico", P.experience.image);
    });
  });
  $$("[data-business-request]").forEach(function (button) {
    button.addEventListener("click", function () {
      var name = button.dataset.businessRequest;
      var tier = volumeTier(state.volume);
      var lines = [
        "Richiesta business: " + name,
        "Profilo: " + P.customers[state.customer].label + " · " + (isHeavy() ? "cabina " : "taglia ") + sizeLabel(),
        "Veicoli al mese: " + state.volume + " (" + (tier.custom ? "sconto su misura" : "sconto " + (tier.discount || 0) + "%") + ")"
      ];
      sendRequest(name, lines.join("\n"), "Piano business su misura", "images/revive-hero.webp");
    });
  });
  byId("volumeRequest").addEventListener("click", function () {
    var tier = volumeTier(state.volume);
    var monthly = tier.custom ? null : estimate() * state.volume * (1 - (tier.discount || 0) / 100);
    if (!monthly) monthly = null;
    var lines = configurationLines(currentPackage(), [
      "Veicoli al mese: " + state.volume,
      "Sconto volume: " + (tier.custom ? "su misura" : (tier.discount || 0) + "%"),
      monthly ? "Stima mensile: " + euro(monthly) : "Preventivo mensile su misura"
    ]);
    sendRequest("Piano volumi · " + currentPackage().title, lines.join("\n"), state.volume + " veicoli al mese", currentPackage().image);
  });
  byId("volumeRange").addEventListener("input", function (event) { state.volume = Number(event.target.value); updateVolume(); });

  /* ---------- Come lavoriamo: expanding cards ---------- */
  $$(".method-grid article").forEach(function (card, index, cards) {
    card.tabIndex = 0;
    var activate = function () { cards.forEach(function (other) { other.classList.toggle("is-active", other === card); }); };
    card.addEventListener("mouseenter", activate);
    card.addEventListener("focus", activate);
    card.addEventListener("click", activate);
  });

  /* ---------- Contact: slow drifting particles ---------- */
  (function stars() {
    var canvas = byId("contactStars");
    if (!canvas || !canvas.getContext) return;
    var context = canvas.getContext("2d");
    var dots = [];
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var width = 0, height = 0, running = false, frame = 0;
    function resize() {
      var box = canvas.getBoundingClientRect();
      width = box.width; height = box.height;
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      var count = Math.round(Math.min(70, width * height / 18000));
      dots = [];
      for (var i = 0; i < count; i += 1) {
        dots.push({ x: Math.random() * width, y: Math.random() * height, r: Math.random() * 1.3 + 0.3, a: Math.random() * 0.55 + 0.15, vx: (Math.random() - 0.5) * 0.08, vy: -(Math.random() * 0.12 + 0.02), gold: true, t: Math.random() * Math.PI * 2 });
      }
      draw(0);
    }
    function draw(step) {
      context.clearRect(0, 0, width, height);
      dots.forEach(function (dot) {
        dot.x += dot.vx * step; dot.y += dot.vy * step; dot.t += 0.02 * step;
        if (dot.y < -4) { dot.y = height + 4; dot.x = Math.random() * width; }
        if (dot.x < -4) dot.x = width + 4; else if (dot.x > width + 4) dot.x = -4;
        var alpha = dot.a * (0.7 + Math.sin(dot.t) * 0.3);
        context.beginPath();
        context.fillStyle = dot.gold ? "rgba(198,164,106," + alpha + ")" : "rgba(245,243,239," + alpha + ")";
        context.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        context.fill();
      });
    }
    function loop() { if (!running) return; draw(1); frame = window.requestAnimationFrame(loop); }
    resize();
    window.addEventListener("resize", function () { window.clearTimeout(frame); resize(); });
    if (reduced || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (entries) {
      var visible = entries[0].isIntersecting;
      if (visible && !running) { running = true; loop(); }
      else if (!visible) { running = false; window.cancelAnimationFrame(frame); }
    }).observe(canvas);
  }());

  /* ---------- Initial render ---------- */
  state.open[groupIds()[0]] = true;
  renderControls();
  renderCards(false);
  renderExtras(false);
  renderTiers();
  updateBusiness();
  updateTotals();

  /* ---------- Scroll reveals and the floating estimate ---------- */
  var sections = $$(".reveal-section");
  var quoteBar = byId("quoteBar");
  var ScrollTrigger = window.ScrollTrigger;
  if (!animate || !ScrollTrigger) {
    sections.forEach(function (section) { section.style.opacity = 1; section.style.transform = "none"; });
    if (quoteBar) quoteBar.classList.add("is-static");
    return;
  }
  gsap.registerPlugin(ScrollTrigger);
  /* Hero → Prezzi: the cinematic stage recedes into a rounded frame and dims while the
     price section, lit by a soft echo of the hero photo, rises over it. */
  gsap.timeline({ scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: 0.6 } })
    .to(".hero__stage", { scale: 0.9, borderRadius: 28, ease: "none" }, 0)
    .to(".hero__stage", { opacity: 0.35, ease: "power1.in" }, 0)
    .to("#copy, #experiencePanel", { y: -60, ease: "none" }, 0);
  /* Footer logo: wipes in from the left, sharpens, then a gold light keeps passing across it */
  var footerBrand = byId("footerBrand");
  if (footerBrand) {
    gsap.timeline({ scrollTrigger: { trigger: footerBrand, start: "top 88%", once: true }, onComplete: function () { footerBrand.classList.add("is-shining"); } })
      .fromTo(".revive-footer__mark", { clipPath: "inset(0 100% 0 0)", filter: "blur(10px)", opacity: 0.2 }, { clipPath: "inset(0 0% 0 0)", filter: "blur(0px)", opacity: 1, duration: 1.6, ease: "power3.inOut" })
      .fromTo(footerBrand, { y: 40 }, { y: 0, duration: 1.6, ease: "power3.out" }, 0);
    gsap.fromTo(footerBrand, { scale: 0.96 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".revive-footer", start: "top bottom", end: "bottom bottom", scrub: true } });
  }
  gsap.fromTo(".pricing-section__glow", { opacity: 0.2, scale: 1.15 }, { opacity: 1, scale: 1, ease: "none", scrollTrigger: { trigger: "#prezzi", start: "top bottom", end: "top 20%", scrub: true } });
  sections.forEach(function (section) {
    gsap.to(section, { opacity: 1, y: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: section, start: "top 82%", once: true } });
    var heading = section.querySelector(".section-heading h2, .extras-intro h2, .experience-package h2, .contact-inner h2");
    if (heading) gsap.from(heading, { yPercent: 18, opacity: 0, duration: 1.1, ease: "power3.out", scrollTrigger: { trigger: section, start: "top 78%", once: true } });
  });
  gsap.from(".service-grid", { opacity: 0, y: 30, duration: 0.9, ease: "power3.out", scrollTrigger: { trigger: ".service-grid", start: "top 85%", once: true } });
  gsap.from(".business-grid article", { opacity: 0, y: 26, duration: 0.8, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: ".business-grid", start: "top 85%", once: true } });
  gsap.from(".method-grid article", { opacity: 0, y: 30, duration: 0.8, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: ".method-grid", start: "top 85%", once: true } });
  gsap.fromTo(".experience-package > img", { scale: 1.12 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".experience-package", start: "top bottom", end: "bottom top", scrub: true } });
  ScrollTrigger.create({
    trigger: "#serviceGrid", start: "top 75%", endTrigger: "#esperienza-revive", end: "top 70%",
    onToggle: function (self) { quoteBar.classList.toggle("is-visible", self.isActive); }
  });
}());
