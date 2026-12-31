// Lists and articles, read from devlogs/ and projects/.
// Add new ones with tools/content.py; nothing in here needs to change.
(function () {
  "use strict";

  var KINDS = {
    devlog: { dir: "devlogs", page: "devlog.html", back: "devlogs.html", all: "All devlogs", go: "Read the devlog" },
    project: { dir: "projects", page: "project.html", back: "projects.html", all: "All projects", go: "See the project" }
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function safeUrl(u) {
    u = String(u || "").trim();
    return /^(https?:\/\/|[a-z0-9_./-]+(#[a-z0-9-]+)?$)/i.test(u) ? u : "";
  }
  function fmtDate(d) {
    var t = new Date(d);
    return isNaN(t) ? String(d || "") : new Intl.DateTimeFormat("en-SG", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(t);
  }
  function fmtMonth(d) {
    var t = new Date(d);
    return isNaN(t) ? String(d || "") : new Intl.DateTimeFormat("en-SG", { year: "numeric", month: "long", timeZone: "UTC" }).format(t);
  }
  function posts(kind) {
    return fetch(KINDS[kind].dir + "/manifest.json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("manifest " + r.status);
      return r.json();
    }).then(function (d) {
      return (d.posts || []).slice().sort(function (a, b) { return new Date(b.date || 0) - new Date(a.date || 0); });
    });
  }

  // Projects are grouped by year of study when the list asks for it.
  function years(items, k) {
    var seen = [];
    items.forEach(function (p) { if (seen.indexOf(p.year) < 0) seen.push(p.year); });
    return seen.sort(function (a, b) { return (b || 0) - (a || 0); }).map(function (y) {
      return '<section class="year">' + (y ? "<h2>Year " + esc(y) + "</h2>" : "") + '<div class="entries grid lead">' +
        items.filter(function (p) { return p.year === y; }).map(function (p) { return entry(p, k); }).join("") + "</div></section>";
    }).join("");
  }

  function entry(p, k) {
    var img = safeUrl(p.image), clip = safeUrl(p.video), work = k === KINDS.project;
    return '<a class="entry" href="' + k.page + "?slug=" + encodeURIComponent(p.slug) + '">' +
      (img ? '<div class="shot"><img src="' + esc(img) + '" alt="" loading="lazy" />' +
        (clip ? '<video src="' + esc(clip) + '" muted loop playsinline preload="none" tabindex="-1" aria-hidden="true"></video>' : "") + "</div>" : "") +
      '<div class="entry-text"><p class="entry-meta">' + (work ? esc(p.tools) + '<time datetime="' + esc(p.date) + '">' + esc(fmtMonth(p.date)) + "</time>"
        : '<time datetime="' + esc(p.date) + '">' + esc(fmtDate(p.date)) + "</time>") + "</p><h3>" + esc(p.title) + "</h3><p>" +
      esc(p.summary) + '</p><span class="go">' + k.go + "</span></div></a>";
  }

  // Gameplay clips play while a card is pointed at or focused. On touch screens they play while in view.
  function clips(el) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function run(card, on) {
      var v = card && card.querySelector("video");
      if (!v) return;
      if (on) v.play().then(function () { card.classList.add("is-playing"); }).catch(function () {});
      else { v.pause(); card.classList.remove("is-playing"); }
    }
    if (window.matchMedia("(hover: hover)").matches) {
      el.querySelectorAll(".entry").forEach(function (c) {
        c.addEventListener("pointerenter", function () { run(c, true); });
        c.addEventListener("pointerleave", function () { run(c, false); });
        c.addEventListener("focus", function () { run(c, true); });
        c.addEventListener("blur", function () { run(c, false); });
      });
    } else {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { run(e.target, e.isIntersecting); }); }, { threshold: .6 });
      el.querySelectorAll(".entry").forEach(function (c) { io.observe(c); });
    }
  }

  // Tag buttons appear once there are enough entries for them to help.
  function filters(box, items, draw) {
    var count = {};
    items.forEach(function (p) { (p.tags || []).forEach(function (t) { count[t] = (count[t] || 0) + 1; }); });
    var tags = Object.keys(count).filter(function (t) { return count[t] < items.length; })
      .sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b); });
    if (items.length < 4 || !tags.length) return;
    box.innerHTML = ["All"].concat(tags).map(function (t, i) {
      return '<button type="button" aria-pressed="' + (i === 0) + '">' + esc(t) + "</button>";
    }).join("");
    box.hidden = false;
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      box.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      var tag = b === box.firstElementChild ? null : b.textContent;
      draw(items.filter(function (p) { return !tag || (p.tags || []).indexOf(tag) > -1; }));
    });
  }

  document.querySelectorAll("[data-list]").forEach(function (el) {
    var kind = el.dataset.list, k = KINDS[kind], limit = Number(el.dataset.limit) || Infinity;
    function draw(items) {
      el.innerHTML = el.hasAttribute("data-years") ? years(items, k) : items.slice(0, limit).map(function (p) { return entry(p, k); }).join("");
      clips(el);
    }
    posts(kind).then(function (items) {
      var only = (el.dataset.only || "").split(" ").filter(Boolean);
      if (only.length) items = items.filter(function (p) { return only.indexOf(p.slug) > -1; }).sort(function (a, b) { return only.indexOf(a.slug) - only.indexOf(b.slug); });
      if (!items.length) {
        if (limit === Infinity) el.innerHTML = '<p class="lede">Nothing here yet.</p>';
        return;
      }
      draw(items);
      var bar = el.parentNode.querySelector("[data-filters]"), box = el.closest("[data-list-section]");
      if (bar) filters(bar, items, draw);
      if (box) box.hidden = false;
    }).catch(function () {
      el.innerHTML = '<p class="lede">This list didn’t load. Refresh the page to try again.</p>';
    });
  });

  var art = document.querySelector("[data-article]");
  if (!art) return;
  var k = KINDS[art.dataset.article];
  var slug = new URLSearchParams(location.search).get("slug") || "";
  var head = document.getElementById("articleHead"), prose = document.getElementById("prose");

  function missing() {
    document.title = "Page not found | Muhammad Zulhilmi";
    head.innerHTML = "<h1>This page isn’t here</h1><p class=\"lede\">The link may be old or mistyped.</p>" +
      '<div class="actions"><a class="btn btn-solid" href="' + k.back + '">' + k.all + "</a></div>";
    prose.hidden = true;
    document.querySelector(".next").hidden = true;
  }
  if (!/^[a-z0-9-]+$/i.test(slug)) { missing(); return; }

  Promise.all([
    posts(art.dataset.article),
    fetch(k.dir + "/" + slug + ".md", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("article " + r.status);
      return r.text();
    })
  ]).then(function (res) {
    var meta = res[0].filter(function (p) { return p.slug === slug; })[0] || { title: slug };
    var body = res[1].replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    var link = safeUrl(meta.link), source = safeUrl(meta.source);
    var play = /^[a-z]+$/.test(meta.play || "") ? meta.play : "";
    document.title = meta.title + " | Muhammad Zulhilmi";
    head.innerHTML = "<h1>" + esc(meta.title) + "</h1>" +
      '<p class="meta"><time datetime="' + esc(meta.date) + '">' + esc((k === KINDS.project ? fmtMonth : fmtDate)(meta.date)) + "</time></p>" +
      (meta.summary ? '<p class="lede">' + esc(meta.summary) + "</p>" : "") +
      (link || source || play ? '<div class="actions">' +
        (play ? '<a class="btn btn-solid" href="#play">Play it here</a>' : "") +
        (link ? '<a class="btn btn-solid" href="' + esc(link) + '">' + esc(meta.linkLabel || "Open project") + "</a>" : "") +
        (source ? '<a class="btn btn-line" href="' + esc(source) + '">' + esc(meta.sourceLabel || "Source code") + "</a>" : "") + "</div>" : "");
    var facts = [["role", "My role"], ["team", "Team"], ["time", "Time"], ["tools", "Made with"], ["madefor", "Made for"], ["result", "Jam result"]]
      .filter(function (f) { return meta[f[0]]; });
    prose.innerHTML = DOMPurify.sanitize(marked.parse(body));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      prose.querySelectorAll("video[autoplay]").forEach(function (v) { v.removeAttribute("autoplay"); v.pause(); });
    }
    if (facts.length) {
      var dl = document.createElement("dl");
      dl.className = "facts";
      dl.innerHTML = facts.map(function (f) { return "<div><dt>" + f[1] + "</dt><dd>" + esc(meta[f[0]]) + "</dd></div>"; }).join("");
      prose.prepend(dl);
    }
    if (play) {   // a game to play on the page, built by js/<play>.js
      var area = document.createElement("section"), code = document.createElement("script");
      area.id = "play"; area.className = "wrap play"; area.setAttribute("aria-label", "Play " + meta.title);
      prose.before(area);
      code.src = "js/" + play + ".js"; document.body.append(code);
    }
  }).catch(missing);
})();
