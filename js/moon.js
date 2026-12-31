// The moon in the corner. In The Last Mooncake it gets a little brighter each
// time you get a recipe right; here it does the same for each thing you play.
(function () {
  "use strict";

  var STEPS = [
    { id: "dialogue", text: "Finish Lina’s scene", href: "index.html#mooncake" },
    { id: "slingshot", text: "Clear a slingshot level", href: "index.html#slingshot" },
    { id: "water", text: "Change the sea", href: "index.html#sea" },
    { id: "race", text: "Finish the race", href: "index.html#race" },
    { id: "pinball", text: "Score 500 in RPG Pinball", href: "index.html#pinball" },
    { id: "torch", text: "Find the present in the dark", href: "index.html#horror" },
    { id: "duck", text: "Catch a duck", href: "index.html#fishing" }
  ];
  var KEY = "zulhilmi-moon", root = document.documentElement;
  var lit = [];
  try {
    lit = JSON.parse(localStorage.getItem(KEY) || "[]").filter(function (id) {
      return STEPS.some(function (s) { return s.id === id; });
    });
  } catch (e) { lit = []; }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(lit)); } catch (e) { /* private window */ } }

  var nav = document.querySelector(".nav"), btn, panel, toast, toastTimer;
  if (nav) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "moon-btn";
    btn.setAttribute("popovertarget", "moonPanel");
    btn.innerHTML = '<span class="moon-dot" aria-hidden="true"></span><span class="sr"></span>';
    nav.append(btn);

    panel = document.createElement("div");
    panel.id = "moonPanel";
    panel.className = "moon-panel";
    panel.setAttribute("popover", "");
    document.body.append(panel);
    panel.addEventListener("click", function (e) {
      if (e.target.closest("a")) panel.hidePopover();
      if (e.target.closest("button")) { lit = []; save(); draw(); }
    });
  }
  toast = document.createElement("p");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  document.body.append(toast);

  function draw() {
    var n = lit.length, full = n === STEPS.length;
    root.style.setProperty("--p", n / STEPS.length);
    root.classList.toggle("full-moon", full);
    document.querySelectorAll("[data-full-moon]").forEach(function (el) { el.hidden = !full; });
    if (!btn) return;
    btn.querySelector(".sr").textContent = "Moon, " + n + " of " + STEPS.length + " lit. Show what lights it";
    panel.innerHTML = "<h2>" + (full ? "You lit the whole moon" : "Light the moon") + "</h2>" +
      "<p>" + (full ? "Thanks for playing everything." : "Each thing you play here makes it a little brighter.") + "</p><ul>" +
      STEPS.map(function (s) {
        var done = lit.indexOf(s.id) > -1;
        return '<li><a href="' + s.href + '"' + (done ? ' class="done"' : "") + ">" + s.text +
          (done ? '<span class="sr"> (done)</span>' : "") + "</a></li>";
      }).join("") + "</ul>" + (n ? '<button type="button">Start again</button>' : "");
  }

  window.Moon = {
    light: function (id) {
      if (lit.indexOf(id) > -1) return;
      lit.push(id);
      save();
      draw();
      toast.textContent = lit.length === STEPS.length ? "The moon is full. Thanks for playing." : "The moon got a little brighter. " + lit.length + " of " + STEPS.length + ".";
      toast.classList.add("is-on");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toast.classList.remove("is-on"); }, 4200);
      window.dispatchEvent(new CustomEvent("moon", { detail: lit.length }));
    }
  };
  draw();

  // the header gets a solid ground once the page moves under it
  var header = document.querySelector(".top");
  function stick() { header.classList.toggle("is-stuck", window.scrollY > 24); }
  if (header) { stick(); window.addEventListener("scroll", stick, { passive: true }); }
})();
