// One fight from Gladiator Arena: Chen Li and Hao Yu. The screen, bars and targeting follow
// playerActionUI, returnHpBar, returnStaBar and checkFunction in Player.cpp. The rules follow
// Player.cpp, Enemy.cpp and Entity.cpp. Chen Li has 30 health instead of 60 to keep it short.
(function () {
  "use strict";
  var root = document.getElementById("play");
  if (!root) return;
  root.innerHTML =
    '<div class="arena" data-mode="demo">' +
      '<div class="arena-field"><p class="arena-you" data-ui="you">You</p><div class="arena-foes" data-ui="foes"></div></div>' +
      '<div class="arena-stats"><p>HP <span data-ui="hp"></span><span class="bar" data-ui="hpBar" aria-hidden="true"></span></p><p>Stamina <span data-ui="sta"></span><span class="bar" data-ui="staBar" aria-hidden="true"></span></p></div>' +
      '<div class="arena-menu" data-ui="menu" role="group"></div>' +
      '<div class="arena-log" data-ui="log" role="log"></div>' +
      '<div class="cover" data-ui="cover"><p data-ui="text" hidden></p><button class="btn btn-solid" type="button" data-ui="play">Start the fight</button></div>' +
    "</div>";
  var box = root.firstChild, ui = {};
  root.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });

  var ATTACK = ["annihilate", "obliterate", "vanquish", "thrust", "strike", "decimate"];
  var DEFEND = ["deflect", "shielding", "guarding", "protect", "evasion", "counter", "defence", "circumvent"];
  var SKILLS = [
    { name: "Mending Wounds", what: "30% heal", sta: 20 },
    { name: "Heated Blade", what: "20 damage, burn", sta: 30, dmg: 20, fx: "burn" },
    { name: "Sharpened Blade", what: "10 damage, bleed", sta: 20, dmg: 10, fx: "bleed" }
  ];
  var FX = { burn: "burning", poison: "poisoned", bleed: "bleeding" };
  var you, foes, run = 0, shownHit = null;

  function fighter(name, hp, atk, def, fx) { return { name: name, hp: hp, max: hp, atk: atk, def: def, gives: fx, on: {}, latest: null }; }
  function alive() { return foes.filter(function (f) { return f.hp > 0; }); }
  function sleep(ms) { var id = run; return new Promise(function (ok, no) { setTimeout(function () { if (id === run) ok(); else no(STOP); }, ms); }); }
  var STOP = {};
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  /* the screen */
  function bar(now, max) { var n = Math.max(0, Math.floor(now / max * 12)); return "<" + "=".repeat(n) + "-".repeat(12 - n) + ">"; }
  function level(now, max) { return now / max < .3 ? "low" : now / max < .5 ? "mid" : "ok"; }
  function tone(f) { return f.latest && f.on[f.latest] ? f.latest : f === you ? level(f.hp, f.max) : "foe"; }
  function draw() {
    foes.forEach(function (f) {
      f.el.disabled = !f.pick; f.el.classList.toggle("is-out", f.hp <= 0); f.el.classList.toggle("is-hit", shownHit === f);
      f.el.querySelector(".bar").textContent = bar(f.hp, f.max); f.el.querySelector(".bar").dataset.tone = tone(f);
      f.el.querySelector(".fx").textContent = Object.keys(f.on).map(function (k) { return FX[k]; }).join(", ");
    });
    ui.you.classList.toggle("is-hit", shownHit === you);
    ui.hp.textContent = Math.max(0, you.hp) + "/" + you.max; ui.hpBar.textContent = bar(you.hp, you.max); ui.hpBar.dataset.tone = tone(you);
    ui.sta.textContent = you.sta + "/" + you.staMax; ui.staBar.textContent = bar(you.sta, you.staMax); ui.staBar.dataset.tone = level(you.sta, you.staMax);
  }
  function flash(f) { shownHit = f; draw(); setTimeout(function () { if (shownHit === f) { shownHit = null; draw(); } }, 400); }
  function say(text, kind) {
    var p = document.createElement("p"); p.textContent = text; if (kind) p.className = kind;
    ui.log.append(p); while (ui.log.children.length > 4) ui.log.firstChild.remove();
  }

  /* choosing: every option is a button, and A, D or the arrow keys move between them */
  function choose(items, label, back) {
    var id = run;
    ui.menu.textContent = ""; ui.menu.setAttribute("aria-label", label);
    return new Promise(function (ok, no) {
      function done(v) { ui.menu.textContent = ""; if (id === run) ok(v); else no(STOP); }
      items.forEach(function (it) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = it.text; b.disabled = !!it.off;
        if (it.note) { var n = document.createElement("small"); n.textContent = it.note; b.append(n); }
        b.addEventListener("click", function () { done(it.value); }); ui.menu.append(b);
      });
      if (back) { var b = document.createElement("button"); b.type = "button"; b.className = "back"; b.textContent = "Back"; b.addEventListener("click", function () { done(null); }); ui.menu.append(b); }
      var first = ui.menu.querySelector("button:not(:disabled)"); if (first) first.focus({ preventScroll: true });
    });
  }
  function target(label, withYou) {
    var id = run, list = alive();
    ui.menu.textContent = ""; ui.menu.setAttribute("aria-label", label);
    var p = document.createElement("p"); p.textContent = label; ui.menu.append(p);
    return new Promise(function (ok, no) {
      function done(v) { list.forEach(function (f) { f.pick = false; f.el.onclick = null; }); ui.menu.textContent = ""; draw(); if (id === run) ok(v); else no(STOP); }
      list.forEach(function (f) { f.pick = true; f.el.onclick = function () { done(f); }; });
      if (withYou) { var y = document.createElement("button"); y.type = "button"; y.textContent = "Yourself"; y.addEventListener("click", function () { done(you); }); ui.menu.append(y); }
      var b = document.createElement("button"); b.type = "button"; b.className = "back"; b.textContent = "Back"; b.addEventListener("click", function () { done(null); }); ui.menu.append(b);
      draw(); list[0].el.focus({ preventScroll: true });
    });
  }
  box.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toLowerCase(), step = k === "a" || k === "arrowleft" || k === "arrowup" ? -1 : k === "d" || k === "arrowright" || k === "arrowdown" ? 1 : 0;
    if (k === "x" || k === "escape") { var b = ui.menu.querySelector(".back"); if (b) { b.click(); e.preventDefault(); } return; }
    if (!step || box.dataset.mode !== "play") return;
    var all = [].slice.call(box.querySelectorAll(".arena-foes button:not(:disabled), .arena-menu button:not(:disabled)"));
    if (!all.length) return;
    var i = all.indexOf(document.activeElement);
    all[i < 0 ? 0 : (i + step + all.length) % all.length].focus({ preventScroll: true }); e.preventDefault();
  });

  // ten seconds to type the word; the share of letters you get right sets how well it goes
  function type(word) {
    var id = run, left = 10;
    ui.menu.innerHTML = '<label class="typing"><span>Type <b></b></span><input type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" /></label><p class="clock"></p>';
    var input = ui.menu.querySelector("input"), clock = ui.menu.querySelector(".clock"), b = ui.menu.querySelector("b");
    function paint() {
      b.textContent = "";
      word.split("").forEach(function (c, i) { var l = document.createElement("i"), t = input.value[i]; l.textContent = c; if (t) l.className = t.toLowerCase() === c ? "right" : "wrong"; b.append(l); });
    }
    b.setAttribute("aria-label", word); paint(); clock.textContent = left + " seconds left"; input.focus({ preventScroll: true });
    return new Promise(function (ok, no) {
      var tick = setInterval(function () { left--; clock.textContent = left + (left === 1 ? " second left" : " seconds left"); if (left <= 0 || id !== run) finish(); }, 1000), over = false;
      function finish() {
        if (over) return; over = true; clearInterval(tick);
        var typed = input.value.trim().toLowerCase(), good = 0;
        word.split("").forEach(function (c, i) { if (typed[i] === c) good++; });
        ui.menu.textContent = ""; if (id === run) ok(good / word.length); else no(STOP);
      }
      input.addEventListener("input", function () { paint(); if (input.value.trim().toLowerCase() === word) finish(); });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); finish(); } });
    });
  }

  /* the rules */
  function lose(f, dmg) { var n = Math.max(1, Math.floor(dmg) - f.def); f.hp = Math.max(0, f.hp - n); return n; }
  function tick(f, fx) {
    if (!f.on[fx]) return;
    if (f.on[fx] === 3) { if (fx === "burn") f.def -= 5; if (fx === "poison") f.atk -= 5; }
    f.latest = fx;
    var n = lose(f, fx === "bleed" ? f.hp * .1 + f.def : 5);
    say((f === you ? "You lose " : f.name + " loses ") + n + " HP from " + (fx === "bleed" ? "bleeding" : fx === "burn" ? "the burn" : "the poison") + ".", fx);
    if (--f.on[fx] <= 0) { delete f.on[fx]; if (fx === "burn") f.def += 5; if (fx === "poison") f.atk += 5; }
  }
  function apply(f, fx) { if (!f.on[fx]) f.on[fx] = 3; tick(f, fx); }

  async function yourTurn() {
    if (you.guard) { you.def -= Math.min(2, you.guard); you.guard = Math.max(0, you.guard - 2); }
    for (;;) {
      draw();
      var act = await choose([{ text: "Attack", value: "a" }, { text: "Defend", value: "d" }, { text: "Skills", value: "s" }, { text: "Check", value: "c" }], "What do you do?"), t, k;
      if (act === "a") {
        if (!(t = await target("Who do you want to attack?"))) continue;
        k = await type(pick(ATTACK));
        var n = lose(t, you.atk - 3 + Math.floor(6 * k));
        say((k === 1 ? "Perfect typing. " : Math.round(k * 100) + "% right. ") + "You hit " + t.name + " for " + n + ".", k === 1 ? "good" : ""); flash(t); break;
      }
      if (act === "d") {
        k = await type(pick(DEFEND));
        var up = 1 + Math.floor(4 * k); you.def += up - (you.guard || 0); you.guard = up;
        say((k === 1 ? "Perfect typing. " : Math.round(k * 100) + "% right. ") + "Hits on you do " + up + " less damage.", k === 1 ? "good" : ""); draw(); break;
      }
      if (act === "s") {
        var sk = await choose(SKILLS.map(function (x) { return { text: x.name, note: x.what + ", " + x.sta + " stamina", off: x.sta > you.sta, value: x }; }), "Choose a skill", true);
        if (!sk) continue;
        if (!sk.dmg) { you.sta -= sk.sta; var h = Math.min(Math.floor(you.max * .3), you.max - you.hp); you.hp += h; say("You recover " + h + " HP.", "good"); draw(); break; }
        if (!(t = await target("Who do you use " + sk.name + " on?"))) continue;
        you.sta -= sk.sta; say("You hit " + t.name + " with " + sk.name + " for " + lose(t, sk.dmg) + ".", "good"); apply(t, sk.fx); flash(t); break;
      }
      if (act === "c" && (t = await target("Who do you want to check?", true))) say((t === you ? "You have " : t.name + " has ") + t.hp + "/" + t.max + " HP, " + t.atk + " attack and " + t.def + " defence.");
    }
    Object.keys(you.on).forEach(function (fx) { tick(you, fx); }); draw();
  }
  async function theirTurn(f) {
    Object.keys(f.on).forEach(function (fx) { tick(f, fx); }); draw();
    if (f.hp <= 0) return;
    if (Math.random() < .5) {
      say(f.name + (f.gives === "burn" ? " sets you on fire." : " poisons you."), f.gives); lose(you, f.atk * .5); apply(you, f.gives);
    } else say(f.name + " hits you for " + lose(you, f.atk) + ".", "bad");
    flash(you);
  }
  function fallen(was) { was.forEach(function (f) { if (f.hp <= 0) { f.on = {}; say(f.name + " is out of the fight.", "good"); } }); draw(); }

  function setup() {
    you = fighter("You", 60, 20, 10); you.sta = you.staMax = 130; you.guard = 0;
    foes = [fighter("Hao Yu", 20, 16, 17, "poison"), fighter("Chen Li", 30, 13, 18, "burn")];
    ui.foes.textContent = "";
    foes.forEach(function (f) {
      f.el = document.createElement("button"); f.el.type = "button";
      f.el.innerHTML = '<span class="bar" aria-hidden="true"></span><span class="who"></span><span class="fx"></span>'; f.el.querySelector(".who").textContent = f.name; ui.foes.append(f.el);
    });
    ui.log.textContent = ""; ui.menu.textContent = ""; draw();
  }
  async function fight() {
    run++; setup(); box.dataset.mode = "play"; ui.cover.hidden = true; say("Chen Li and Hao Yu step into the arena.");
    try {
      for (;;) {
        var up = alive(); await yourTurn(); fallen(up);
        if (you.hp <= 0 || !alive().length) break;
        var list = alive();
        for (var i = 0; i < list.length && you.hp > 0; i++) { await sleep(900); up = alive(); await theirTurn(list[i]); fallen(up); }
        if (you.hp <= 0 || !alive().length) break;
        await sleep(500);
      }
      await sleep(900);
    } catch (e) { if (e === STOP) return; throw e; }
    box.dataset.mode = "over"; ui.text.hidden = false;
    ui.text.textContent = you.hp > 0 ? "You won the fight with " + you.hp + " HP left." : "You have been defeated. Heated Blade lowers their defence, so try it first.";
    ui.play.textContent = "Fight again"; ui.cover.hidden = false; ui.play.focus({ preventScroll: true });
  }
  ui.play.addEventListener("click", fight);
  setup();
  if (location.hash === "#play") root.scrollIntoView();
})();
