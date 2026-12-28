(function () {
  "use strict";
  var form = document.getElementById("contactForm");
  if (!form) return;
  var status = document.getElementById("formStatus"), btn = form.querySelector("button");
  var ids = ["name", "email", "message"];

  function check(id) {
    var el = form.elements[id], v = el.value.trim();
    var ok = id === "email" ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) : v.length > 0;
    el.closest(".field").classList.toggle("invalid", !ok);
    el.setAttribute("aria-invalid", String(!ok));
    return ok;
  }
  ids.forEach(function (id) {
    form.elements[id].addEventListener("input", function () {
      if (this.closest(".field").classList.contains("invalid")) check(id);
    });
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    status.textContent = "";
    var bad = ids.filter(function (id) { return !check(id); });
    if (bad.length) { form.elements[bad[0]].focus(); return; }
    btn.disabled = true;
    btn.textContent = "Sending…";
    fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } })
      .then(function (r) {
        if (!r.ok) throw new Error();
        form.reset();
        status.textContent = "Message sent. Thanks for getting in touch.";
      })
      .catch(function () {
        status.textContent = "The message didn’t send. Try again, or email md.zulhilmi.2008@gmail.com.";
      })
      .finally(function () { btn.disabled = false; btn.textContent = "Send message"; });
  });
})();
