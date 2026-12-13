/* dsh-composer-snippets · README demo stage
 *
 * Deterministic renderer. The only public surface:
 *
 *   window.seek(t)        draw the stage at time t (seconds, clamped)
 *   window.duration()     total length in seconds
 *   window.fps()          capture frame rate (30)
 *   window.__STAGE_READY  Promise, resolves after mounts + fonts
 *   window.__stabilize()  Promise, resolves when the current frame is painted
 *
 * Everything is derived from window.STAGE_TIMELINE. No CSS transitions, no
 * setTimeout, no wall-clock reads — the same t always renders the same pixels.
 */
(function () {
  "use strict";

  var TL = window.STAGE_TIMELINE;
  var DEF = window.STAGE_DEFAULTS;
  var APP = window.STAGE_APP;
  var DUR = TL.duration;
  var FPS = TL.fps || 30;
  var C = TL.cues;

  var $ = function (sel) { return document.querySelector(sel); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function seg(t, a, b) { return b === a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a)); }
  function smooth(p) { p = clamp01(p); return p * p * (3 - 2 * p); }
  function smoothstep(t, a, b) { return smooth(seg(t, a, b)); }

  var EASE = {
    linear: function (p) { return p; },
    inOut: function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; },
    inOutQuint: function (p) {
      return p < 0.5 ? 16 * p * p * p * p * p : 1 - Math.pow(-2 * p + 2, 5) / 2;
    },
    outQuint: function (p) { return 1 - Math.pow(1 - p, 5); },
    outCubic: function (p) { return 1 - Math.pow(1 - p, 3); },
    inCubic: function (p) { return p * p * p; },
    outBack: function (p) {
      var c1 = 1.12, c3 = c1 + 1;
      return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    },
  };
  function ease(p, name) { return (EASE[name] || EASE.inOut)(clamp01(p)); }

  var state = {
    win: { w: 0, h: 0, l: 0, t: 0, k: 1 },
    cam: null,
    rings: [],
    clicks: [],
  };

  /* ── geometry ─────────────────────────────────────────────────────────── */

  function setupGeometry() {
    var vp = DEF.viewport;
    var w = DEF.window.width;
    var h = Math.round((w * vp.h) / vp.w);
    var l = DEF.window.left;
    var t = Math.round(DEF.window.centerY - h / 2);
    var k = w / vp.w;
    state.win = { w: w, h: h, l: l, t: t, k: k };

    var win = $("#window");
    win.style.width = w + "px";
    win.style.height = h + "px";
    win.style.left = l + "px";
    win.style.top = t + "px";

    var app = $("#app");
    app.style.transform = "scale(" + k + ")";
    $("#screen").style.setProperty("--ui", String(k));
    $("#stage").style.setProperty("--z", "1");
  }

  function camResolve(c) {
    var w = state.win;
    var z = c.z;
    var tx = c.ax - (w.l + c.u * w.w) * z;
    var ty = c.ay - (w.t + c.v * w.h) * z;
    var minTx = DEF.railGuard - w.l * z;
    if (tx < minTx) tx = minTx;
    return { u: c.u, v: c.v, z: z, ax: c.ax, ay: c.ay, tx: tx, ty: ty };
  }

  function camAt(t) {
    var ks = TL.camera;
    if (!ks.length) return camResolve({ u: 0.5, v: 0.5, z: 1, ax: 1060, ay: 540 });
    if (t <= ks[0].t) return camResolve(ks[0]);
    for (var i = 1; i < ks.length; i++) {
      var a = ks[i - 1], b = ks[i];
      if (t <= b.t) {
        var p = seg(t, a.t, b.t);
        var e = ease(p, b.e || "inOut");
        return camResolve({
          u: lerp(a.u, b.u, e),
          v: lerp(a.v, b.v, e),
          z: lerp(a.z, b.z, e),
          ax: lerp(a.ax, b.ax, e),
          ay: lerp(a.ay, b.ay, e),
        });
      }
    }
    return camResolve(ks[ks.length - 1]);
  }

  function toStage(cam, ax, ay) {
    var w = state.win;
    return {
      x: (w.l + ax * w.k) * cam.z + cam.tx,
      y: (w.t + ay * w.k) * cam.z + cam.ty,
    };
  }

  /* ── text helpers ─────────────────────────────────────────────────────── */

  function reveal(str, t0, cps, t) {
    if (t <= t0) return "";
    var n = Math.floor((t - t0) * cps);
    return str.slice(0, Math.max(0, Math.min(str.length, n)));
  }
  function unreveal(str, t0, cps, t) {
    if (t <= t0) return str;
    var n = Math.floor((t - t0) * cps);
    return str.slice(0, Math.max(0, str.length - n));
  }

  /* ── derive the whole frame state from t ──────────────────────────────── */

  var BODY = null;

  function derive(t) {
    var s = {};

    /* panes */
    var chatIn = smoothstep(t, C.chatIn[0], C.chatIn[1]);
    var chatOut = smoothstep(t, C.chatOut[0], C.chatOut[1]);
    s.chatOpacity = chatIn * (1 - chatOut);
    s.pageOpacity = 1 - s.chatOpacity;

    /* selection */
    var selected = null;
    if (t >= C.selectStandup) selected = "standup";
    if (t >= C.selectHandoff) selected = "handoff";
    s.selected = selected;

    /* search */
    var query = "";
    if (t >= C.searchType[0]) query = reveal("standup", C.searchType[0], 12, t);
    if (t >= C.searchClear[0]) {
      query = unreveal("standup", C.searchClear[0], 18, t);
    }
    s.query = query;
    s.searchFocus = t >= C.searchFocus[0] && t <= C.searchFocus[1];

    /* tags */
    var tags = selected === "handoff" ? "handoff, project" : "daily, status";
    if (selected === "standup" && t >= C.tagsType[0]) tags += reveal(", weekly", C.tagsType[0], 11, t);
    s.tagsText = tags;
    s.tagsFocus = t >= C.tagsFocusAt && t < C.tagsBlurAt;
    s.dirty = t >= C.tagsType[0] + 0.18 && t < C.saveAt;

    /* status line */
    s.status = null;
    if (t >= C.savedAt && t < 22.45) {
      s.status = { text: "Saved to ~/.dsh/snippets/standup.md", tone: "ok" };
    }
    if (t >= C.duplicateAt + 0.12 && t < 26.78) {
      s.status = { text: "Duplicated — review the copy, then save it.", tone: "ok" };
    }

    /* ideas tab */
    s.tab = t >= C.ideasTabAt ? "ideas" : "library";
    s.ideasBusy = t >= C.ideasBusyAt && t < C.ideasReadyAt;
    s.ideasReady = t >= C.ideasReadyAt;
    s.ideaSaved = t >= C.ideaSaveAt;
    s.ideasLabel = s.ideasBusy ? "Reading recent prompts…" : s.ideasReady ? "Analyze again" : "Find snippets";
    s.pageScroll = s.ideasReady ? C.scrollIdeasTo * ease(seg(t, C.scrollIdeas[0], C.scrollIdeas[1]), "inOut") : 0;

    /* composer */
    var text = "";
    var grow = 0;
    var draftOpacity = 1;

    if (t >= C.typeSlashAt && t < C.insertBodyAt) {
      text = "/";
      if (t >= C.typeStand[0]) text += reveal("stand", C.typeStand[0], 13, t);
    } else if (t >= C.insertBodyAt && t < C.clearDraft[1]) {
      text = reveal(BODY, C.insertBodyAt, 900, t);
      grow = ease(seg(t, C.growIn[0], C.growIn[1]), "outCubic");
      if (t >= C.clearDraft[0]) {
        draftOpacity = 1 - smoothstep(t, C.clearDraft[0], C.clearDraft[1]);
        grow *= 1 - smoothstep(t, C.clearDraft[0], C.clearDraft[1]);
      }
    } else if (t >= C.clearDraft[1] && t < C.typeTrigger[0]) {
      text = "";
      grow = 0;
    } else if (t >= C.typeTrigger[0] && t < C.expandAt) {
      text = reveal("/standup", C.typeTrigger[0], 11.5, t);
      grow = 0;
    } else if (t >= C.expandAt) {
      text = BODY;
      grow = ease(seg(t, C.growExpand[0], C.growExpand[1]), "outCubic");
    }

    s.composer = {
      text: text,
      opacity: draftOpacity,
      height: 118 + 172 * grow,
      focused: (t >= C.composerFocusAt && t < C.clearDraft[0]) || (t >= C.clearDraft[1] && t < 19.0),
    };

    /* "/" menu */
    var menuIn = smoothstep(t, C.menuOpenAt, C.menuOpenAt + 0.18);
    var menuOut = smoothstep(t, C.menuCloseAt, C.menuCloseAt + 0.16);
    s.menu = {
      op: menuIn * (1 - menuOut),
      appear: smoothstep(t, C.menuOpenAt, C.menuOpenAt + 0.22),
      query: t >= C.insertBodyAt ? "" : text.replace(/^\/+/, ""),
      sel: 0,
    };

    s.blink = t % 1.06 < 0.56;
    s.savePath = null;

    /* intro / outro */
    s.intro = {
      op: smoothstep(t, TL.intro.t0 + 0.12, TL.intro.t0 + 0.42) * (1 - smoothstep(t, 2.62, 2.92)),
    };
    s.outro = { op: smoothstep(t, TL.outro.t0 + 0.12, TL.outro.t0 + 0.42) };
    s.windowOp = smoothstep(t, C.windowIn[0], C.windowIn[1]) * (1 - smoothstep(t, C.windowOut[0], C.windowOut[1]));

    /* rail */
    var railIn = smoothstep(t, C.railIn[0], C.railIn[1]);
    var railOut = 1 - smoothstep(t, C.railOut[0], C.railOut[1]);
    s.rail = railIn * railOut;
    var chap = TL.chapters[0];
    for (var i = 0; i < TL.chapters.length; i++) {
      if (t >= TL.chapters[i].t0) chap = TL.chapters[i];
    }
    s.chapter = chap;
    s.chapterFade = smoothstep(t, chap.t0 + 0.02, chap.t0 + 0.24);
    s.progress = clamp01((t - TL.chapters[0].t0) / (TL.chapters[TL.chapters.length - 1].t1 - TL.chapters[0].t0));

    /* camera */
    s.cam = camAt(t);

    return s;
  }

  /* ── cursor ───────────────────────────────────────────────────────────── */

  function anchorOf(w) {
    if (w.el) {
      var r = APP.rect(w.el);
      if (r) {
        return { x: r.x + r.w * (w.fx === undefined ? 0.5 : w.fx), y: r.y + r.h * (w.fy === undefined ? 0.5 : w.fy) };
      }
    }
    return { x: w.x === undefined ? 960 : w.x, y: w.y === undefined ? 540 : w.y };
  }

  function cursorAppAt(t) {
    var ws = TL.cursor;
    var a = ws[0], b = ws[0];
    if (t <= ws[0].t) { a = b = ws[0]; }
    else if (t >= ws[ws.length - 1].t) { a = b = ws[ws.length - 1]; }
    else {
      for (var i = 1; i < ws.length; i++) {
        if (t <= ws[i].t) { a = ws[i - 1]; b = ws[i]; break; }
      }
    }
    var pa = anchorOf(a), pb = anchorOf(b);
    var p = a === b ? 1 : ease(seg(t, a.t, b.t), "inOut");
    var vis = lerp(a.vis === undefined ? 1 : a.vis, b.vis === undefined ? 1 : b.vis, p);
    return { x: lerp(pa.x, pb.x, p), y: lerp(pa.y, pb.y, p), vis: vis };
  }

  /* ── build ────────────────────────────────────────────────────────────── */

  var rail = {};
  var rings = [];
  var ripples = [];
  var keycap;
  var cursorEl;

  function build() {
    var cap = $(".caption");
    rail.cap = cap;
    rail.ticks = cap.querySelector(".cap-ticks");
    rail.index = cap.querySelector(".cap-index");
    rail.title = cap.querySelector(".cap-title");
    rail.sub = cap.querySelector(".cap-sub");
    rail.rule = cap.querySelector(".cap-rule > i");
    rail.brand = $(".brand");

    for (var i = 0; i < TL.chapters.length; i++) {
      var tick = document.createElement("i");
      if (i === 0) tick.className = "on";
      rail.ticks.appendChild(tick);
    }

    /* rings live inside .main, in app CSS px (the camera scales them) */
    var ringLayer = $("#rings");
    for (var r = 0; r < 3; r++) {
      rings.push(ringLayer.children[r]);
    }

    /* two ripple rings, reused by whichever click is active */
    var rip = $("#ripples");
    for (var j = 0; j < 2; j++) {
      var holder = document.createElement("div");
      holder.className = "ripple";
      var ring = document.createElement("i");
      holder.appendChild(ring);
      rip.appendChild(holder);
      ripples.push(ring);
    }

    keycap = $("#keycap");
    cursorEl = $("#cursor");

    if (new URLSearchParams(location.search).get("debug") === "1") {
      var dbg = $("#debug");
      dbg.className = "on";
      dbg.innerHTML = '<div class="g"></div><div class="reads"></div>';
      state.debug = dbg.querySelector(".reads");
    }
  }

  /* ── per-frame application ───────────────────────────────────────────── */

  function applyWindow(s) {
    $("#window").style.opacity = String(s.windowOp);
  }

  function applyCamera(s) {
    var cam = s.cam;
    var camera = $("#camera");
    camera.style.transform = "translate(" + cam.tx.toFixed(2) + "px," + cam.ty.toFixed(2) + "px) scale(" + cam.z.toFixed(4) + ")";
    camera.style.setProperty("--z", String(cam.z));
    $("#stage").style.setProperty("--z", String(cam.z));
    $("#rings").style.setProperty("--rz", (state.win.k * cam.z).toFixed(4));
    if (state.debug) {
      state.debug.textContent =
        "u " + cam.u.toFixed(3) + " v " + cam.v.toFixed(3) + " z " + cam.z.toFixed(3) +
        " tx " + cam.tx.toFixed(0) + " ty " + cam.ty.toFixed(0);
    }
  }

  function applyRail(s) {
    var op = s.rail * (s.intro.op > 0 ? 0 : 1);
    rail.brand.style.opacity = String(op);
    rail.cap.style.opacity = String(op * s.chapterFade);
    rail.cap.style.transform = "translateY(" + ((1 - s.chapterFade) * 6).toFixed(2) + "px)";
    rail.index.textContent = s.chapter.index + " / " + String(TL.chapters.length).padStart(2, "0");
    rail.title.textContent = s.chapter.title;
    rail.sub.textContent = s.chapter.sub;
    rail.rule.style.width = (s.progress * 100).toFixed(2) + "%";
    var cur = TL.chapters.indexOf(s.chapter);
    var ticks = rail.ticks.children;
    for (var i = 0; i < ticks.length; i++) {
      ticks[i].className = i < cur ? "past" : i === cur ? "on" : "";
    }
  }

  function applyIntroOutro(s) {
    var intro = $("#intro");
    intro.style.opacity = String(s.intro.op);
    stagger(intro, [".mark", ".wordmark", ".tagline", ".pills"], [0.24, 0.4, 0.58, 0.76], 0.34, s.intro.op);

    var outro = $("#outro");
    outro.style.opacity = String(s.outro.op);
    stagger(outro, [".mark", ".wordmark", ".tagline", ".cmd", ".outro-foot"], [32.08, 32.2, 32.34, 32.48, 32.62], 0.4, s.outro.op);
  }

  function stagger(card, sels, starts, dur, op) {
    for (var i = 0; i < sels.length; i++) {
      var el = card.querySelector(sels[i]);
      if (!el) continue;
      var p = smoothstep(stateT, starts[i], starts[i] + dur);
      el.style.opacity = String(p * (op > 0 ? 1 : 0));
      el.style.transform = "translateY(" + ((1 - p) * 16).toFixed(2) + "px)";
    }
  }

  var stateT = 0;

  function applyCursor(s, t) {
    var p = cursorAppAt(t);
    /* while typing in search the pointer follows the end of the text */
    if (t >= C.searchType[0] - 0.06 && t <= C.searchClear[1] + 0.1) {
      var r = APP.rect("search");
      if (r) {
        var q = s.query;
        p.x = r.x + 17 + APP.textWidth(q, "12.5px -apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, sans-serif");
        p.y = r.y + r.h * 0.52;
        p.vis = 1;
      }
    }
    var pt = toStage(s.cam, p.x, p.y);
    var scale = 1;
    for (var i = 0; i < TL.clicks.length; i++) {
      var d = t - TL.clicks[i];
      if (d > -0.07 && d < 0.14) {
        var k = 1 - Math.abs(d) / 0.14;
        scale = 1 - 0.09 * k;
      }
    }
    cursorEl.style.opacity = String(clamp01(p.vis));
    cursorEl.style.transform = "translate(" + (pt.x - 4).toFixed(2) + "px," + (pt.y - 3).toFixed(2) + "px) scale(" + scale.toFixed(3) + ")";
  }

  function applyRipples(s, t) {
    var active = null;
    for (var i = 0; i < TL.clicks.length; i++) {
      var age = t - TL.clicks[i];
      if (age >= 0 && age <= 0.34) { active = { age: age, t: TL.clicks[i] }; break; }
    }
    for (var j = 0; j < ripples.length; j++) {
      var ring = ripples[j];
      if (!active) { ring.style.opacity = "0"; continue; }
      var p = clamp01((active.age - j * 0.09) / 0.48);
      if (active.age < j * 0.1) { ring.style.opacity = "0"; continue; }
      var cp = cursorAppAt(active.t);
      var stage = toStage(s.cam, cp.x, cp.y);
      ring.parentNode.style.left = stage.x + "px";
      ring.parentNode.style.top = stage.y + "px";
      ring.style.opacity = String((1 - p) * 0.5);
      ring.style.transform = "scale(" + (0.32 + p * 0.72).toFixed(3) + ")";
    }
  }

  function applyRings() {
    var main = $("#main").getBoundingClientRect();
    var screen = $("#screen").getBoundingClientRect();
    var k = screen.width / 1440;
    var mx = (main.left - screen.left) / k;
    var my = (main.top - screen.top) / k;
    var used = 0;
    for (var i = 0; i < TL.rings.length && used < rings.length; i++) {
      var spec = TL.rings[i];
      if (stateT < spec.t0 || stateT > spec.t1) continue;
      var r = APP.rect(spec.el);
      if (!r) continue;
      var a = smoothstep(stateT, spec.t0, spec.t0 + 0.16) * (1 - smoothstep(stateT, spec.t1 - 0.2, spec.t1));
      var pad = spec.pad || 0;
      var el = rings[used++];
      el.setAttribute("data-tone", spec.tone || "");
      el.style.left = (r.x - mx - pad).toFixed(2) + "px";
      el.style.top = (r.y - my - pad).toFixed(2) + "px";
      el.style.width = (r.w + pad * 2).toFixed(2) + "px";
      el.style.height = (r.h + pad * 2).toFixed(2) + "px";
      el.style.opacity = String(a);
    }
    for (var j = used; j < rings.length; j++) rings[j].style.opacity = "0";
  }

  function applyKeycap(s, t) {
    var active = null;
    for (var i = 0; i < TL.keys.length; i++) {
      var k = TL.keys[i];
      if (t >= k.t0 && t <= k.t1) { active = k; break; }
    }
    if (!active) { keycap.style.opacity = "0"; return; }
    var r = APP.rect(active.el);
    if (!r) { keycap.style.opacity = "0"; return; }
    var appX = r.x + r.w + 14;
    var appY = r.y + r.h * 0.5 - 15;
    var pt = toStage(s.cam, appX, appY);
    var a = smoothstep(t, active.t0, active.t0 + 0.14) * (1 - smoothstep(t, active.t1 - 0.18, active.t1));
    keycap.querySelector("span").textContent = active.label;
    keycap.style.opacity = String(a);
    keycap.style.transform = "translate(" + pt.x + "px," + (pt.y + (1 - a) * 6) + "px)";
  }

  /* ── seek ─────────────────────────────────────────────────────────────── */

  function seek(tIn) {
    var t = clamp(tIn, 0, DUR);
    stateT = t;
    var s = derive(t);

    APP.render(
      {
        tab: s.tab,
        query: s.query,
        selected: s.selected,
        searchFocus: s.searchFocus,
        tagsText: s.tagsText,
        tagsFocus: s.tagsFocus,
        dirty: s.dirty,
        status: s.status,
        ideasBusy: s.ideasBusy,
        ideasReady: s.ideasReady,
        ideaSaved: s.ideaSaved,
        ideasLabel: s.ideasLabel,
        pageScroll: s.pageScroll,
        composer: s.composer,
        menu: s.menu,
        blink: s.blink,
        chatOpacity: s.chatOpacity,
        pageOpacity: s.pageOpacity,
        savePath: s.savePath,
      },
      t,
    );

    applyWindow(s);
    applyCamera(s);
    applyRail(s);
    applyIntroOutro(s);
    applyCursor(s, t);
    applyRipples(s, t);
    applyRings();
    applyKeycap(s, t);
  }

  /* ── boot ─────────────────────────────────────────────────────────────── */

  function raf() {
    return new Promise(function (resolve) { requestAnimationFrame(function () { resolve(); }); });
  }

  function boot() {
    BODY = APP.standupBody;
    setupGeometry();
    APP.mount();
    build();

    $("#debug").style.display = state.debug ? "block" : "none";

    window.__STAGE_READY = Promise.all([
      document.fonts ? document.fonts.ready : Promise.resolve(),
      raf(),
      raf(),
    ]).then(function () {
      seek(0);
      return raf();
    });

    window.seek = seek;
    window.duration = function () { return DUR; };
    window.fps = function () { return FPS; };
    window.__stabilize = function () { return raf().then(raf); };

    if (new URLSearchParams(location.search).get("still") === "1") seek(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
