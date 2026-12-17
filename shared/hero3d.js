/* Pidi "window box" hero. The phone is a window into a box; tonight's dish is a relief built from its depth map, standing
   on the floor of the box with its top in front of the glass, so it comes out of the screen as the view moves.
   (First tried as 4 cut-out planes: at a real tilt each plane showed its own copy of the food, so it is one mesh now.)
   Moves with: phone tilt (iOS asks once: "Tap for 3D"), the mouse on a computer, or the front camera if the visitor taps
   "Follow my face" (runs on the phone, nothing is uploaded, never starts by itself).
   Plain WebGL with an off-axis projection, ~10 quads, one draw call. Needs <dish>-3d.webp next to the hero photo
   (build/hero3d_prep.py writes it). Reduced motion, no WebGL or no -3d file: the still photo stays as it is. */
(function () {
  "use strict";
  var fig = document.querySelector("[data-oa-heropic]");
  if (!fig || !window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var link = fig.querySelector(".hero__link"), img = link && link.querySelector("img");
  if (!img) return;
  var cv = document.createElement("canvas");
  var gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
  if (!gl) return;

  var D = 0.75, POP = 0.15, EZ = 3.2, S = 1;         // box depth, how far the top of the food leaves the glass, eye distance, opening size
  var GX = 90, GY = 56, grid = null;                     // relief mesh resolution; grid = depth (0 table .. 1 top of the food) per vertex
  var zOf = function (t) { return -D + t * (D + POP); };

  var VS = "attribute vec3 p;attribute vec2 uv;attribute vec4 m;uniform mat4 P;uniform vec3 E;varying vec2 v_uv;varying vec4 v_m;" +
    "void main(){v_uv=uv;v_m=m;gl_Position=P*vec4(p-E,1.);}";
  var FS = "precision mediump float;uniform sampler2D ph,pl;uniform vec4 cov;uniform vec2 L;uniform vec3 W;varying vec2 v_uv;varying vec4 v_m;" +
    "vec2 cv(vec2 u){return u*cov.xy+cov.zw;}" +
    "vec3 plate(vec2 u){return texture2D(pl,vec2(u.x,u.y*.5)).rgb;}" +
    "float dep(vec2 u){return texture2D(pl,vec2(u.x,.5+clamp(u.y,.002,.998)*.5)).r;}" +
    "void main(){vec2 u=cv(v_uv);float k=v_m.x;" +
    "if(k<.5){vec3 c=plate(u);float s=0.;" +                                   // back wall: the table, with the dish's shadow
    "for(int i=0;i<4;i++){vec2 o=L*(.6+.25*float(i));s+=smoothstep(.04,.2,dep(u-o));}" +
    "gl_FragColor=vec4(c*(1.-.3*s/4.),1.);}" +
    "else if(k<1.5){vec3 c=W*mix(vec3(.5,.42,.34),vec3(1.),v_m.y);" +       // side walls: the page's card colour, warmer and darker deep in
    "gl_FragColor=vec4(c,1.);}" +
    "else{float a=smoothstep(.03,.08,dep(u));" +                              // the dish: the real photo, cut from the table by depth
    "gl_FragColor=vec4(texture2D(ph,u).rgb*a,a);}}";

  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  var U = {}; ["P", "E", "ph", "pl", "cov", "L", "W"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  var A = 1.6, verts = 0, boxVerts = 0, buf = gl.createBuffer();
  function cover() { var sx = Math.min(1, A / imgAspect), sy = Math.min(1, imgAspect / A); return [sx, sy, (1 - sx) / 2, (1 - sy) / 2]; }
  function quad(out, a, b, c, d, ua, ub, uc, ud, m) {     // corners in order TL TR BR BL; m = [kind, value, grid, -] per corner
    [[a, ua, m[0]], [b, ub, m[1]], [c, uc, m[2]], [a, ua, m[0]], [c, uc, m[2]], [d, ud, m[3]]].forEach(function (v) {
      out.push(v[0][0], v[0][1], v[0][2], v[1][0], v[1][1], v[2][0], v[2][1], v[2][2], 0);
    });
  }
  function build() {
    var o = [], x = A * S, y = S, z = -D, e = 0.015;
    quad(o, [-x, y, z], [x, y, z], [x, -y, z], [-x, -y, z], [0, 0], [1, 0], [1, 1], [0, 1], [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    // walls: kind 1, value = 0 deep in the box .. 1 at the glass, grid = position along the edge
    quad(o, [-x, y, 0], [x, y, 0], [x, y, z], [-x, y, z], [0, e], [1, e], [1, e], [0, e], [[1, 1, 0], [1, 1, 1], [1, 0, 1], [1, 0, 0]]);
    quad(o, [-x, -y, z], [x, -y, z], [x, -y, 0], [-x, -y, 0], [0, 1 - e], [1, 1 - e], [1, 1 - e], [0, 1 - e], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]);
    quad(o, [-x, y, 0], [-x, y, z], [-x, -y, z], [-x, -y, 0], [e, 0], [e, 0], [e, 1], [e, 1], [[1, 1, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1]]);
    quad(o, [x, y, z], [x, y, 0], [x, -y, 0], [x, -y, z], [1 - e, 0], [1 - e, 0], [1 - e, 1], [1 - e, 1], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]);
    boxVerts = o.length / 9;
    if (grid) {                                          // the relief: every vertex sized so it lines up with the photo seen straight on
      var cov = cover(), P = function (i, j) {
        var u = i / (GX - 1), v = j / (GY - 1), g = Math.round((cov[2] + u * cov[0]) * (GX - 1)) + Math.round((cov[3] + v * cov[1]) * (GY - 1)) * GX;
        var zz = zOf(grid[g]), k = (EZ - zz) / (EZ - z);
        return [[(u * 2 - 1) * x * k, (1 - v * 2) * y * k, zz], [u, v], [2, 0, 0]];
      };
      for (var j = 0; j < GY - 1; j++) for (var i = 0; i < GX - 1; i++) {
        var a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
        quad(o, a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1], [a[2], b[2], c[2], d[2]]);
      }
    }
    var f = new Float32Array(o); verts = f.length / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    [["p", 3, 0], ["uv", 2, 3], ["m", 4, 5]].forEach(function (a) {
      var l = gl.getAttribLocation(prog, a[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, a[1], gl.FLOAT, false, 36, a[2] * 4);
    });
  }

  function tex(unit) {
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
      .forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
    return t;
  }
  var tPh = tex(0), tPl = tex(1), imgAspect = 1.75, ready = false, loading = "";
  gl.uniform1i(U.ph, 0); gl.uniform1i(U.pl, 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function still() { ready = false; fig.classList.remove("is-3d"); }
  function load() {                                       // (re)load when tonight's lead dish changes the photo
    var src = img.currentSrc || img.src, plSrc = src.replace(/\.(webp|jpe?g|png)(\?.*)?$/, "-3d.webp");
    if (!img.complete || !img.naturalWidth || plSrc === src || plSrc === loading) return;
    loading = plSrc; still();
    var p = new Image(); p.decoding = "async";
    p.onload = function () {
      if (loading !== plSrc) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tPh); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tPl); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p);
      imgAspect = img.naturalWidth / img.naturalHeight;
      var c2 = document.createElement("canvas"); c2.width = GX; c2.height = GY;      // depth at mesh resolution (the browser averages it down)
      var x2 = c2.getContext("2d"); x2.drawImage(p, 0, p.naturalHeight / 2, p.naturalWidth, p.naturalHeight / 2, 0, 0, GX, GY);
      var px = x2.getImageData(0, 0, GX, GY).data; grid = new Float32Array(GX * GY);
      for (var q = 0; q < grid.length; q++) grid[q] = px[q * 4] / 255;
      for (var pass = 0; pass < 4; pass++) {              // soften cliffs to slopes: a cliff stretches the photo into streaks at a tilt
        var sm = new Float32Array(grid.length);
        for (q = 0; q < grid.length; q++) {
          var qx = q % GX, qy = (q / GX) | 0, sum = 0, n = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var X2 = qx + dx, Y2 = qy + dy;
            if (X2 >= 0 && X2 < GX && Y2 >= 0 && Y2 < GY) { sum += grid[X2 + Y2 * GX]; n++; }
          }
          sm[q] = sum / n;
        }
        grid = sm;
      }
      ready = true; verts = 0; resize(); wake();
    };
    p.onerror = function () { if (loading === plSrc) still(); };   // no layers for this dish: keep the photo
    p.src = plSrc;
  }

  function resize() {
    var r = link.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); gl.viewport(0, 0, cv.width, cv.height);
    var na = r.width / r.height;
    if (Math.abs(na - A) > 1e-3 || !verts) { A = na; build(); }
    var c = cover(); gl.uniform4f(U.cov, c[0], c[1], c[2], c[3]);
    var w = (getComputedStyle(link).backgroundColor.match(/[\d.]+/g) || [40, 36, 32]).map(Number);   // light or dark scheme
    gl.uniform3f(U.W, w[0] / 255, w[1] / 255, w[2] / 255);      // object-fit: cover, same crop as the still photo
  }

  // ---- where the eye is: target in -1..1, eased toward it
  var tx = 0, ty = 0, ex = 0, ey = 0, ez = EZ, tz = EZ, src = "idle", lastInput = 0, raf = 0, visible = true, last = 0;
  function aim(x, y, from) { tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y)); src = from; lastInput = performance.now(); wake(); }

  function frame(now) {
    raf = 0;
    if (!ready || !visible) return;
    var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    var idle = now - lastInput > 2500 && src !== "face";
    if (idle) {                                         // nobody moving: one slow sway in the first seconds shows it is 3D, then still
      var s = now / 1000; tx = now < 7000 ? Math.sin(s * 0.9) * 0.35 : 0; ty = now < 7000 ? Math.sin(s * 0.6 + 1) * 0.18 : 0; tz = EZ;
    }
    var k = 1 - Math.exp(-dt * (src === "face" ? 8 : 6));
    ex += (tx - ex) * k; ey += (ty - ey) * k; ez += (tz - ez) * k;
    var X = ex * A * 0.75, Y = ey * 0.7, n = 0.05, f = 20;
    var l = n * (-A - X) / ez, r = n * (A - X) / ez, b = n * (-1 - Y) / ez, t = n * (1 - Y) / ez;
    gl.uniformMatrix4fv(U.P, false, [2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
    gl.uniform3f(U.E, X, Y, ez);
    gl.uniform2f(U.L, 0.012 + X * 0.004, -0.02 + Y * 0.004);        // the shadow falls away from the light above the glass
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, 0, boxVerts);
    gl.enable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLES, boxVerts, verts - boxVerts);   // the relief hides its own far side
    if (!fig.classList.contains("is-3d")) fig.classList.add("is-3d");
    if (fpsEl) { fpsN++; if (now - fpsT > 1000) { fpsEl.textContent = Math.round(fpsN * 1000 / (now - fpsT)) + " fps"; fpsN = 0; fpsT = now; } }
    if (!idle || now < 7000 || Math.abs(tx - ex) + Math.abs(ty - ey) > 1e-3) wake();   // settled and untouched: stop drawing
  }
  function wake() { if (!raf && ready && visible) raf = requestAnimationFrame(frame); }

  // ---- inputs
  fig.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;               // on a phone the finger scrolls; tilt drives the box
    var r = link.getBoundingClientRect();
    aim(((e.clientX - r.left) / r.width - 0.5) * 2, -((e.clientY - r.top) / r.height - 0.5) * 2, "mouse");
  });
  fig.addEventListener("pointerleave", function () { if (src === "mouse") aim(0, 0, "mouse"); });

  var g0 = null, b0 = null;
  function onTilt(e) {
    if (e.gamma == null || src === "face") return;
    var ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    var gx = e.gamma, by = e.beta;
    if (ang === 90 || ang === -270) { gx = -e.beta; by = e.gamma; } else if (ang === 270 || ang === -90) { gx = e.beta; by = -e.gamma; }
    if (g0 === null) { g0 = gx; b0 = by; }
    g0 += (gx - g0) * 0.015; b0 += (by - b0) * 0.015;    // the resting angle drifts back to centre, so any way of holding it works
    aim(-(gx - g0) / 16, (by - b0) / 16, "tilt");
  }
  var ctl = document.createElement("div"); ctl.className = "h3d"; fig.appendChild(ctl);
  if (/[?&]fps\b/.test(location.search)) window.__h3d = function (x, y) { tx = ex = x; ty = ey = y; src = "tilt"; lastInput = performance.now() + 1e6; wake(); };   // recording hook
  var fpsEl = /[?&]fps\b/.test(location.search) ? ctl.appendChild(document.createElement("output")) : null, fpsN = 0, fpsT = 0;   // ?fps: measure on a real phone
  function btn(label, fn, cls) {
    var b = document.createElement("button"); b.type = "button"; b.className = "h3d__b" + (cls ? " " + cls : ""); b.textContent = label;
    b.addEventListener("click", fn); ctl.appendChild(b); return b;
  }
  var tiltBtn = null, tilted = false;
  addEventListener("deviceorientation", function (e) { if (e.gamma != null) { tilted = true; if (tiltBtn) { tiltBtn.remove(); tiltBtn = null; } } onTilt(e); });
  setTimeout(function () {                                // iPhone sends nothing until asked, and asking needs a tap
    if (tilted || !window.DeviceOrientationEvent || typeof DeviceOrientationEvent.requestPermission !== "function" || !("ontouchstart" in window)) return;
    tiltBtn = btn("Tap for 3D", function () {
      DeviceOrientationEvent.requestPermission().then(function (s) {
        if (s !== "granted") tiltBtn.textContent = "Tilt is off in Settings";
      }).catch(function () { tiltBtn.textContent = "Tilt not available"; });
    });
    ctl.insertBefore(tiltBtn, ctl.firstChild);
  }, 1200);

  // ---- front camera, only when tapped. MediaPipe face detector on this device; the picture never leaves it.
  var camBtn = null, cam = null;
  var FACE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
    '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="11" r="3.2"/><path d="M7.5 17.5c1-1.8 2.6-2.7 4.5-2.7s3.5.9 4.5 2.7"/></svg>';
  var CAM_LABEL = "Follow my face with the front camera. The picture stays on this phone and is never uploaded.";
  function camIdle(text) { camBtn.innerHTML = text ? text : FACE; camBtn.classList.toggle("h3d__b--icon", !text); camBtn.setAttribute("aria-label", text || CAM_LABEL); camBtn.title = CAM_LABEL; }
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) { camBtn = btn("", function () { cam ? camStop() : camStart(); }); camIdle(); }
  function camStop() {
    if (!cam) return;
    cam.stream.getTracks().forEach(function (t) { t.stop(); });
    if (cam.det) cam.det.close();
    cam = null; src = "idle"; tz = EZ; camIdle(); camBtn.classList.remove("is-on");
  }
  function camStart() {
    camIdle("Starting camera…"); camBtn.disabled = true;
    var V = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
    var c = { stream: null, det: null, video: document.createElement("video") }; cam = c;
    c.video.muted = true; c.video.playsInline = true;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 320, height: 240 }, audio: false }).then(function (s) {
      c.stream = s; c.video.srcObject = s; return c.video.play();
    }).then(function () { return import(V + "/vision_bundle.mjs"); }).then(function (mp) {
      return mp.FilesetResolver.forVisionTasks(V + "/wasm").then(function (fs) {
        return mp.FaceDetector.createFromOptions(fs, { runningMode: "VIDEO", baseOptions: { delegate: "GPU",
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite" } });
      });
    }).then(function (det) {
      if (cam !== c) { det.close(); return; }
      c.det = det; camBtn.disabled = false; camIdle("Stop camera"); camBtn.classList.add("is-on");
      var w0 = 0, lt = -1;
      (function track() {
        if (cam !== c) return;
        if (visible && c.video.currentTime !== lt) {
          lt = c.video.currentTime;
          var d = det.detectForVideo(c.video, performance.now()).detections[0];
          if (d) {
            var bb = d.boundingBox, vw = c.video.videoWidth, vh = c.video.videoHeight;
            var cx = (bb.originX + bb.width / 2) / vw, cy = (bb.originY + bb.height / 2) / vh, w = bb.width / vw;
            if (!w0) w0 = w;
            tz = EZ * Math.max(0.6, Math.min(1.6, w0 / w));   // closer face, closer eye
            aim((0.5 - cx) * 2.6, (0.5 - cy) * 2.6, "face");
          }
        }
        requestAnimationFrame(track);
      })();
    }).catch(function () {
      camStop(); camBtn.disabled = false; camIdle("Camera not available");
      setTimeout(function () { if (!cam) camIdle(); }, 3000);
    });
  }

  // ---- lifecycle: draw only while the hero is on screen and the tab is open
  if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; wake(); }).observe(link);
  document.addEventListener("visibilitychange", function () { if (document.hidden) camStop(); });
  cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); still(); });
  cv.className = "h3d__cv"; cv.setAttribute("aria-hidden", "true"); link.appendChild(cv);
  addEventListener("resize", resize);
  img.addEventListener("load", load);
  var go = function () { resize(); load(); };
  if (document.readyState === "complete") setTimeout(go, 0); else addEventListener("load", function () { setTimeout(go, 0); });
})();
