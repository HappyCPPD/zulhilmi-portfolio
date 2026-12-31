// Slingshot in the browser. The twelve levels, birds, masses, health and forces are read from
// the Unity project; planck.js is a port of Box2D, the engine under Unity's 2D physics.
// Changed for the browser: aiming works from anywhere on the screen, a bird that has stopped
// ends its own turn, and soft bumps no longer give blocks health back.
(function () {
  "use strict";
  var root = document.getElementById("slingshotGame") || document.getElementById("play");
  if (!root) return;
  root.innerHTML =
    '<div class="sling" data-mode="demo">' +
      '<dl class="hud"><div><dt>Level</dt><dd data-ui="level">1</dd></div><div><dt>Birds</dt><dd data-ui="birds">3</dd></div><div><dt>Pigs</dt><dd data-ui="pigs">2</dd></div></dl>' +
      '<div class="table-view sling-view"><canvas tabindex="0" role="img" aria-label="A slingshot on the left and pigs hidden behind wood and stone blocks on the right"></canvas>' +
        '<button class="sling-next" type="button" data-ui="skip" hidden>Next bird</button>' +
        '<div class="cover" data-ui="cover"><p data-ui="text" hidden></p><button class="btn btn-solid" type="button" data-ui="play">Play slingshot</button></div></div>' +
      '<div class="pads" data-ui="pads" hidden><button type="button" data-key="KeyA">Left</button><button type="button" data-key="KeyW">Jump</button><button type="button" data-key="KeyD">Right</button><button type="button" data-key="Space" data-ui="grab">Grab</button></div>' +
      '<p class="sling-tip" data-ui="tip"></p>' +
      '<div class="levels" role="group" aria-label="Pick a level" data-ui="levels"></div>' +
      '<p class="sr" role="status" data-ui="say"></p>' +
    "</div>";

  var box = root.querySelector(".sling"), cv = root.querySelector("canvas"), g = cv.getContext("2d"), ui = {};
  root.querySelectorAll("[data-ui]").forEach(function (e) { ui[e.dataset.ui] = e; });
  var debug = document.querySelector("[data-sling-debug]");
  var DT = .02, PULL = 4, POWER = 500, pl, LEVELS, still = window.matchMedia("(prefers-reduced-motion: reduce)");

  // radius, mass, gravity scale, colour
  var BIRDS = {
    B: { r: .5, m: 120, g: .95, c: "#ff3b30" },
    S: { r: .375, m: 90, g: 1, c: "#5bd8ff" },
    P: { r: .5, m: 80, g: 2, c: "#d3ff00" },
    H: { r: .375, m: 60, g: 2, c: "#8d3a88" }
  };
  var TIPS = window.matchMedia("(hover: none)").matches ? {
    sling: "Drag back anywhere on the picture and let go.",
    P: "This bird walks and jumps. Use the buttons.",
    rope: "This bird walks. Press Grab near the hook to swing, then again to let go.",
    H: "Fire this one, then tap the picture to open a black hole."
  } : {
    sling: "Pull back anywhere and let go. On a keyboard, aim with the arrow keys and press Enter.",
    P: "This bird walks. Move with A and D, and jump with W.",
    rope: "This bird walks. Move with A and D, jump with W, and press Space near the hook to swing.",
    H: "Fire this one, then click or press Space to open a black hole."
  };
  var LOOK = { wood: "#c4913f", stone: "#8e96a8", pig: "#65df4a" };

  var s, n = 0, mode = "demo", world, keys = {}, aim = null, zoom = {}, dpr = 1, W = 0, H = 0;

  /* build a level */
  function V(x, y) { return pl.Vec2(x, y); }
  function solid(o, shape, area, extra) {
    var b = world.createBody({ type: o.fixed ? "static" : "dynamic", position: V(o.x, o.y), angle: o.a || 0, gravityScale: extra.g || 1, linearDamping: 0, angularDamping: extra.ad == null ? 5 : extra.ad, bullet: !!extra.bullet });
    [].concat(shape).forEach(function (sh) {
      b.createFixture(sh, { density: (o.m || 1) / area, friction: extra.f == null ? .4 : extra.f, restitution: 0 });
    });
    var t = { o: o, b: b, hp: o.hp || 0, max: o.hp || 0, hurt: 0 };
    b.setUserData(t);
    s.all.push(t);
    return t;
  }
  function load(i) {
    n = i; var L = LEVELS[i];
    s = { L: L, all: [], bits: [], zones: [], birds: L.birds.split(""), bird: null, kind: "", flying: false, t: 0, idle: 0, trail: [], rope: null, hole: null, done: 0, left: 0, shake: 0 };
    world = pl.World({ gravity: V(0, -9.81), allowSleep: true });
    s.ground = L.ground.map(function (f) {
      var pts = [], b = world.createBody();
      for (var k = 0; k < f.length; k += 2) pts.push(V(f[k], f[k + 1]));
      b.createFixture(pl.Chain(pts.slice(0, -1), true), { friction: .4 });
      b.setUserData({ o: { k: "ground" }, b: b });
      return pts;
    });
    L.things.forEach(function (o) {
      if (o.k === "wood" || o.k === "stone") solid(o, pl.Box(o.w / 2, o.h / 2), o.w * o.h, { f: o.k === "wood" ? .6 : .7 });
      else if (o.k === "pig") { solid(o, pl.Circle(o.w / 2), Math.PI * o.w * o.w / 4, {}); s.left++; }
      else if (o.k === "tnt") { o.m = 1; o.hp = 50; solid(o, pl.Box(o.w / 2, o.h / 2), o.w * o.h, { ad: .05 }); }
      else if (o.k === "conveyor") { var c = solid({ k: "conveyor", x: o.x, y: o.y, w: o.w, h: o.h, a: o.a, fixed: true }, pl.Box(o.w / 2, o.h / 2), 1, {}); c.belt = 13.5; }
      else if (o.k === "seesaw") {
        var base = solid({ k: "wedge", x: o.x + 4.4193, y: o.y - 4.2859, fixed: true }, pl.Polygon([V(0, .5774), V(-1.425, -.2887), V(1.425, -.2887)]), 1, {});
        var plank = solid({ k: "plank", x: o.x + 4.4193, y: o.y - 3.1959, w: 7.7187, h: .7083, m: 1 }, pl.Box(3.8593, .3542), 7.7187 * .7083, { ad: .05 });
        world.createJoint(pl.WeldJoint({ frequencyHz: 1, dampingRatio: 0 }, base.b, plank.b, plank.b.getWorldPoint(V(0, -.3542))));
      }
      else s.zones.push(o);   // wind, water, gravity wells and the hook push on things but are not solid
    });
    var links = (L.chain || []).map(function (o) {
      var r = o.w / 2, mid = (o.h - o.w) / 2;
      if (o.k === "post" && !o.w) return solid(o, [], 1, {});
      if (o.k === "ball") return solid(o, pl.Circle(r), Math.PI * r * r, { ad: .05 });
      if (o.k === "post") return solid(o, pl.Box(o.w / 2, o.h / 2), 1, {});
      return solid(o, [pl.Box(r, mid), pl.Circle(V(0, mid), r), pl.Circle(V(0, -mid), r)], 4 * r * mid + 2 * Math.PI * r * r, { ad: .05 });
    });
    links.forEach(function (t) {
      var o = t.o; if (o.to == null) return;
      var at = t.b.getWorldPoint(V(o.ax * o.w, o.ay * (o.k === "link" ? o.h / 2 : o.h)));
      world.createJoint(o.weld ? pl.WeldJoint({ frequencyHz: 1, dampingRatio: 0 }, links[o.to].b, t.b, at)
        : pl.RevoluteJoint({ collideConnected: true }, links[o.to].b, t.b, at));
    });
    world.on("begin-contact", hit);
    world.on("pre-solve", function (c) {   // the conveyor drags whatever sits on it
      var a = c.getFixtureA().getBody().getUserData(), b = c.getFixtureB().getBody().getUserData();
      c.setTangentSpeed(a.belt ? a.belt : b.belt ? -b.belt : 0);
    });
    nextBird(); fit();
  }

  // Speed decides the damage. Anything slower than 2.8 does nothing.
  function hit(c) {
    var A = c.getFixtureA().getBody(), B = c.getFixtureB().getBody(), a = A.getUserData(), b = B.getUserData();
    var v = pl.Vec2.sub(A.getLinearVelocity(), B.getLinearVelocity()).length() - 2.8;
    if (v <= 0) return;
    [[a, b], [b, a]].forEach(function (p) {
      var me = p[0], other = p[1];
      if (!me.max) return;
      me.hp -= me.o.k === "pig" || me.o.k === "tnt" || other.o.k === "ground" || other.o.fixed ? v * 20.5 : v * 16 * ((other.o.m || 1) / 60);
      me.hurt = .12;
    });
  }

  function nextBird() {
    if (s.bird && s.bird.b) world.destroyBody(s.bird.b);
    s.all = s.all.filter(function (t) { return t !== s.bird; });
    s.bird = null; s.flying = false; s.t = 0; s.idle = 0; s.trail = []; s.hole = null; s.rope = null; aim = null;
    s.kind = s.birds.shift() || "";
    var k = BIRDS[s.kind], p = s.L.sling;
    if (k) {
      s.bird = { k: k, x: p[0], y: p[1], b: null };
      if (s.kind === "P") { put(0, 0); s.flying = true; }
    }
    ui.tip.textContent = TIPS[s.kind === "P" ? (s.zones.some(function (z) { return z.k === "grappler"; }) ? "rope" : "P") : s.kind === "H" ? "H" : "sling"];
    ui.pads.hidden = s.kind !== "P" || mode !== "play"; ui.grab.hidden = ui.tip.textContent !== TIPS.rope;
    ui.skip.hidden = true;
  }
  function put(px, py) {
    var k = s.bird.k, t = solid({ k: "bird", x: s.L.sling[0] + px, y: s.L.sling[1] + py, m: k.m }, pl.Circle(k.r), Math.PI * k.r * k.r, { g: k.g, bullet: true });
    t.k = k; s.bird = t; return t;
  }
  function fire() {
    if (!aim || s.flying || !s.bird) return;
    var d = Math.hypot(aim.x, aim.y);
    if (d < .35) { aim = null; return; }
    var t = put(aim.x, aim.y);
    t.b.applyLinearImpulse(V(-aim.x * POWER, -aim.y * POWER), t.b.getPosition(), true);
    aim = null; s.flying = true; s.t = 0;
  }

  /* one step of 0.02 seconds */
  function push(b, fx, fy) { b.applyForceToCenter(V(fx, fy), true); }
  function slow(b, d) { b.setLinearVelocity(pl.Vec2.mul(b.getLinearVelocity(), 1 / (1 + DT * d))); }
  function pull(x, y, r, f) {
    s.all.forEach(function (t) {
      if (t.o.fixed) return;
      var p = t.b.getPosition(), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1e-3;
      if (d > r + .4 || (s.hole && t === s.bird)) return;
      push(t.b, dx / d * f, dy / d * f); slow(t.b, 1);
    });
  }
  function step() {
    s.zones.forEach(function (z) {
      if (z.k === "circle") return pull(z.x, z.y, z.w / 2, 2500);
      s.all.forEach(function (t) {
        if (t.o.fixed || z.k === "grappler") return;
        var p = t.b.getPosition(), r = (t.o.h || (t.k ? t.k.r * 2 : 1)) / 2;
        if (Math.abs(p.x - z.x) > z.w / 2 + r) return;
        if (z.k === "wind") { if (t.k && Math.abs(p.y - z.y) < z.h / 2 + r) push(t.b, -1000, 0); return; }
        var top = z.y + z.h / 2, under = Math.max(0, Math.min(1, (top - p.y + r) / (2 * r)));   // water
        if (!under || p.y < z.y - z.h / 2 - r) return;
        var area = t.k || t.o.k === "pig" || t.o.k === "ball" ? Math.PI * r * r : (t.o.w || 1) * (t.o.h || 1);
        push(t.b, 0, 275 * area * under * 9.81); slow(t.b, 100 * under); t.b.setAngularVelocity(t.b.getAngularVelocity() / (1 + DT * 5));
      });
    });
    if (s.kind === "P" && s.bird.b) walk();
    if (s.hole) {
      var h = s.hole; h.t += DT;
      h.r = h.t < .75 ? .5 + 4 * h.t / .75 : h.t < 3 ? 4.5 : Math.max(0, 4.5 * (1 - (h.t - 3) / .75));
      if (h.r > 0) pull(h.x, h.y, h.r, 20000);
      if (h.t > 3.75) { s.hole = null; s.idle = 9; }
    }
    world.step(DT, 8, 3);
    s.t += DT;
    s.all.slice().forEach(function (t) {
      if (t.hurt > 0) t.hurt -= DT;
      var p = t.b.getPosition();
      if (t.max && (t.hp <= 0 || p.y < -30 || Math.abs(p.x) > 70)) kill(t, p);
    });
    if (s.bird && s.bird.b && s.flying) {
      var p = s.bird.b.getPosition(), v = s.bird.b.getLinearVelocity().length();
      if (s.kind !== "P" && !s.hole && s.trail.length < 260) s.trail.push(p.x, p.y);
      s.idle = !s.hole && (v < .35 || s.idle > 5) ? s.idle + DT : 0;
      if (p.y < -30 || Math.abs(p.x) > 60) s.idle = 9;
      if (s.t > 2.5 && ui.skip.hidden && mode === "play" && s.kind !== "P") ui.skip.hidden = false;
      if (s.kind === "P" ? p.y < -30 : s.idle > 1.1 && s.t > 1.5) turnOver();
    }
    if (s.left <= 0 && mode === "play") { s.done += DT; if (s.done > .9) end(true); }
    s.bits = s.bits.filter(function (b) { b.t -= DT; b.vy -= 14 * DT; b.x += b.vx * DT; b.y += b.vy * DT; return b.t > 0; });
  }
  function turnOver() {
    if (s.birds.length) nextBird();
    else if (s.left > 0 && mode === "play") end(false);
  }
  function kill(t, p) {
    if (s.all.indexOf(t) < 0) return;
    s.all.splice(s.all.indexOf(t), 1);
    var x = p.x, y = p.y, c = t.o.k === "tnt" ? "#ff8a3c" : LOOK[t.o.k];
    world.destroyBody(t.b);
    for (var i = 0; i < (t.o.k === "tnt" ? 26 : 12); i++) s.bits.push({ x: x, y: y, vx: (Math.random() - .5) * 12, vy: Math.random() * 9, t: .35 + Math.random() * .5, r: .08 + Math.random() * .14, c: c });
    if (t.o.k === "pig") s.left--;
    if (t.o.k === "tnt") s.all.forEach(function (o) {
      if (o.o.fixed) return;
      var q = o.b.getPosition(), dx = q.x - x, dy = q.y - y, d = Math.hypot(dx, dy) || .1;
      if (d < t.o.r + .5) o.b.applyLinearImpulse(V(dx / d * t.o.f / (d * .5), dy / d * t.o.f / (d * .5)), q, true);
    });
  }

  function walk() {
    var b = s.bird.b, p = b.getPosition(), v = b.getLinearVelocity(), floor = false;
    world.rayCast(p, V(p.x, p.y - .85), function (f) { if (f.getBody() === b) return -1; floor = true; return 0; });
    if (floor) push(b, ((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) * 1500, 0);
    if (floor && s.jump) b.applyLinearImpulse(V(0, 825), p, true);
    s.jump = false;
    b.setLinearVelocity(V(Math.max(-9, Math.min(9, v.x)), Math.max(-20, Math.min(20, v.y))));
    if (s.swung && !s.rope) slow(b, 1);
  }
  function special() {   // Space: swing on the hook, or open the black hole
    if (s.kind === "H" && s.flying && !s.hole && s.bird.b) {
      var p = s.bird.b.getPosition(); s.hole = { x: p.x, y: p.y, t: 0, r: .5 };
      s.bird.b.setType("static"); s.bird.b.getFixtureList().setSensor(true); s.t = 0; return;
    }
    if (s.kind !== "P" || !s.bird.b) return;
    var b = s.bird.b, at = b.getPosition(), z = s.zones.filter(function (o) { return o.k === "grappler"; })[0];
    if (!z) return;
    if (s.rope) {
      world.destroyJoint(s.rope.j); s.rope = null; s.swung = true;
      var v = b.getLinearVelocity(), d = v.length() || 1;
      b.applyLinearImpulse(V(v.x / d * z.exit, v.y / d * z.exit), at, true);
    } else if (Math.hypot(at.x - z.x, at.y - z.y) < z.r + .5) {
      var pin = world.createBody({ position: V(z.x, z.y) });
      s.rope = { z: z, j: world.createJoint(pl.DistanceJoint({ frequencyHz: 0, collideConnected: true }, pin, b, V(z.x, z.y), at)) };
      b.applyLinearImpulse(V(0, -150), at, true);
    }
  }

  /* drawing */
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.width = Math.max(2, Math.round(cv.clientWidth * dpr)); H = cv.height = Math.max(2, Math.round(cv.clientHeight * dpr));
    fit(); draw();
  }
  function fit() {
    if (!s) return;
    var L = s.L, all = L.things.concat(L.chain || []), xs = all.map(function (o) { return o.x; }), ys = all.concat({ y: L.sling[1] }).map(function (o) { return o.y; });
    var small = W / dpr < 600, x0 = L.sling[0] - (small ? 4.2 : 5.4), x1 = Math.max.apply(null, xs) + (small ? 2.6 : 4), y0 = Math.max(Math.min.apply(null, ys) - 4, L.cam[1] - L.cam[2]), y1 = Math.max.apply(null, ys) + 4.5;
    zoom.k = Math.min(H / (y1 - y0), W / (x1 - x0));
    zoom.x = (x0 + x1) / 2; zoom.y = y0 + H / zoom.k / 2;
  }
  function X(x) { return (x - zoom.x) * zoom.k + W / 2; }
  function Y(y) { return H / 2 - (y - zoom.y) * zoom.k; }
  function disc(x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), Math.max(0, r * zoom.k), 0, 6.2832); g.fill(); }
  function at(t, fn) {
    var p = t.b.getPosition(); g.save(); g.translate(X(p.x), Y(p.y)); g.rotate(-t.b.getAngle()); g.scale(zoom.k, zoom.k); fn(); g.restore();
  }
  function face(r) {
    g.fillStyle = "#fff"; g.beginPath(); g.arc(r * .1, -r * .22, r * .3, 0, 6.3); g.arc(r * .58, -r * .22, r * .26, 0, 6.3); g.fill();
    g.fillStyle = "#0a1130"; g.beginPath(); g.arc(r * .2, -r * .2, r * .13, 0, 6.3); g.arc(r * .64, -r * .2, r * .12, 0, 6.3); g.fill();
  }
  function bird(x, y, k, a) {
    g.save(); g.translate(X(x), Y(y)); g.scale(zoom.k, zoom.k); g.rotate(-(a || 0));
    g.fillStyle = k.c; g.beginPath(); g.arc(0, 0, k.r, 0, 6.3); g.fill(); face(k.r);
    g.fillStyle = "#f7c156"; g.beginPath(); g.moveTo(k.r * .72, -k.r * .05); g.lineTo(k.r * 1.35, k.r * .14); g.lineTo(k.r * .66, k.r * .36); g.fill(); g.restore();
  }
  function draw() {
    if (!s || !W) return;
    var sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#0e2670"); sky.addColorStop(1, "#2a4396");
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    var on = debug && debug.getAttribute("aria-pressed") === "true";
    s.zones.forEach(function (z) {
      if (z.k === "wind") {
        g.fillStyle = "rgb(255 243 217 / .1)"; g.fillRect(X(z.x - z.w / 2), Y(z.y + z.h / 2), z.w * zoom.k, z.h * zoom.k);
        g.strokeStyle = "rgb(255 243 217 / .5)"; g.lineWidth = .09 * zoom.k; g.lineCap = "round"; g.beginPath();
        for (var i = 0; i < 16; i++) { var w = ((i * 2.63 - s.clock * 5) % z.w + z.w) % z.w, yy = z.y - z.h / 2 + (i + .5) * z.h / 16; g.moveTo(X(z.x - z.w / 2 + w), Y(yy)); g.lineTo(X(z.x - z.w / 2 + Math.min(z.w, w + 1.1)), Y(yy)); }
        g.stroke();
      }
      if (z.k === "circle") {
        disc(z.x, z.y, z.w / 2, "rgb(255 243 217 / .13)");
        g.strokeStyle = "rgb(255 243 217 / .45)"; g.lineWidth = .07 * zoom.k;
        for (var j = 0; j < 3; j++) { var r = z.w / 2 * (1 - ((s.clock * .35 + j / 3) % 1)); g.beginPath(); g.arc(X(z.x), Y(z.y), r * zoom.k, 0, 6.3); g.stroke(); }
      }
      if (z.k === "grappler") {
        disc(z.x, z.y, z.r, "rgb(95 240 208 / .14)");
        g.save(); g.translate(X(z.x), Y(z.y)); g.scale(zoom.k, zoom.k); g.rotate(s.clock * 1.2); g.fillStyle = "#8d3b3b"; g.fillRect(-.35, -.35, .7, .7); g.rotate(-s.clock * 2); g.fillStyle = "#fff3d9"; g.fillRect(-.2, -.2, .4, .4); g.restore();
      }
    });
    s.zones.forEach(function (z) { if (z.k === "water") { g.fillStyle = "#3f8fc4"; g.fillRect(X(z.x - z.w / 2), Y(z.y + z.h / 2), z.w * zoom.k, z.h * zoom.k); } });
    // the slingshot
    var q = s.L.sling, held = aim || { x: 0, y: 0 }, bx = q[0] + held.x, by = q[1] + held.y, ready = s.bird && !s.flying && s.kind !== "P";
    if (s.L.birds !== "P") {
      g.lineCap = "round"; g.strokeStyle = "#76371a"; g.lineWidth = .34 * zoom.k; g.beginPath(); g.moveTo(X(q[0]), Y(q[1] - 1)); g.lineTo(X(q[0]), Y(q[1] - post())); g.moveTo(X(q[0] - .62), Y(q[1] + .1)); g.quadraticCurveTo(X(q[0] - .5), Y(q[1] - 1), X(q[0]), Y(q[1] - 1)); g.quadraticCurveTo(X(q[0] + .5), Y(q[1] - 1), X(q[0] + .62), Y(q[1] + .1)); g.stroke();
      g.strokeStyle = "#f7c156"; g.lineWidth = .13 * zoom.k; g.beginPath(); g.moveTo(X(q[0] - .62), Y(q[1] + .1)); if (ready) g.lineTo(X(bx), Y(by)); g.lineTo(X(q[0] + .62), Y(q[1] + .1)); g.stroke();
    }
    s.ground.forEach(function (pts) {
      g.beginPath(); pts.forEach(function (p, i) { g[i ? "lineTo" : "moveTo"](X(p.x), Y(p.y)); }); g.closePath();
      g.fillStyle = "#0a1130"; g.fill(); g.strokeStyle = "#5a69ad"; g.lineWidth = .14 * zoom.k; g.stroke();
    });
    if (s.hole) { disc(s.hole.x, s.hole.y, s.hole.r, "rgb(10 4 16 / .8)"); g.strokeStyle = "#c05cb8"; g.lineWidth = .12 * zoom.k; for (var h = 0; h < 4; h++) { g.beginPath(); g.arc(X(s.hole.x), Y(s.hole.y), s.hole.r * (.35 + h * .2) * zoom.k, s.clock * (5 - h) + h, s.clock * (5 - h) + h + 3.6); g.stroke(); } }
    for (var k = 0; k < s.trail.length; k += 8) disc(s.trail[k], s.trail[k + 1], .08, "rgb(255 243 217 / .6)");
    s.all.forEach(function (t) {
      var o = t.o;
      if (t === s.bird) { if (!s.hole) { var p = t.b.getPosition(); if (s.rope) { g.strokeStyle = "#fff3d9"; g.lineWidth = .1 * zoom.k; g.beginPath(); g.moveTo(X(s.rope.z.x), Y(s.rope.z.y)); g.lineTo(X(p.x), Y(p.y)); g.stroke(); } bird(p.x, p.y, t.k, t.b.getAngle()); } return; }
      at(t, function () {
        if (o.k === "pig") {
          var r = o.w / 2; g.fillStyle = t.hurt > 0 ? "#fff" : LOOK.pig; g.beginPath(); g.arc(0, 0, r, 0, 6.3); g.arc(-r * .55, -r * .82, r * .24, 0, 6.3); g.arc(r * .55, -r * .82, r * .24, 0, 6.3); g.fill();
          g.fillStyle = "#0a1130"; g.beginPath(); g.arc(-r * .42, -r * .18, r * .13, 0, 6.3); g.arc(r * .42, -r * .18, r * .13, 0, 6.3); g.fill();
          g.fillStyle = "#3da52a"; g.beginPath(); g.ellipse(0, r * .2, r * .34, r * .24, 0, 0, 6.3); g.fill();
        } else if (o.k === "wood" || o.k === "stone") {
          var hurt = 1 - t.hp / t.max; g.fillStyle = t.hurt > 0 ? "#fff3d9" : LOOK[o.k]; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
          g.strokeStyle = o.k === "wood" ? "#8a5c1c" : "#5f677c"; g.lineWidth = .07; g.strokeRect(-o.w / 2 + .035, -o.h / 2 + .035, o.w - .07, o.h - .07);
          g.beginPath(); for (var c = 1; c <= Math.floor(hurt * 6); c++) { var y = (c / 7 - .5) * o.h; g.moveTo(-o.w / 2, y); g.lineTo(-o.w * .1, y + .2); g.lineTo(o.w * .12, y - .12); g.lineTo(o.w / 2, y + .14); } g.stroke();
        } else if (o.k === "tnt") { g.fillStyle = "#d63a2c"; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); g.fillStyle = "#fff3d9"; g.fillRect(-o.w / 2, -o.h * .16, o.w, o.h * .32); g.fillStyle = "#0a1130"; g.textAlign = "center"; g.textBaseline = "middle"; g.scale(.01, .01); g.font = "800 " + o.h * 30 + "px Gabarito, sans-serif"; g.fillText("TNT", 0, o.h * 2); }
        else if (o.k === "conveyor") { g.fillStyle = "#ae5bec"; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); g.strokeStyle = "#f0dcff"; g.lineWidth = .12; g.beginPath(); for (var e = 0; e < 8; e++) { var xx = ((e * o.w / 8 + s.clock * 1.35) % o.w) - o.w / 2; g.moveTo(xx - .15, -.25); g.lineTo(xx + .1, 0); g.lineTo(xx - .15, .25); } g.stroke(); }
        else if (o.k === "wedge") { g.fillStyle = "#c3c5d8"; g.beginPath(); g.moveTo(0, -.5774); g.lineTo(-1.425, .2887); g.lineTo(1.425, .2887); g.fill(); }
        else if (o.k === "ball") { g.fillStyle = "#c3c5d8"; g.beginPath(); g.arc(0, 0, o.w / 2, 0, 6.3); g.fill(); }
        else if (o.k === "link") { g.strokeStyle = "#c3c5d8"; g.lineCap = "round"; g.lineWidth = o.w; g.beginPath(); g.moveTo(0, -(o.h - o.w) / 2); g.lineTo(0, (o.h - o.w) / 2); g.stroke(); }
        else if (o.w) { g.fillStyle = "#c3c5d8"; g.fillRect(-o.w / 2, -o.h / 2, o.w, o.h); }
      });
      if (o.k === "pig" && t.hp < t.max) { var p2 = t.b.getPosition(), bw = 1.1 * o.w; g.fillStyle = "#0a1130"; g.fillRect(X(p2.x - bw / 2), Y(p2.y + o.w * .95), bw * zoom.k, .17 * zoom.k); g.fillStyle = "#ff5b4a"; g.fillRect(X(p2.x - bw / 2), Y(p2.y + o.w * .95), bw * zoom.k * Math.max(0, t.hp / t.max), .17 * zoom.k); }
    });
    if (ready) {
      if (aim) {
        var gy = -9.81 * s.bird.k.g, vx = -held.x * POWER / s.bird.k.m, vy = -held.y * POWER / s.bird.k.m;
        for (var d = 1; d < (on ? 40 : 15); d++) { var tt = d * .07; disc(bx + vx * tt, by + vy * tt + gy * tt * tt / 2, .1, "rgb(255 243 217 / " + (on ? .8 : 1 - d / 16) + ")"); }
      }
      bird(bx, by, s.bird.k);
    }
    s.bits.forEach(function (b) { disc(b.x, b.y, b.r, b.c); });
    if (on) physics();
  }
  function post() {   // reach down to the ground, or hang short if there is none below
    if (s.post) return s.post;
    var q = s.L.sling, d = 2.4;
    world.rayCast(V(q[0], q[1] - 1), V(q[0], q[1] - 14), function (f, pt, nn, fr) { if (f.getBody().getUserData().o.k !== "ground") return -1; d = 1.1 + fr * 13; return fr; });
    return (s.post = d);
  }
  function physics() {
    g.lineWidth = 2 * dpr; g.font = "700 " + 13 * dpr + "px Gabarito, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    s.all.forEach(function (t) {
      var o = t.o, p = t.b.getPosition(), v = t.b.getLinearVelocity();
      g.strokeStyle = "#5ff0d0";
      at(t, function () { g.lineWidth = 2 * dpr / zoom.k; if (o.w && o.k !== "pig" && o.k !== "ball") g.strokeRect(-o.w / 2, -o.h / 2, o.w, o.h); else { g.beginPath(); g.arc(0, 0, t.k ? t.k.r : (o.w || 1) / 2, 0, 6.3); g.stroke(); } });
      if (v.length() > .3) { g.strokeStyle = "#7be08a"; g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.lineTo(X(p.x + v.x * .2), Y(p.y + v.y * .2)); g.stroke(); }
      if (t.max) { var label = String(Math.max(0, Math.round(t.hp))), lw = g.measureText(label).width + 8 * dpr; g.fillStyle = "#0a1130"; g.fillRect(X(p.x) - lw / 2, Y(p.y) - 9 * dpr, lw, 18 * dpr); g.fillStyle = "#5ff0d0"; g.fillText(label, X(p.x), Y(p.y) + dpr); }
    });
  }

  var shown = "";
  function hud() {
    var now = [n + 1, s.birds.length + (s.bird && !s.flying ? 1 : 0), s.left].join();
    if (now === shown) return;
    shown = now; ui.level.textContent = n + 1; ui.birds.textContent = now.split(",")[1]; ui.pigs.textContent = Math.max(0, s.left);
    ui.levels.querySelectorAll("button").forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === n && mode !== "demo")); });
  }

  /* loop: runs only while the game is on screen */
  var raf = 0, seen = false, last = 0, left = 0;
  function frame(t) {
    raf = 0;
    if (!seen || !s || document.hidden || (mode === "demo" && still.matches)) return;
    var dt = Math.min(.08, (t - last) / 1000); last = t; left += dt; s.clock = (s.clock || 0) + dt;
    if (keys.aim) nudge(dt);
    while (left >= DT) { if (mode !== "demo") step(); left -= DT; }
    draw(); hud(); raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf && seen && s) { last = performance.now(); left = 0; raf = requestAnimationFrame(frame); } }
  function start(i) {
    keys = {}; mode = box.dataset.mode = "play"; load(i); s.clock = 0;
    ui.cover.hidden = true; ui.say.textContent = "Level " + (i + 1) + ". " + ui.tip.textContent; shown = "";
    cv.focus({ preventScroll: true }); hud(); wake();
  }
  function end(won) {
    mode = box.dataset.mode = "over"; keys = {}; ui.skip.hidden = true; ui.pads.hidden = true;
    var final = won && n === LEVELS.length - 1;
    ui.text.textContent = final ? "That was the last level. You cleared the game." : won ? "Level " + (n + 1) + " cleared." : "Out of birds.";
    ui.play.textContent = final ? "Play again" : won ? "Next level" : "Try again";
    ui.play.dataset.go = final ? 0 : won ? n + 1 : n;
    ui.text.hidden = ui.cover.hidden = false; ui.play.focus({ preventScroll: true });
    if (won && window.Moon) window.Moon.light("slingshot");
    if (won) ui.levels.children[n].classList.add("is-clear");
  }

  /* input */
  function nudge(dt) {
    if (!aim) aim = { x: -2.6, y: -1.2 };
    var d = Math.hypot(aim.x, aim.y), a = Math.atan2(aim.y, aim.x);
    a += ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * dt * .9; d += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * dt * 2.4;
    d = Math.max(.5, Math.min(PULL, d)); aim = { x: Math.cos(a) * d, y: Math.sin(a) * d };
  }
  var USED = /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|Enter)$/;
  function down(code) {
    if (code === "Space") special();
    if (code === "KeyW" || code === "ArrowUp") s.jump = true;
    if (code === "Enter") { if (s.flying && !ui.skip.hidden) turnOver(); else fire(); }
    keys[code] = true;
    keys.aim = !s.flying && s.bird && /^Arrow/.test(code) || keys.aim;
  }
  function up(code) { delete keys[code]; if (!keys.ArrowUp && !keys.ArrowDown && !keys.ArrowLeft && !keys.ArrowRight) keys.aim = false; }
  window.addEventListener("keydown", function (e) {
    if (mode !== "play" || !seen || e.ctrlKey || e.metaKey || e.altKey || !USED.test(e.code) || (e.target !== cv && e.target !== document.body)) return;
    e.preventDefault(); if (!e.repeat) down(e.code);
  });
  window.addEventListener("keyup", function (e) { up(e.code); });
  window.addEventListener("blur", function () { keys = {}; });
  var grab = null;
  cv.addEventListener("pointerdown", function (e) {
    if (mode !== "play" || e.button) return;
    e.preventDefault(); cv.focus({ preventScroll: true });
    if (s.flying) { if (s.kind === "H") special(); return; }
    cv.setPointerCapture(e.pointerId); grab = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  cv.addEventListener("pointermove", function (e) {
    if (!grab || grab.id !== e.pointerId || s.flying) return;
    // a short screen needs a shorter drag, so scale the pull to the picture
    var k = Math.max(zoom.k / dpr, 16), x = (e.clientX - grab.x) / k, y = (grab.y - e.clientY) / k, d = Math.hypot(x, y), m = d > PULL ? PULL / d : 1;
    aim = { x: x * m, y: y * m };
  });
  ["pointerup", "pointercancel"].forEach(function (name) {
    cv.addEventListener(name, function (e) { if (!grab || grab.id !== e.pointerId) return; grab = null; if (name === "pointerup") fire(); else aim = null; });
  });
  ui.pads.querySelectorAll("button").forEach(function (b) {
    b.addEventListener("pointerdown", function (e) { e.preventDefault(); b.setPointerCapture(e.pointerId); down(b.dataset.key); });
    ["pointerup", "pointercancel"].forEach(function (name) { b.addEventListener(name, function () { up(b.dataset.key); }); });
    b.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  });
  ui.play.addEventListener("click", function () { ready.then(function () { start(Number(ui.play.dataset.go) || 0); }); });
  ui.skip.addEventListener("click", function () { ui.skip.hidden = true; turnOver(); cv.focus({ preventScroll: true }); });
  if (debug) debug.addEventListener("click", function () {
    var on = debug.getAttribute("aria-pressed") !== "true"; debug.setAttribute("aria-pressed", String(on)); debug.textContent = on ? "Hide the physics" : "Show the physics"; draw();
  });

  /* the engine and levels load when the game is about to come into view */
  function script(src) { return new Promise(function (ok, no) { var e = document.createElement("script"); e.src = src; e.onload = ok; e.onerror = no; document.head.append(e); }); }
  var go, ready = new Promise(function (r) { go = r; });
  function fetchAll() {
    Promise.all([script("js/vendor/planck.min.js"), fetch("js/data/slingshot.json").then(function (r) { if (!r.ok) throw r; return r.json(); })]).then(function (a) {
      pl = window.planck; LEVELS = a[1];
      LEVELS.forEach(function (L, i) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = i + 1; b.setAttribute("aria-label", "Level " + (i + 1)); b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", function () { start(i); }); ui.levels.append(b);
      });
      load(0); s.clock = 0; new ResizeObserver(size).observe(cv); size(); hud(); go(); wake();
    }).catch(function () { ui.text.hidden = false; ui.text.textContent = "The game didn’t load. Refresh the page to try again."; ui.play.hidden = true; });
  }
  var near = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { near.disconnect(); fetchAll(); } }, { rootMargin: "900px" });
  near.observe(cv);
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (!seen) { keys = {}; } wake(); }, { threshold: .15 }).observe(cv);
  document.addEventListener("visibilitychange", wake);
  if (location.hash === "#play") root.scrollIntoView();
})();
