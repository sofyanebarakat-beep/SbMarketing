(function () {
  "use strict";
  var form = document.querySelector("[data-loyalty-signup]");
  var panel = document.querySelector(".signup-panel");
  if (!form || !panel) return;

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
        var response = await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" + encodeURIComponent(latitude) + "&lon=" + encodeURIComponent(longitude), { headers: { "Accept-Language": document.documentElement.lang || "fr" } });
        var result = response.ok ? await response.json() : null;
        locationInput.value = result && result.display_name ? result.display_name : latitude.toFixed(5) + ", " + longitude.toFixed(5);
      } catch (error) {
        locationInput.value = latitude.toFixed(5) + ", " + longitude.toFixed(5);
      }
      status.textContent = "✓ " + form.dataset.detected;
      detect.disabled = false;
      updateProgress();
    }, function () {
      status.textContent = form.dataset.locationError;
      detect.disabled = false;
      locationInput.focus();
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });

  form.addEventListener("submit", function () {
    var button = form.querySelector(".signup-submit");
    button.disabled = true;
    button.querySelector("span").textContent = form.dataset.submitting;
  });

  if (new URLSearchParams(window.location.search).get("submitted") === "1") {
    form.hidden = true;
    panel.querySelector(".signup-panel__head").hidden = true;
    panel.querySelector(".signup-progress").hidden = true;
    panel.querySelector("[data-signup-success]").hidden = false;
  }
}());
