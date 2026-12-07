// Blog newsletter: saves the e-mail in the "Newsletter sign-up" form (admin → Marketing → Subscribers).
(function () {
  "use strict";

  var FORM_ID = "639434ae-f5f1-498d-8caa-f2e5e10e0d03";
  var english = document.documentElement.lang.toLowerCase().indexOf("en") === 0;
  var text = english ? {
    sending: "Sending…", done: "Thank you, you are subscribed.", invalid: "Please check your email address.",
    failed: "Your email could not be saved. Please try again."
  } : {
    sending: "Envoi…", done: "Merci, votre inscription est enregistrée.", invalid: "Vérifiez votre adresse e-mail.",
    failed: "Votre e-mail n’a pas pu être enregistré. Réessayez."
  };

  document.querySelectorAll(".newsletter-form").forEach(function (form) {
    var button = form.querySelector("button");
    var label = button.textContent;
    var status = form.parentNode.querySelector("[data-newsletter-status]");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (form.elements.website.value) return; // filled by bots only
      var config = window.SB_SUPABASE;
      button.disabled = true;
      button.textContent = text.sending;
      status.textContent = "";
      fetch(config.url + "/rest/v1/rpc/em_subscribe", {
        method: "POST",
        headers: { apikey: config.key, Authorization: "Bearer " + config.key, "Content-Type": "application/json" },
        body: JSON.stringify({
          target_form: FORM_ID,
          target_email: form.elements.email.value.trim(),
          target_fields: { language: english ? "en" : "fr", page: window.location.pathname }
        })
      }).then(function (response) {
        if (response.ok) return;
        return response.json().then(function (error) { throw error; });
      }).then(function () {
        form.hidden = true;
        status.textContent = text.done;
      }).catch(function (error) {
        status.textContent = error && error.message === "invalid email" ? text.invalid : text.failed;
        button.disabled = false;
        button.textContent = label;
      });
    });
  });
})();
