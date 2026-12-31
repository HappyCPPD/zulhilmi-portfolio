// The water shader from Zulhilmi's shader programming project, moved from Unity HLSL to WebGL.
// The noise, waves, normals, fresnel and foam below follow WaterShader.shader line by line.
// The night scene around it is new. The portals and the see-through ball come from the same project.
(function () {
  "use strict";
  var root = document.getElementById("sea") || document.getElementById("play");
  if (!root) return;
  var KNOBS = [
    ["A", "Wave height", 0, .5, .01, .17], ["K", "Wave number", .4, 4, .02, 2.24], ["Sharp", "Crest sharpness", 1, 3, .05, 1],
    ["Warp", "Line warp", 0, 5, .02, .68], ["Foam", "Foam width", .1, 3, .05, 1]
  ];
  if (root.id === "play") root.innerHTML = '<div class="sea sea-page"><canvas class="sea-view"></canvas><div class="sea-panel" data-sea-panel></div></div>';
  var cv = root.querySelector("canvas"), panel = root.querySelector("[data-sea-panel]");
  cv.setAttribute("role", "img");
  cv.setAttribute("aria-label", "Moonlit sea with waves around a small island. A portal on the island shows the view from a second portal out at sea.");
  panel.innerHTML = '<div class="knobs">' + KNOBS.map(function (k) {
    return '<label class="knob"><span>' + k[1] + '</span><input type="range" name="' + k[0] + '" min="' + k[2] + '" max="' + k[3] + '" step="' + k[4] + '" value="' + k[5] + '" /><output>' + k[5].toFixed(2) + "</output></label>";
  }).join("") + '</div><div class="actions"><button class="btn btn-line toggle" type="button" data-noise aria-pressed="false">Show the noise</button><button class="btn btn-line toggle" type="button" data-pause aria-pressed="false">Pause the waves</button><button class="btn btn-line" type="button" data-reset>Use the project’s values</button></div>';

  var still = window.matchMedia("(prefers-reduced-motion: reduce)"), go = false, paused = false;
  function calm() { return still.matches || paused; }
  var near = new IntersectionObserver(function (e) { if (e[0].isIntersecting && !go) { go = true; near.disconnect(); import("./vendor/three.min.js").then(build).catch(fail); } }, { rootMargin: "700px" });
  near.observe(cv);
  function fail() { root.querySelector(".sea, canvas").closest("#sea, .sea").classList.add("is-still"); panel.hidden = true; }

  var WAVES = [
    "uniform float t, A, K, Sharp, Warp; uniform float NoiseScale, NoiseStrength;",
    "float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
    "float valueNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);",
    "  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y); }",
    "float fbm(vec2 p) { return valueNoise(p) * .65 + valueNoise(p * 2.17 + 13.7) * .35; }",
    "float wave(vec2 p, vec2 dir, float k, float speed, float warp) {",
    "  float s = sin(k * (dot(normalize(dir), p) + warp) - speed * t) * .5 + .5; return pow(s, Sharp) * 2. - 1.; }",
    "float height(vec2 p, out float n) { n = fbm(p * NoiseScale + t * .15); float w = (n - .5) * Warp;",
    "  float a = wave(p, vec2(1, .35), K, K * 1.1, w), b = wave(p, vec2(.4, -.9), K * 1.75, K * 1.5, -w * .7), c = wave(p, vec2(-.75, .65), K * 2.9, K * 2.1, w * .4);",
    "  return A * mix(1. - NoiseStrength, 1., n) * (a * .55 + b * .3 + c * .15); }"
  ].join("\n");
  var SKY = [
    "uniform vec3 moon;",
    "vec3 sky(vec3 d, float blur) {",
    "  float h = clamp(d.y, 0., 1.); vec3 c = mix(vec3(.21, .32, .66), vec3(.045, .13, .42), smoothstep(0., .42, h)); c = mix(c, vec3(.03, .07, .24), smoothstep(.35, 1., h));",
    "  float a = acos(clamp(dot(d, moon), -1., 1.)); vec3 side = normalize(cross(moon, vec3(0, 1, 0))); float b = acos(clamp(dot(d, normalize(moon + side * .046 + vec3(0, .015, 0))), -1., 1.));",
    "  float disc = 1. - smoothstep(.088 - blur, .088 + blur, a), dark = 1. - smoothstep(.081 - blur, .081 + blur, b);",
    "  c = mix(c, vec3(.275, .32, .56), disc * dark); c = mix(c, vec3(1., .914, .65), disc * (1. - dark)); return c + vec3(1., .85, .5) * .16 * exp(-a * 5.); }"
  ].join("\n");

  function build(T) {
    var gl;
    try { gl = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "low-power" }); } catch (e) { return fail(); }
    gl.outputColorSpace = "srgb-linear"; gl.autoClear = false;
    var moon = new T.Vector3(-.1, .235, -1).normalize(), scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, .1, 400), eye = new T.PerspectiveCamera(42, 1, .1, 400);
    function U(o) { o.moon = { value: moon }; return o; }
    var time = { value: 8 };

    /* sky */
    var dome = new T.Mesh(new T.SphereGeometry(200, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, uniforms: U({}),
      vertexShader: "varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec3 d;\n" + SKY + "\nfloat h2(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }\nvoid main() { vec3 n = normalize(d), c = sky(n, .004); vec2 g = vec2(atan(n.x, -n.z), asin(n.y)) * 46.; vec2 i = floor(g); float r = h2(i); vec2 o = fract(g) - .5 - (vec2(h2(i + 3.), h2(i + 7.)) - .5) * .6; c += step(.93, r) * (1. - smoothstep(.03, .075, length(o))) * step(.06, n.y) * step(.1, acos(clamp(dot(n, moon), -1., 1.))) * vec3(.9, .88, .75); gl_FragColor = vec4(c, 1.); }"
    }));
    scene.add(dome);

    /* solid things: one light from the moon, plus sky light */
    var LIT = "varying vec3 p; void main() { vec4 w = modelMatrix * vec4(position, 1.); p = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
    function lit(hex, glow) {
      return new T.ShaderMaterial({
        uniforms: U({ c: { value: new T.Vector3((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255) }, glow: { value: glow || 0 } }), vertexShader: LIT,
        fragmentShader: "varying vec3 p; uniform vec3 c, moon; uniform float glow; void main() { vec3 n = normalize(cross(dFdx(p), dFdy(p))), l = normalize(moon + vec3(-.35, .5, 1.9)); float d = max(dot(n, l), 0.), rim = max(dot(n, moon), 0.); vec3 o = c * (vec3(.2, .26, .5) * (.7 + .3 * n.y) + vec3(.95, .85, .7) * d * .8) + rim * vec3(.5, .42, .24); o = mix(o, vec3(.21, .32, .66), smoothstep(26., 90., length(p - cameraPosition))); gl_FragColor = vec4(mix(o, c, glow), 1.); }"
      });
    }
    function rock(r, x, y, z, sy, seed, hex, fine) {
      var g = new T.IcosahedronGeometry(r, fine || 2), a = g.attributes.position, v = new T.Vector3();
      for (var i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); var q = Math.sin(v.x * 2.7 / r + seed) * Math.cos(v.z * 3.1 / r + seed * 2) * .13 + Math.sin(v.y * 4 / r + seed) * .07; v.multiplyScalar(1 + q); a.setXYZ(i, v.x, v.y * sy, v.z); }
      var m = new T.Mesh(g, lit(hex)); m.position.set(x, y, z); scene.add(m); return m;
    }
    function box(w, h, d, x, y, z, hex) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), lit(hex)); m.position.set(x, y, z); scene.add(m); return m; }
    rock(4.7, 3.9, -.42, -5.6, .37, 1, 0x4f9a4a); rock(6, 3.9, -1.75, -5.6, .26, 4, 0x7f86a6, 9);
    rock(1.2, -4.4, 0, -4.4, .7, 2, 0x7f86a6); rock(.7, -5.7, .05, -3.2, .7, 5, 0x7f86a6); rock(1.1, 9.6, 0, -2.2, .8, 3, 0x7f86a6); rock(2.6, -15, .1, -16, .8, 7, 0x6a7296); rock(.55, 4.6, 0, 1.6, .6, 8, 0x7f86a6);
    box(2.7, 1.8, .4, 6.05, 1.75, -4.9, 0xd7c4a0);
    var cube = box(.8, .8, .8, 1.75, 2.2, -4.2, 0xf7c156);

    // the see-through ball: a second pass draws it in blue wherever something is in front
    var ballG = new T.SphereGeometry(.62, 24, 16), ball = new T.Mesh(ballG, lit(0xd8442f)), ghost = new T.Mesh(ballG, new T.ShaderMaterial({
      depthFunc: T.GreaterDepth, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -40, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "void main() { gl_FragColor = vec4(0., .7, 1., .8); }"
    }));
    ghost.renderOrder = 1; scene.add(ball, ghost);

    /* water */
    var N = 128, px = new Uint8Array(N * N * 4), hts = [], w2 = Math.PI * 2 / N, x, y;
    var parts = []; for (var q = 0; q < 26; q++) { var fx = Math.round((Math.random() - .5) * 22), fy = Math.round((Math.random() - .5) * 22), f = Math.hypot(fx, fy) || 1; parts.push([fx, fy, Math.random() * 6.3, 1 / Math.pow(f, 1.1)]); }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) { var hh = 0; for (q = 0; q < parts.length; q++) hh += Math.sin((parts[q][0] * x + parts[q][1] * y) * w2 + parts[q][2]) * parts[q][3]; hts.push(hh); }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var o = y * N + x, dx = hts[o] - hts[y * N + (x + 1) % N], dy = hts[o] - hts[((y + 1) % N) * N + x], l = Math.hypot(dx, dy, .55);
      px.set([(dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (.55 / l * .5 + .5) * 255, 255], o * 4);
    }
    var ripple = new T.DataTexture(px, N, N); ripple.wrapS = ripple.wrapT = T.RepeatWrapping; ripple.magFilter = T.LinearFilter; ripple.minFilter = T.LinearMipmapLinearFilter; ripple.generateMipmaps = true; ripple.needsUpdate = true;
    var u = U({ t: time, A: { value: .17 }, K: { value: 2.24 }, Sharp: { value: 1 }, Warp: { value: .68 }, Foam: { value: 1 }, NoiseScale: { value: .92 }, NoiseStrength: { value: 1 }, noise: { value: 0 }, ripple: { value: ripple }, depth: { value: null }, size: { value: new T.Vector2(1, 1) }, nf: { value: new T.Vector2(.1, 400) }, foamOn: { value: 1 } });
    // a grid that is fine close to the camera and coarse far away
    var S = 210, gpos = new Float32Array((S + 1) * (S + 1) * 3), idx = [], i, j;
    function spread(a) { return Math.sign(a) * (Math.abs(a) * 17 + Math.pow(Math.abs(a), 5) * 150); }
    for (i = 0; i <= S; i++) for (j = 0; j <= S; j++) { gpos.set([spread(j / S * 2 - 1), 0, spread(i / S * 2 - 1) + 2], (i * (S + 1) + j) * 3); if (i < S && j < S) { var a0 = i * (S + 1) + j; idx.push(a0, a0 + S + 1, a0 + 1, a0 + 1, a0 + S + 1, a0 + S + 2); } }
    var wg = new T.BufferGeometry(); wg.setAttribute("position", new T.BufferAttribute(gpos, 3)); wg.setIndex(idx);
    var water = new T.Mesh(wg, new T.ShaderMaterial({
      uniforms: u, transparent: true,
      vertexShader: "varying vec3 p, nrm; varying float n; varying vec4 scr;\n" + WAVES + "\nvoid main() { p = (modelMatrix * vec4(position, 1.)).xyz; float e = .05, k; float h = height(p.xz, n), hx = height(p.xz + vec2(e, 0), k), hz = height(p.xz + vec2(0, e), k); float far = 1. - smoothstep(30., 75., length(p.xz - cameraPosition.xz)); p.y += h * far; nrm = normalize(vec3((h - hx) * far, e, (h - hz) * far)); scr = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position = scr; }",
      fragmentShader: "varying vec3 p, nrm; varying float n; varying vec4 scr; uniform float noise, Foam, foamOn, t; uniform sampler2D ripple, depth; uniform vec2 size, nf;\n" + SKY + "\n" +
        "float eyeDepth(float z) { z = z * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x)); }\n" +
        "vec3 rip(vec2 uv) { vec3 r = texture2D(ripple, uv).xyz * 2. - 1.; r.xy *= .8; return r; }\n" +
        "void main() { if (noise > .5) { gl_FragColor = vec4(vec3(n), 1.); return; }\n" +
        "  vec3 a = rip(p.xz * .2 + t * vec2(.04, .02)), b = rip(p.xz * .32 + t * vec2(-.03, .03)); vec3 ts = normalize(vec3(a.xy + b.xy, a.z * b.z));\n" +
        "  float dist = length(cameraPosition - p); ts = normalize(mix(ts, vec3(0, 0, 1), smoothstep(12., 90., dist) * .75));\n" +
        "  vec3 g = normalize(nrm), T = normalize(vec3(g.y, -g.x, 0)), B = cross(T, g), N = normalize(T * ts.x + B * ts.y + g * ts.z);\n" +
        "  vec3 V = normalize(cameraPosition - p), R = reflect(-V, N); R.y = abs(R.y); vec3 refl = sky(R, .05);\n" +
        "  float fresnel = .02 + .98 * pow(1. - clamp(dot(N, V), 0., 1.), 5.);\n" +
        "  float edge = 0.; if (foamOn > .5) { float s = eyeDepth(texture2D(depth, gl_FragCoord.xy / size).x); edge = 1. - clamp((s - scr.w) / Foam, 0., 1.); }\n" +
        "  vec3 body = vec3(.10, .27, .55); vec3 c = mix(mix(body, refl, fresnel), vec3(1., .96, .86), edge); c = mix(c, vec3(.21, .32, .66), smoothstep(40., 150., dist));\n" +
        "  gl_FragColor = vec4(c, max(clamp(mix(.675, 1., fresnel), 0., 1.), max(edge, smoothstep(30., 80., dist)))); }"
    }));
    water.frustumCulled = false; water.renderOrder = 2; scene.add(water);
    var bed = new T.Mesh(new T.PlaneGeometry(400, 400), new T.ShaderMaterial({ vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "void main() { gl_FragColor = vec4(.03, .09, .3, 1.); }" }));
    bed.rotation.x = -Math.PI / 2; bed.position.y = -3.2; scene.add(bed);

    /* linked portals: each one shows what a camera would see from the other */
    var PW = 2.5, PH = 3.7;
    function portal(x, y, z, ry, hex) {
      var grp = new T.Group(); grp.position.set(x, y, z); grp.rotation.y = ry;
      var tex = new T.WebGLRenderTarget(2, 2), m = new T.Mesh(new T.PlaneGeometry(PW, PH), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { tex: { value: tex.texture }, size: u.size }, vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform sampler2D tex; uniform vec2 size; void main() { gl_FragColor = vec4(texture2D(tex, gl_FragCoord.xy / size).rgb, 1.); }" }));
      grp.add(m);
      [[PW + .3, .16, 0, PH / 2 + .07], [PW + .3, .16, 0, -PH / 2 - .07], [.16, PH, PW / 2 + .07, 0], [.16, PH, -PW / 2 - .07, 0]].forEach(function (b) { var e = new T.Mesh(new T.BoxGeometry(b[0], b[1], .22), lit(hex, 1)); e.position.set(b[2], b[3], 0); grp.add(e); });
      scene.add(grp); return { g: grp, m: m, tex: tex };
    }
    var one = portal(3.4, 3.2, -5.6, .1, 0x5ff0d0), two = portal(-1.6, 2.2, -13, .75, 0xf7a14a);
    var flip = new T.Matrix4().makeRotationY(Math.PI), inv = new T.Matrix4(), pn = new T.Vector3(), pp = new T.Vector3(), clip = new T.Vector4(), qv = new T.Vector4(), plane = new T.Plane();
    function through(from, to) {
      inv.copy(from.g.matrixWorld).invert();
      eye.matrixAutoUpdate = false; eye.matrix.copy(to.g.matrixWorld).multiply(flip).multiply(inv).multiply(cam.matrixWorld); eye.matrix.decompose(eye.position, eye.quaternion, eye.scale); eye.updateMatrixWorld(true);
      eye.projectionMatrix.copy(cam.projectionMatrix);
      // cut off everything between that camera and the portal it looks out of
      pn.set(0, 0, 1).applyQuaternion(to.g.quaternion); pp.copy(to.g.position); if (pn.dot(qv.set(eye.position.x - pp.x, eye.position.y - pp.y, eye.position.z - pp.z, 0)) > 0) pn.negate();
      plane.setFromNormalAndCoplanarPoint(pn, pp).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      var e = eye.projectionMatrix.elements; qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      to.g.visible = false; u.foamOn.value = 0; var keep = from.m.visible; from.m.visible = false;
      gl.setRenderTarget(from.tex); gl.clear(); gl.render(scene, eye); gl.setRenderTarget(null);
      to.g.visible = true; u.foamOn.value = 1; from.m.visible = keep;
    }

    /* drawing */
    var solid, ratio = Math.min(1.5, window.devicePixelRatio || 1), W = 0, H = 0, turn = 0, want = 0;
    // the scene without the water, as colour and depth. A depth texture can't change size, so this is made again on every resize
    function fresh(w, h) {
      if (solid) { solid.depthTexture.dispose(); solid.dispose(); }
      solid = new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h) }); u.depth.value = solid.depthTexture;
    }
    function size() {
      W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
      gl.setPixelRatio(ratio); gl.setSize(W, H, false);
      var bw = cv.width, bh = cv.height; u.size.value.set(bw, bh); fresh(bw, bh); one.tex.setSize(bw >> 1, bh >> 1); two.tex.setSize(bw >> 1, bh >> 1);
      cam.aspect = W / H; cam.fov = W / H > 1.2 ? 40 : 54; 
      if (W / H > 1.45 && root.id === "sea") cam.setViewOffset(W, H, -W * .17, 0, W, H); else cam.clearViewOffset();
      cam.updateProjectionMatrix(); draw();
    }
    function draw() {
      if (!W) return;
      var t = time.value, a = .06 + turn; cam.position.set(Math.sin(a) * 16 + .6, 2.7, Math.cos(a) * 16 - 3); cam.lookAt(1.2, 2.5, -4); cam.updateMatrixWorld();
      cube.rotation.set(t * .35, t * .35, 0); ball.position.set(6.7 + Math.sin(t * .7 - 1.6) * 1.75, 2 + Math.abs(Math.sin(t * 2.1)) * .25, -6); ghost.position.copy(ball.position);
      dome.position.copy(cam.position); scene.updateMatrixWorld();
      if (!u.noise.value) { through(one, two); through(two, one); }
      water.visible = ghost.visible = false; gl.setRenderTarget(solid); gl.clear(); gl.render(scene, cam); gl.setRenderTarget(null); water.visible = ghost.visible = true;
      gl.clear(); gl.render(scene, cam);
    }
    var raf = 0, seen = false, last = 0, slow = 0, count = 0;
    function frame(now) {
      raf = 0; if (!seen || document.hidden) return;
      var dt = Math.min(.1, (now - last) / 1000); last = now; time.value += dt; turn += (want - turn) * Math.min(1, dt * 5);
      // drop the resolution if the machine is struggling
      slow += dt; if (++count === 45) { if (slow / 45 > .026 && ratio > .7) { ratio = ratio > 1 ? 1 : ratio * .8; size(); } slow = count = 0; }
      draw(); raf = requestAnimationFrame(frame);
    }
    function wake() { if (calm()) { draw(); return; } if (!raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    new ResizeObserver(size).observe(cv); size();
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; wake(); }, { threshold: .05 }).observe(cv);
    document.addEventListener("visibilitychange", wake); still.addEventListener("change", wake);
    cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); seen = false; });

    /* controls */
    var inputs = panel.querySelectorAll("input"), noise = panel.querySelector("[data-noise]");
    function set(el) { u[el.name].value = Number(el.value); el.nextElementSibling.textContent = Number(el.value).toFixed(2); if (calm()) draw(); }
    inputs.forEach(function (el) { set(el); el.addEventListener("input", function () { set(el); if (window.Moon) window.Moon.light("water"); }); });
    panel.querySelector("[data-reset]").addEventListener("click", function () { inputs.forEach(function (el, n) { el.value = KNOBS[n][5]; set(el); }); });
    var hush = panel.querySelector("[data-pause]"); hush.hidden = still.matches;
    hush.addEventListener("click", function () { paused = !paused; hush.setAttribute("aria-pressed", String(paused)); if (paused) { cancelAnimationFrame(raf); raf = 0; } wake(); });
    noise.addEventListener("click", function () { var on = noise.getAttribute("aria-pressed") !== "true"; noise.setAttribute("aria-pressed", String(on)); noise.textContent = on ? "Hide the noise" : "Show the noise"; u.noise.value = on ? 1 : 0; if (calm()) draw(); });
    var hold = null;
    cv.addEventListener("pointerdown", function (e) { if (!e.button) { hold = { x: e.clientX, w: want }; cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener("pointermove", function (e) { if (!hold) return; want = Math.max(-.6, Math.min(.6, hold.w - (e.clientX - hold.x) / W * 1.4)); if (calm()) { turn = want; draw(); } });
    ["pointerup", "pointercancel"].forEach(function (n) { cv.addEventListener(n, function () { hold = null; }); });
  }
  if (location.hash === "#play" && root.id === "play") root.scrollIntoView();
})();
