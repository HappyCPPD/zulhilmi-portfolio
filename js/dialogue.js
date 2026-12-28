// A browser version of the dialogue system from The Last Mooncake.
// The timing matches DialogueManager.cs: 0.035 s a letter, 0.2 s after a comma
// or full stop, and the mouth swaps every 0.1 s until the line is finished.
(function () {
  "use strict";

  var GAME = { letter: 35, pause: 200, mouth: 100 };
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* voices: one short clip per character, replayed on every letter */
  var ctx = null, clips = {}, voiceOn = false;
  function setVoice(on) {
    voiceOn = on;
    if (on && !ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ["baker", "lina", "mei", "jian"].forEach(function (id) {
        fetch("audio/" + id + ".mp3")
          .then(function (r) { return r.arrayBuffer(); })
          .then(function (b) { return ctx.decodeAudioData(b); })
          .then(function (b) { clips[id] = b; })
          .catch(function () {});
      });
    }
    if (on && ctx.state === "suspended") ctx.resume();
    document.querySelectorAll("[data-voice]").forEach(function (b) {
      b.textContent = on ? "Turn voices off" : "Turn voices on";
    });
  }
  function blip(id) {
    if (!voiceOn || !clips[id]) return;
    var s = ctx.createBufferSource(), g = ctx.createGain();
    g.gain.value = 0.35;
    s.buffer = clips[id];
    s.connect(g); g.connect(ctx.destination);
    s.start();
  }
  document.querySelectorAll("[data-voice]").forEach(function (b) {
    b.addEventListener("click", function (e) { e.stopPropagation(); setVoice(!voiceOn); });
  });

  /* types one line into el, moving face's mouth while it runs */
  function Talker(el, live, time) {
    var letterTimer, mouthTimer, finish = null;

    function stop() {
      clearTimeout(letterTimer); clearInterval(mouthTimer);
    }
    function say(line, face, onDone) {
      stop();
      var i = 0, shown = document.createElement("span"), todo = document.createElement("span");
      todo.className = "todo";
      el.classList.toggle("is-stage", !line.who);
      el.textContent = "";
      if (line.who) {
        var b = document.createElement("b");
        b.textContent = line.who + ": ";
        el.append(b);
      }
      el.append(shown, todo);
      if (live) live.textContent = (line.who ? line.who + ": " : "") + line.text;

      finish = function () {
        stop();
        shown.textContent = line.text; todo.textContent = "";
        if (face) face.classList.remove("is-open");
        finish = null;
        if (onDone) onDone();
      };
      if (still.matches) { finish(); return; }

      function flap() {
        if (!face) return;
        face.classList.toggle("is-open");
        mouthTimer = setTimeout(flap, time.mouth);
      }
      function step() {
        i++;
        shown.textContent = line.text.slice(0, i);
        todo.textContent = line.text.slice(i);
        var c = line.text[i - 1];
        if (line.id && c !== " ") blip(line.id);
        if (i >= line.text.length) { finish(); return; }
        letterTimer = setTimeout(step, c === "," || c === "." ? time.pause : time.letter);
      }
      flap();
      step();
    }
    return { say: say, skip: function () { if (finish) { finish(); return true; } return false; } };
  }

  /* Lina's arrival, straight from the game's script */
  var stage = document.getElementById("stage");
  if (stage) {
    var SCENE = [
      { id: "baker", who: "Baker", text: "Lina Chen. How many festivals has it been?" },
      { id: "lina", who: "Lina", text: "Five. I kept finding reasons not to come home." },
      { id: "baker", who: "Baker", text: "And this year?" },
      { id: "lina", who: "Lina", text: "I ran out of reasons that sounded honest." },
      { text: "She places the empty box on the counter." },
      { id: "lina", who: "Lina", text: "My father left this at my flower shop this morning. He didn't come inside." },
      { id: "baker", who: "Baker", text: "Tell us what you do remember." }
    ];
    var at = 0;
    var face = stage.querySelector(".face");
    var shut = face.querySelector(".shut"), open = face.querySelector(".open");
    var next = stage.querySelector(".talk-next");
    var play = stage.querySelector(".talk-play");
    var talker = Talker(stage.querySelector(".talk-line"), stage.querySelector("[data-live]"), GAME);

    ["lina", "baker"].forEach(function (id) {
      new Image().src = "images/game/" + id + ".webp";
      new Image().src = "images/game/" + id + "-open.webp";
    });

    var show = function () {
      var line = SCENE[at];
      var last = at === SCENE.length - 1;
      face.hidden = !line.id;
      face.classList.remove("is-open");
      if (line.id) {
        shut.src = "images/game/" + line.id + ".webp";
        open.src = "images/game/" + line.id + "-open.webp";
      }
      next.textContent = last ? "Start over" : "Next line";
      play.hidden = !last;
      talker.say(line, line.id ? face : null, last && window.Moon ? function () { window.Moon.light("dialogue"); } : null);
    };
    var advance = function () {
      if (talker.skip()) return;
      at = (at + 1) % SCENE.length;
      show();
    };
    stage.addEventListener("click", function (e) {
      if (!e.target.closest("a")) advance();
    });
    setTimeout(show, still.matches ? 0 : 650);
  }

  /* tuner: change the numbers in the code and hear the difference */
  var tuner = document.getElementById("tuner");
  if (tuner) {
    var LINES = {
      lina: { id: "lina", who: "Lina", text: "Red bean paste. I used to steal warm spoonfuls while he was filling the molds." },
      mei: { id: "mei", who: "Mei", text: "She added one small spoonful of sugar. Never more." },
      jian: { id: "jian", who: "Jian", text: "You told a kitchen tool it had insulted your honour." },
      baker: { id: "baker", who: "Baker", text: "Not remembering is different from remembering there was none." }
    };
    var time = { letter: GAME.letter, pause: GAME.pause, mouth: GAME.mouth };
    var rig = Talker(tuner.querySelector(".talk-line"), tuner.querySelector("[data-live]"), time);
    var playLine = function () {
      var id = tuner.querySelector("input[name=cast]:checked").value;
      tuner.querySelectorAll(".face.is-open").forEach(function (f) { f.classList.remove("is-open"); });
      rig.say(LINES[id], tuner.querySelector('[data-face="' + id + '"]'));
    };
    var sync = function () {
      tuner.querySelectorAll("input[type=range]").forEach(function (r) {
        var ms = time[r.name];
        r.value = ms;
        r.setAttribute("aria-valuetext", ms + " milliseconds");
        tuner.querySelectorAll('[data-out="' + r.name + '"]').forEach(function (o) {
          o.textContent = o.closest(".code") ? ms / 1000 + "f" : ms + " ms";
        });
      });
    };
    tuner.addEventListener("input", function (e) {
      if (e.target.type !== "range") return;
      time[e.target.name] = Number(e.target.value);
      sync();
    });
    tuner.addEventListener("change", playLine);
    tuner.querySelector("[data-play]").addEventListener("click", playLine);
    tuner.querySelector("[data-reset]").addEventListener("click", function () {
      Object.assign(time, GAME); sync(); playLine();
    });
    sync();
  }
})();
