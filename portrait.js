'use strict';
/* Symbol rendering engine (shared with the eyes feature) + Symbol Portrait */
OW.symbols = (() => {
  const CHARS = " .'`:-,;~^=+*<>\\/|()?!{}[]7&$%#@";
  const FONT = s => `700 ${s}px "Courier New", Courier, monospace`;
  let ramp;
  /* Measure how much ink each symbol really has, then order light -> dense */
  function getRamp() {
    if (ramp) return ramp;
    const prefer = [' ', '.', "'", ':', '-', '~', '^', '=', '+', '*', '?', '&', '$', '%', '#', '@'];
    const c = OW.canvas(40, 56), x = c.getContext('2d', { willReadFrequently: true });
    x.font = FONT(48); x.textAlign = 'center'; x.textBaseline = 'middle';
    const list = prefer.map(ch => {
      x.clearRect(0, 0, 40, 56); x.fillText(ch, 20, 28);
      const d = x.getImageData(0, 0, 40, 56).data; let s = 0;
      for (let i = 3; i < d.length; i += 4) s += d[i];
      return { ch, ink: s / 255 / (40 * 56) };
    }).sort((a, b) => a.ink - b.ink);
    const max = list[list.length - 1].ink;
    list.forEach(g => g.ink /= max);
    return (ramp = list);
  }

  /* grayscale (0..1) of a source region, resampled to cols x rows */
  function sample(source, cols, rows, sx = 0, sy = 0, sw = source.width, sh = source.height) {
    /* halve in steps so fine detail averages cleanly */
    let cur = OW.canvas(sw, sh); cur.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, cur.width, cur.height);
    while (cur.width > cols * 4) { const n = OW.canvas(cur.width / 2, cur.height / 2); n.getContext('2d').drawImage(cur, 0, 0, n.width, n.height); cur = n; }
    const c = OW.canvas(cols, rows), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, cols, rows);
    const d = x.getImageData(0, 0, cols, rows).data, g = new Float32Array(cols * rows);
    for (let i = 0; i < g.length; i++) g[i] = (.2126 * d[i * 4] + .7152 * d[i * 4 + 1] + .0722 * d[i * 4 + 2]) / 255;
    return g;
  }

  function blurBox(g, w, h, r) {
    const t = new Float32Array(g.length), o = new Float32Array(g.length);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += g[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += g[y * w + Math.min(w - 1, x + r + 1)] - g[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) { o[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return o;
  }

  /* levels stretch -> local detail boost -> contrast. Returns { tone, lo, hi } */
  function enhance(g, w, h, contrast, levels) {
    if (!levels) {
      const s = Float32Array.from(g).sort();
      let lo = s[(s.length * .01) | 0], hi = s[(s.length * .99) | 0];
      if (hi - lo < .12) { lo = Math.max(0, lo - .06); hi = lo + .12; }
      levels = { lo, hi };
    }
    const { lo, hi } = levels;
    const n = g.map(v => Math.min(1, Math.max(0, (v - lo) / (hi - lo))));
    const wide = blurBox(n, w, h, Math.max(2, Math.round(w / 24))), fine = blurBox(n, w, h, 1);
    const tone = n.map((v, i) => {
      let t = v + (v - wide[i]) * .55 + (v - fine[i]) * .9;
      t = (t - .5) * contrast + .5;
      return Math.min(1, Math.max(0, t));
    });
    return { tone, levels };
  }

  /* Draw the tone grid as symbols. Strong edges use direction strokes to keep features crisp. */
  function draw(ctx, tone, cols, rows, o) {
    const list = getRamp(), { cw, ch } = o;
    ctx.font = FONT(ch * o.scale); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = o.ink || '#000';
    const at = (x, y) => tone[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let dark = 1 - at(x, y);
      if (o.mask) dark *= o.mask[y * cols + x];
      const gx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const gy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      let ch1 = null;
      if (Math.hypot(gx, gy) > 1.7 && dark > .22 && dark < .7 && (!o.mask || o.mask[y * cols + x] > .7)) {
        const a = (Math.atan2(gy, gx) * 180 / Math.PI + 180) % 180;
        ch1 = a < 22.5 || a >= 157.5 ? '|' : a < 67.5 ? '/' : a < 112.5 ? '=' : '\\';
      } else {
        const want = Math.pow(dark, 1.15);
        let best = 0;
        for (let i = 1; i < list.length; i++) if (Math.abs(list[i].ink - want) < Math.abs(list[best].ink - want)) best = i;
        ch1 = list[best].ch;
      }
      if (ch1 === ' ') continue;
      const px = (x + .5) * cw, py = (y + .5) * ch;
      ctx.fillText(ch1, px, py);
      if (dark > .82) ctx.fillText(ch1, px + cw * .18, py);   /* deepen the shadows */
    }
  }
  return { sample, enhance, draw, blurBox };
})();

/* ---------- Symbol Portrait: white symbols on black, drag to turn in 3D ---------- */
(() => {
  const COLS = 180, RATIO = .62, BG = '#03060f', INK = [232, 236, 244];
  const CHARS = ' .:-=+ixcoazkhbdOQ0%B8#@';
  const FONT = s => `700 ${s}px "Courier New", Courier, monospace`;
  const cv = $('#pCanvas');
  let photo = null, data = null, glr = null, job = 0;
  let yaw = 0, pitch = 0, vy = 0, vp = 0, drag = null, raf = 0;

  /* symbols ordered by how much ink they have */
  let ramp;
  function getRamp() {
    if (ramp) return ramp;
    const c = OW.canvas(40, 56), x = c.getContext('2d', { willReadFrequently: true });
    x.font = FONT(48); x.textAlign = 'center'; x.textBaseline = 'middle';
    return (ramp = [...CHARS.slice(1)].map(ch => {
      x.clearRect(0, 0, 40, 56); x.fillText(ch, 20, 28);
      const d = x.getImageData(0, 0, 40, 56).data; let ink = 0;
      for (let i = 3; i < d.length; i += 4) ink += d[i];
      return { ch, ink };
    }).sort((a, b) => a.ink - b.ink).map(g => g.ch));
  }

  function build() {
    const rows = Math.max(1, Math.round(photo.height / photo.width * COLS * RATIO));
    const g = OW.symbols.sample(photo, COLS, rows);
    const { tone } = OW.symbols.enhance(g, COLS, rows, 1.2);
    const list = getRamp(), n = COLS * rows;
    const glyph = new Uint8Array(n), alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = Math.pow(tone[i], 1.25);
      glyph[i] = Math.round(v * (list.length - 1));
      alpha[i] = .2 + .8 * v;
    }
    const height = rows / RATIO / COLS;              /* picture height when its width is 1 */
    /* first depth estimate: a rounded centre with brighter areas slightly raised */
    const soft = OW.symbols.blurBox(tone, COLS, rows, 4), depth = new Float32Array(n);
    for (let r = 0; r < rows; r++) for (let q = 0; q < COLS; q++) {
      const i = r * COLS + q, dx = (q / COLS - .5) / .4, dy = (r / rows - .48) / .46;
      depth[i] = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy)) * .2 + soft[i] * .07;
    }
    return { rows, n, glyph, alpha, depth, height };
  }

  /* if a face is found, shape the depth from its real landmarks */
  async function faceDepth(d, mine) {
    try {
      const model = await OW.landmarker();
      if (mine !== job) return;
      const face = model.detect(photo).faceLandmarks?.[0];
      if (!face) return;
      const H = d.height;
      const pts = face.map(p => [p.x, p.y * H, -p.z]);
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const fw = Math.max(...xs) - Math.min(...xs), fh = Math.max(...ys) - Math.min(...ys);
      const cx = Math.min(...xs) + fw / 2, cy = Math.min(...ys) + fh / 2;
      const outline = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
      const rim = outline.reduce((s, i) => s + pts[i][2], 0) / outline.length;
      const sigma = 2 * (fw * .045) ** 2, depth = new Float32Array(d.n);
      for (let r = 0; r < d.rows; r++) for (let q = 0; q < COLS; q++) {
        const i = r * COLS + q, x = (q + .5) / COLS, y = (r + .5) / d.rows * H;
        const head = Math.hypot((x - cx) / (fw * .85), (y - cy) / (fh * .8));
        let z = Math.sqrt(Math.max(0, 1 - head * head)) * fw * .3;
        const e = Math.hypot((x - cx) / (fw * .55), (y - cy) / (fh * .55));
        const m = Math.min(1, Math.max(0, (1.05 - e) / .35));
        if (m > 0) {
          let s = 0, w = 0;
          for (const p of pts) {
            const k = Math.exp(-((p[0] - x) ** 2 + (p[1] - y) ** 2) / sigma);
            s += k * p[2]; w += k;
          }
          if (w > 1e-6) z += ((Math.max(0, s / w - rim) * 1.1 + fw * .2) - z) * m;
        }
        depth[i] = z;
      }
      if (mine !== job) return;
      d.depth = depth; glr?.setData(d); paint();
    } catch (e) { console.warn('Using the simple depth estimate.', e); }
  }

  /* flat drawing, used for the JPG and when WebGL is unavailable */
  function flat(width) {
    const list = getRamp(), cw = width / COLS, ch = cw / RATIO;
    const c = OW.canvas(width, data.rows * ch), x = c.getContext('2d');
    x.fillStyle = BG; x.fillRect(0, 0, c.width, c.height);
    x.font = FONT(ch * 1.15); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = `rgb(${INK})`;
    for (let i = 0; i < data.n; i++) {
      x.globalAlpha = data.alpha[i];
      x.fillText(list[data.glyph[i]], (i % COLS + .5) * cw, ((i / COLS | 0) + .5) * ch);
    }
    return c;
  }

  /* WebGL draws one textured point per symbol, fast enough to turn smoothly on phones */
  function makeGL() {
    const gl = cv.getContext('webgl', { alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
      attribute vec3 pos; attribute vec2 look; uniform vec2 turn; uniform float aspect, size, mid;
      varying vec2 v;
      void main() {
        float z0 = pos.z - mid;
        float cy = cos(turn.x), sy = sin(turn.x), cp = cos(turn.y), sp = sin(turn.y);
        vec3 a = vec3(pos.x * cy + z0 * sy, pos.y, z0 * cy - pos.x * sy);
        vec3 b = vec3(a.x, a.y * cp - a.z * sp, a.y * sp + a.z * cp);
        float persp = 1.8 / (1.8 - (b.z - z0));
        float zoom = 1.0 - 0.09 * (abs(turn.x) + abs(turn.y));
        gl_Position = vec4(b.x * persp * zoom * 2.0, b.y * persp * zoom * 2.0 / aspect, 0.0, 1.0);
        gl_PointSize = size * persp * zoom;
        v = look;
      }`));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
      precision mediump float; uniform sampler2D atlas; uniform vec3 ink; varying vec2 v;
      void main() {
        float g = floor(v.x + 0.5);
        vec2 cell = vec2(mod(g, 8.0), floor(g / 8.0));
        float a = texture2D(atlas, (cell + gl_PointCoord) / 8.0).a;
        gl_FragColor = vec4(ink, a * v.y);
      }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const atlas = OW.canvas(512, 512), x = atlas.getContext('2d');
    x.font = FONT(58); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    getRamp().forEach((ch, i) => x.fillText(ch, (i % 8) * 64 + 32, (i / 8 | 0) * 64 + 32));
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const pos = gl.getAttribLocation(prog, 'pos'), look = gl.getAttribLocation(prog, 'look');
    gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(look); gl.vertexAttribPointer(look, 2, gl.FLOAT, false, 20, 12);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const u = n => gl.getUniformLocation(prog, n);
    let count = 0;
    return {
      setData(d) {
        const a = new Float32Array(d.n * 5);
        let mid = 0;
        for (let i = 0; i < d.n; i++) {
          a.set([(i % COLS + .5) / COLS - .5, d.height / 2 - ((i / COLS | 0) + .5) / d.rows * d.height, d.depth[i], d.glyph[i], d.alpha[i]], i * 5);
          mid += d.depth[i] / d.n;
        }
        gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
        count = d.n;
        gl.uniform1f(u('mid'), mid);
        gl.uniform1f(u('aspect'), d.height);
        gl.uniform1f(u('size'), cv.width / COLS / RATIO * 1.15 * 64 / 58);
        gl.uniform3f(u('ink'), INK[0] / 255, INK[1] / 255, INK[2] / 255);
      },
      draw() {
        gl.viewport(0, 0, cv.width, cv.height);
        gl.clearColor(3 / 255, 6 / 255, 15 / 255, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u('turn'), yaw, pitch);
        gl.drawArrays(gl.POINTS, 0, count);
      }
    };
  }

  function paint() {
    if (!data) return;
    if (glr) glr.draw();
    else cv.getContext('2d').drawImage(flat(cv.width), 0, 0);
  }

  /* ---------- turning ---------- */
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));
  function settle() {
    cancelAnimationFrame(raf);
    if (OW.reduced()) { yaw = pitch = vy = vp = 0; return paint(); }
    let last = performance.now();
    const step = now => {
      let dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
      for (; dt > 0; dt -= .008) {
        const h = Math.min(dt, .008);
        vy += (-60 * yaw - 11 * vy) * h; yaw += vy * h;
        vp += (-60 * pitch - 11 * vp) * h; pitch += vp * h;
      }
      if (Math.abs(yaw) + Math.abs(pitch) + Math.abs(vy) + Math.abs(vp) < .004) { yaw = pitch = vy = vp = 0; return paint(); }
      paint(); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  cv.addEventListener('pointerdown', e => {
    if (!glr) return;
    cancelAnimationFrame(raf); vy = vp = 0;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const w = cv.clientWidth || 1;
    yaw = clamp(drag.yaw + (e.clientX - drag.x) / w * 2.2, .85);
    pitch = clamp(drag.pitch + (e.clientY - drag.y) / w * 1.8, .55);
    paint();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, () => { if (drag) { drag = null; settle(); } }));
  const ARROWS = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] };
  cv.addEventListener('keydown', e => {
    const a = ARROWS[e.key]; if (!a || !glr) return;
    e.preventDefault(); cancelAnimationFrame(raf);
    yaw = clamp(yaw + a[0], .85); pitch = clamp(pitch + a[1], .55); paint();
  });
  cv.addEventListener('keyup', e => { if (ARROWS[e.key]) settle(); });

  /* ---------- upload and download ---------- */
  OW.dropZone($('#pDrop'), $('#pFile'), async file => {
    $('#pMsg').textContent = 'Reading your photo…';
    try {
      const next = await OW.loadPhoto(file);
      const mine = ++job;
      photo = next; yaw = pitch = vy = vp = 0; cancelAnimationFrame(raf);
      $('#pDrop').hidden = true; $('#pWork').hidden = false; $('#pMsg').textContent = '';
      data = build();
      cv.width = 1400; cv.height = Math.round(1400 * data.height);
      if (!glr) glr = makeGL();
      if (!glr) $('#pHint').textContent = '3D turning is not available in this browser.';
      glr?.setData(data);
      paint();
      if (glr) faceDepth(data, mine);
    } catch (e) { $('#pMsg').textContent = e.message; }
  });
  $('#pNew').addEventListener('click', () => $('#pFile').click());
  $('#pDownload').addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true;
    await new Promise(r => setTimeout(r, 30));
    let w = 3200;
    if (w * w * data.height > 15e6) w = Math.sqrt(15e6 / data.height);   /* safe size for phones */
    try { await OW.saveJpg(flat(Math.round(w)), 'obsession-symbol-portrait.jpg'); }
    catch { $('#pMsg').textContent = 'Your browser could not export the image.'; }
    b.disabled = false;
  });
})();
