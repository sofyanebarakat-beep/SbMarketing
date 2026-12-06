(function () {
  "use strict";
  var form = document.querySelector("[data-loyalty-signup]");
  var panel = document.querySelector(".signup-panel");
  if (!form || !panel) return;
  var leadDb = window.SB_SUPABASE && window.supabase ? window.supabase.createClient(window.SB_SUPABASE.url, window.SB_SUPABASE.key) : null;

  document.querySelectorAll("[data-signup-reveal]").forEach(function (element, index) {
    window.setTimeout(function () { element.classList.add("is-visible"); }, 120 + index * 160);
  });

  var required = Array.from(form.querySelectorAll("input[required]:not([type=checkbox])"));
  var bar = panel.querySelector("[data-progress-bar]");
  var label = panel.querySelector("[data-progress-label]");
  function updateProgress() {
    var complete = required.filter(function (input) { return input.validity.valid && input.value.trim(); }).length;
    bar.style.width = (complete / required.length * 100) + "%";
    label.textContent = complete + "/" + required.length;
  }
  form.addEventListener("input", updateProgress);
  updateProgress();

  var phoneInput = form.elements.phone_display;
  var phoneValue = form.elements.phone;
  var phoneStatus = form.querySelector("[data-phone-status]");
  var phone = null;
  if (phoneInput && window.intlTelInput) {
    phone = window.intlTelInput(phoneInput, {
      initialCountry: "auto",
      separateDialCode: true,
      nationalMode: true,
      strictMode: true,
      geoIpLookup: function (success, failure) {
        fetch("https://ipapi.co/country_code/")
          .then(function (response) { return response.ok ? response.text() : Promise.reject(); })
          .then(function (country) { success(country.trim().toLowerCase()); })
          .catch(function () { success("fr"); });
      },
      loadUtils: function () { return import("https://cdn.jsdelivr.net/npm/intl-tel-input@25.12.5/build/js/utils.js"); }
    });
    phoneInput.addEventListener("input", function () {
      phoneInput.setCustomValidity("");
      phoneStatus.classList.remove("is-error");
    });
    phoneInput.addEventListener("countrychange", function () {
      phoneInput.setCustomValidity("");
      phoneStatus.classList.remove("is-error");
    });
  }

  var detect = form.querySelector("[data-detect-location]");
  var locationInput = form.elements.location;
  var status = form.querySelector("[data-location-status]");
  detect.addEventListener("click", function () {
    if (!navigator.geolocation) { status.textContent = form.dataset.locationError; return; }
    detect.disabled = true;
    status.textContent = form.dataset.detecting;
    navigator.geolocation.getCurrentPosition(async function (position) {
      var latitude = position.coords.latitude;
      var longitude = position.coords.longitude;
      form.elements.latitude.value = latitude.toFixed(6);
      form.elements.longitude.value = longitude.toFixed(6);
      form.elements.location_accuracy.value = Math.round(position.coords.accuracy);
      try {
        var response = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&lat=" + encodeURIComponent(latitude) + "&lon=" + encodeURIComponent(longitude), { headers: { "Accept-Language": document.documentElement.lang || "fr" } });
        var result = response.ok ? await response.json() : null;
        var address = result && result.address || {};
        var city = address.city || address.town || address.village || address.municipality || address.hamlet || address.county;
        if (!city || !address.country) throw new Error("City not found");
        locationInput.value = city + ", " + address.country;
        status.textContent = "✓ " + form.dataset.detected;
      } catch (error) {
        status.textContent = form.dataset.locationError;
        locationInput.focus();
      }
      detect.disabled = false;
      updateProgress();
    }, function () {
      status.textContent = form.dataset.locationError;
      detect.disabled = false;
      locationInput.focus();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });

  // Which button, trade or ad campaign led here. Campaign tags are read from this URL or the previous page of this site.
  function leadSource() {
    var here = new URLSearchParams(window.location.search), before = new URLSearchParams();
    try { var from = new URL(document.referrer); if (from.origin === window.location.origin) before = from.searchParams; } catch (error) {}
    return [here.get("source")].concat(["utm_source", "utm_campaign", "utm_term"].map(function (key) { return here.get(key) || before.get(key); })).filter(Boolean).join(" / ").slice(0, 200) || null;
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (phone && !phone.isValidNumber()) {
      phoneInput.setCustomValidity(form.dataset.phoneError);
      phoneStatus.textContent = form.dataset.phoneError;
      phoneStatus.classList.add("is-error");
      phoneInput.reportValidity();
      return;
    }
    if (phone) phoneValue.value = phone.getNumber();
    var button = form.querySelector(".signup-submit");
    button.disabled = true;
    button.querySelector("span").textContent = form.dataset.submitting;
    if (!leadDb) { button.disabled = false; button.querySelector("span").textContent = form.dataset.submitError; return; }
    var data = new FormData(form);
    var result = await leadDb.from("loyalty_access_leads").insert({
      business_name: data.get("business_name"), full_name: data.get("full_name"), email: data.get("email"),
      phone: data.get("phone"), location: data.get("location"), language: data.get("language") || "fr",
      latitude: data.get("latitude") || null, longitude: data.get("longitude") || null,
      location_accuracy: data.get("location_accuracy") || null,
      source: leadSource()
    });
    if (result.error) { button.disabled = false; button.querySelector("span").textContent = form.dataset.submitError; return; }
    if (window.sbLoyaltyTrack) window.sbLoyaltyTrack("generate_lead", { form_name: "loyalty_signup", lead_source: new URLSearchParams(window.location.search).get("source") || "direct" });
    form.hidden = true;
    panel.querySelector(".signup-panel__head").hidden = true;
    panel.querySelector(".signup-progress").hidden = true;
    panel.querySelector("[data-signup-success]").hidden = false;
  });

  if (new URLSearchParams(window.location.search).get("submitted") === "1") {
    form.hidden = true;
    panel.querySelector(".signup-panel__head").hidden = true;
    panel.querySelector(".signup-progress").hidden = true;
    panel.querySelector("[data-signup-success]").hidden = false;
  }
}());
