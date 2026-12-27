'use strict';
/* Living Symbol Eyes: MediaPipe Face Landmarker, analysis, and eyelid-following blinks */
(() => {
  const VERSION = '0.10.14';
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

  /* MediaPipe mesh indices. A = the eye on the left of the picture, B = on the right. */
  const EYES = [
    { name: 'Eye on the left of the photo',
      upper: [33, 246, 161, 160, 159, 158, 157, 173, 133], lower: [33, 7, 163, 144, 145, 153, 154, 155, 133],
      crease: [247, 30, 29, 27, 28, 56, 190], browTop: [70, 63, 105, 66, 107], browLow: [46, 53, 52, 65, 55] },
    { name: 'Eye on the right of the photo',
      upper: [362, 398, 384, 385, 386, 387, 388, 466, 263], lower: [362, 382, 381, 380, 374, 373, 390, 249, 263],
      crease: [414, 286, 258, 257, 259, 260, 467], browTop: [336, 296, 334, 293, 300], browLow: [285, 295, 282, 283, 276] }
  ];
  const IRIS = [[468, 469, 470, 471, 472], [473, 474, 475, 476, 477]];
  const PAPER = '#fdf8f0', INK = '#24090f', ASPECT = .62;

  let landmarker = null, state = null, raf = 0, job = 0;
  const art = $('#eArt'), actx = art.getContext('2d', { willReadFrequently: true });
  const say = t => { $('#eMsg').textContent = t; };

  async function getLandmarker() {
    if (landmarker) return landmarker;
    const vision = await import(`${CDN}/vision_bundle.mjs`);
    const files = await vision.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const opts = delegate => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'IMAGE', numFaces: 5 });
    try { landmarker = await vision.FaceLandmarker.createFromOptions(files, opts('CPU')); }
    catch (e) { landmarker = await vision.FaceLandmarker.createFromOptions(files, opts('GPU')); }
    return landmarker;
  }

  OW.landmarker = getLandmarker;

  /* ---------- geometry ---------- */
  const mean = pts => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /* smooth curve v(u) through local points (Catmull-Rom on v, sorted by u) */
  function curve(pts) {
    const p = pts.slice().sort((a, b) => a[0] - b[0]);
    return u => {
      if (u <= p[0][0]) return p[0][1];
      if (u >= p[p.length - 1][0]) return p[p.length - 1][1];
      let i = 0; while (u > p[i + 1][0]) i++;
      const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
      const h = p2[0] - p1[0] || 1, t = (u - p1[0]) / h, t2 = t * t, t3 = t2 * t;
      const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * h, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * h;
      return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
    };
  }

  /* local frame for one eye: u along the corners, v downwards */
  function eyeGeometry(P, def) {
    const get = ids => ids.map(i => P[i]);
    const up = get(def.upper), lo = get(def.lower);
    const a = up[0], b = up[up.length - 1];
    const left = a[0] < b[0] ? a : b, right = a[0] < b[0] ? b : a;
    const width = dist(left, right);
    const ex = [(right[0] - left[0]) / width, (right[1] - left[1]) / width], ey = [-ex[1], ex[0]];
    const local = p => [(p[0] - left[0]) * ex[0] + (p[1] - left[1]) * ex[1], (p[0] - left[0]) * ey[0] + (p[1] - left[1]) * ey[1]];
    const upper = curve(up.map(local)), lower = curve(lo.map(local));
    const all = [...up, ...lo];
    let open = 0; for (let i = 1; i < 20; i++) open = Math.max(open, lower(width * i / 20) - upper(width * i / 20));
    const mid = local(mean([P[def.upper[4]]]))[1];
    const browLowV = local(mean(get(def.browLow)))[1];
    const gap = Math.max(open * .9, mid - browLowV);       /* lid to brow */
    return { def, left, right, width, ex, ey, local, upper, lower, open, gap, centre: mean(all), up, lo };
  }

  /* Move the upper lid down its own curve by t (0 open, 1 meets the lower lid).
     Skin above stretches, the lash line travels with the lid, the eyeball is covered, never squashed. */
  function blinkWarp(src, W, H, eyes, t) {
    if (t <= 0) return src;
    const out = new Float32Array(src);
    const at = (x, y) => {
      x = Math.max(0, Math.min(W - 1.001, x)); y = Math.max(0, Math.min(H - 1.001, y));
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * W + x0;
      return (src[i] * (1 - fx) + src[i + 1] * fx) * (1 - fy) + (src[i + W] * (1 - fx) + src[i + W + 1] * fx) * fy;
    };
    for (const g of eyes) {
      const skin = g.gap * .62, band = Math.max(1.5, g.open * .2);
      const reach = g.width * 1.3 + g.gap;
      const x0 = Math.max(0, (g.centre[0] - reach) | 0), x1 = Math.min(W - 1, (g.centre[0] + reach) | 0);
      const y0 = Math.max(0, (g.centre[1] - reach) | 0), y1 = Math.min(H - 1, (g.centre[1] + reach) | 0);
      const margin = g.width * .05;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x - g.left[0], dy = y - g.left[1];
        const u = dx * g.ex[0] + dy * g.ex[1], v = dx * g.ey[0] + dy * g.ey[1];
        if (u < -margin || u > g.width + margin) continue;
        /* a touch beyond the lower landmarks, so no sliver of eyeball is left when closed */
        const U = g.upper(u), L = g.lower(u) + lidPad(g, u), d = t * Math.max(0, L - U);
        if (d < .05) continue;
        const A = U - skin, edge = U + d, under = Math.max(1, g.open * .05);
        if (v <= A || v >= edge + under) continue;
        let sv;
        if (v < edge - band) sv = A + (v - A) * (U - band - A) / Math.max(1e-3, edge - band - A);
        else sv = v - d;
        out[y * W + x] = at(g.left[0] + u * g.ex[0] + sv * g.ey[0], g.left[1] + u * g.ex[1] + sv * g.ey[1]);
      }
    }
    return out;
  }

  /* ---------- pixels ---------- */
  function sharpen(canvas, amount, contrast) {
    const x = canvas.getContext('2d'), { width: w, height: h } = canvas;
    const img = x.getImageData(0, 0, w, h), d = img.data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < lum.length; i++) lum[i] = .2126 * d[i * 4] + .7152 * d[i * 4 + 1] + .0722 * d[i * 4 + 2];
    const soft = OW.symbols.blurBox(lum, w, h, Math.max(1, Math.round(w / 500)));
    const sorted = Float32Array.from(lum).sort();
    const lo = sorted[(sorted.length * .005) | 0], hi = Math.max(lo + 60, sorted[(sorted.length * .995) | 0]);
    for (let i = 0; i < lum.length; i++) {
      const boost = (lum[i] - soft[i]) * amount;
      for (let k = 0; k < 3; k++) {
        let v = (d[i * 4 + k] - lo) * 255 / (hi - lo) + boost;
        d[i * 4 + k] = (v - 128) * contrast + 128;
      }
    }
    x.putImageData(img, 0, 0);
  }
  function crop(src, x, y, w, h, outW) {
    const c = OW.canvas(outW, outW * h / w), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#888'; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  }
  const lumaOf = c => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, g = new Float32Array(c.width * c.height);
    for (let i = 0; i < g.length; i++) g[i] = .2126 * d[i * 4] + .7152 * d[i * 4 + 1] + .0722 * d[i * 4 + 2];
    return g;
  };
  /* sharpness = variance of the Laplacian, on an eye resized to a fixed width */
  function sharpness(photo, g) {
    const c = crop(photo, g.centre[0] - g.width * .75, g.centre[1] - g.width * .5, g.width * 1.5, g.width, 180);
    const l = lumaOf(c), w = c.width, h = c.height; let s = 0, s2 = 0, n = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, v = 4 * l[i] - l[i - 1] - l[i + 1] - l[i - w] - l[i + w];
      s += v; s2 += v * v; n++;
    }
    const sorted = Float32Array.from(l).sort(), range = Math.max(30, sorted[(l.length * .98) | 0] - sorted[(l.length * .02) | 0]);
    return (s2 / n - (s / n) ** 2) * (150 / range) ** 2;
  }

  /* ---------- the symbol artwork ---------- */
  function buildArtwork(photo, P, geos) {
    /* rotate so the eyes are level in the artwork */
    const c0 = geos[0].centre, c1 = geos[1].centre;
    const angle = Math.atan2(c1[1] - c0[1], c1[0] - c0[0]);
    const mid = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];
    const cos = Math.cos(-angle), sin = Math.sin(-angle);
    const rot = p => [(p[0] - mid[0]) * cos - (p[1] - mid[1]) * sin, (p[0] - mid[0]) * sin + (p[1] - mid[1]) * cos];
    const pts = [];
    geos.forEach(g => [...g.def.upper, ...g.def.lower, ...g.def.browTop, ...g.def.browLow].forEach(i => pts.push(rot(P[i]))));
    const ew = (geos[0].width + geos[1].width) / 2;
    const minX = Math.min(...pts.map(p => p[0])) - ew * .3, maxX = Math.max(...pts.map(p => p[0])) + ew * .3;
    const minY = Math.min(...pts.map(p => p[1])) - ew * .28, maxY = Math.max(...pts.map(p => p[1])) + ew * .36;
    const W = 900, k = W / (maxX - minX), H = Math.round((maxY - minY) * k);
    const c = OW.canvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#ccc'; x.fillRect(0, 0, W, H);
    x.scale(k, k); x.translate(-minX, -minY); x.rotate(-angle); x.translate(-mid[0], -mid[1]);
    x.imageSmoothingQuality = 'high'; x.drawImage(photo, 0, 0);
    const toArt = p => { const r = rot(p); return [(r[0] - minX) * k, (r[1] - minY) * k]; };
    const Q = P.map(toArt);
    const eyes = EYES.map(def => eyeGeometry(Q, def));

    const cols = 210, cw = 8, ch = cw / ASPECT;
    const rows = Math.round(H / W * cols * ASPECT);
    /* soft oval around each eye and brow, so only the eye region is drawn */
    const mask = new Float32Array(cols * rows);
    const ovals = eyes.map(g => {
      const brow = mean(g.def.browTop.map(i => Q[i]));
      const top = brow[1] - g.width * .17, bottom = g.centre[1] + g.width * .48;
      return { x: g.centre[0], y: (top + bottom) / 2, rx: g.width * .86, ry: (bottom - top) / 2 * 1.08 };
    });
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const px = (q + .5) / cols * W, py = (r + .5) / rows * H;
      let m = 0;
      for (const o of ovals) {
        const d = Math.pow(Math.abs((px - o.x) / o.rx), 2.4) + Math.pow(Math.abs((py - o.y) / o.ry), 2.4);
        m = Math.max(m, Math.min(1, Math.max(0, (1.18 - d) / .45)));
      }
      mask[r * cols + q] = m;
    }
    const lum = lumaOf(c).map(v => v / 255);
    const artwork = { W, H, lum, eyes, cols, rows, mask, outW: cols * cw, outH: Math.round(rows * ch), cw, ch };

    /* fix the tone levels from the open eyes so blinking frames never flicker */
    const inside = [];
    const grid = gridFrom(lum, artwork);
    grid.forEach((v, i) => { if (mask[i] > .8) inside.push(v); });
    inside.sort((a, b) => a - b);
    const lo = inside[(inside.length * .015) | 0], hi = inside[(inside.length * .93) | 0];
    artwork.levels = { lo, hi: Math.max(lo + .15, hi) };
    /* separate levels for each open eyeball, so the white, iris and glints stay distinct */
    artwork.ball = eyes.map(g => {
      const v = [];
      eachBetween(artwork, g, U => U, (U, L) => L, i => v.push(grid[i]));
      v.sort((a, b) => a - b);
      const low = v[(v.length * .08) | 0] || 0, high = v[(v.length * .93) | 0] || 1;
      return { lo: low, hi: Math.max(low + .12, high) };
    });
    /* how light each lid's own skin is: used for the lid as it comes down */
    artwork.lid = eyes.map(g => {
      const v = [];
      eachBetween(artwork, g, U => U - g.gap * .5, U => U - g.open * .1, i => v.push(grid[i]));
      v.sort((a, b) => a - b);
      const mid = v.length ? v[(v.length * .7) | 0] : .6;
      const n = Math.min(1, Math.max(0, (mid - artwork.levels.lo) / (artwork.levels.hi - artwork.levels.lo)));
      return Math.min(.86, Math.max(.66, Math.pow(n, .6)));
    });
    return artwork;
  }
  /* call fn for every symbol cell of one eye lying between two curves (in the eye's own axes) */
  function eachBetween(a, g, from, to, fn) {
    for (let r = 0; r < a.rows; r++) for (let q = 0; q < a.cols; q++) {
      const dx = (q + .5) / a.cols * a.W - g.left[0], dy = (r + .5) / a.rows * a.H - g.left[1];
      const u = dx * g.ex[0] + dy * g.ex[1], v = dx * g.ey[0] + dy * g.ey[1];
      if (u < 0 || u > g.width) continue;
      const U = g.upper(u), L = g.lower(u);
      if (v > from(U, L, u) && v < to(U, L, u)) fn(r * a.cols + q);
    }
  }
  const lidPad = (g, u) => g.open * .14 * Math.sin(Math.PI * Math.max(0, Math.min(1, u / g.width)));
  const lidEdge = (g, t, U, L, u) => U + t * Math.max(0, L + lidPad(g, u) - U);
  function gridFrom(lum, a) {
    const c = OW.canvas(a.W, a.H), x = c.getContext('2d');
    const img = x.createImageData(a.W, a.H);
    for (let i = 0; i < lum.length; i++) { const v = lum[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0);
    return OW.symbols.sample(c, a.cols, a.rows);
  }
  /* render one frame at blink amount t into ctx, scale s */
  function paint(ctx, a, t, s) {
    const lum = blinkWarp(a.lum, a.W, a.H, a.eyes, t);
    const grid = gridFrom(lum, a);
    const { tone } = OW.symbols.enhance(grid, a.cols, a.rows, 1.3, a.levels);
    for (let i = 0; i < tone.length; i++) tone[i] = Math.pow(tone[i], .6);   /* airy skin, so the eyes stand out */
    a.eyes.forEach((g, n) => {
      const { lo, hi } = a.ball[n];
      eachBetween(a, g, (U, L, u) => lidEdge(g, t, U, L, u), (U, L) => L,
        i => { tone[i] = Math.pow(Math.min(1, Math.max(0, (grid[i] - lo) / (hi - lo))), 1.1); });
      if (t > 0) eachBetween(a, g, U => U - g.open * .25, (U, L, u) => lidEdge(g, t, U, L, u),
        i => { tone[i] += (a.lid[n] - tone[i]) * .8 * Math.min(1, t * 1.6); });
    });
    /* trace the lid margins (from the landmarks) so the eye shape and blink read clearly */
    for (const g of a.eyes) {
      for (let i = 0; i <= 90; i++) {
        const u = g.width * i / 90, U = g.upper(u), L = g.lower(u);
        for (const [v, strength] of [[lidEdge(g, t, U, L, u), .95], [L + (t > .9 ? lidPad(g, u) : 0), .55]]) {
          const px = g.left[0] + u * g.ex[0] + v * g.ey[0], py = g.left[1] + u * g.ex[1] + v * g.ey[1];
          const q = Math.floor(px / a.W * a.cols), r = Math.floor(py / a.H * a.rows);
          if (q >= 0 && r >= 0 && q < a.cols && r < a.rows) tone[r * a.cols + q] = Math.min(tone[r * a.cols + q], 1 - strength);
        }
      }
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(s, s);
    OW.symbols.draw(ctx, tone, a.cols, a.rows, { cw: a.cw, ch: a.outH / a.rows, scale: 1.2, ink: INK, mask: a.mask });
    ctx.restore();
  }

  /* ---------- blinking animation ---------- */
  const CLOSE = 100, HOLD = 60, OPEN = 180;
  const ease = x => x < .5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  function animate(now) {
    raf = requestAnimationFrame(animate);
    if (!state || OW.view !== 'eyes') return;
    if (!state.start && now > state.next && !OW.reduced()) state.start = now;
    let t = 0;
    if (state.start) {
      const e = now - state.start;
      if (e < CLOSE) t = ease(e / CLOSE);
      else if (e < CLOSE + HOLD) t = 1;
      else if (e < CLOSE + HOLD + OPEN) t = 1 - ease((e - CLOSE - HOLD) / OPEN);
      else { state.start = 0; state.next = now + (Math.random() < .15 ? 160 : 1800 + Math.random() * 3200); }
    }
    const q = Math.round(t * 12) / 12;           /* cache frames for smooth playback on phones */
    if (q === state.shown) return;
    state.shown = q;
    let f = state.cache.get(q);
    if (!f) { f = OW.canvas(art.width, art.height); paint(f.getContext('2d'), state.a, q, 1); state.cache.set(q, f); }
    actx.drawImage(f, 0, 0);
  }

  /* ---------- analysis ---------- */
  function irisStats(photo, P, g) {
    const set = IRIS.reduce((best, s) => dist(P[s[0]], g.centre) < dist(P[best[0]], g.centre) ? s : best);
    const c = P[set[0]], r = (dist(c, P[set[1]]) + dist(c, P[set[2]]) + dist(c, P[set[3]]) + dist(c, P[set[4]])) / 4;
    const size = 120, box = crop(photo, c[0] - r * 1.2, c[1] - r * 1.2, r * 2.4, r * 2.4, size);
    const d = box.getContext('2d').getImageData(0, 0, size, size).data, scale = size / (r * 2.4);
    const visible = (i, j) => {
      const p = [c[0] - r * 1.2 + i / scale, c[1] - r * 1.2 + j / scale], l = g.local(p);
      return l[1] > g.upper(l[0]) && l[1] < g.lower(l[0]);
    };
    const ring = [], core = [], all = [];
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const q = Math.hypot(i - 60, j - 60) / (r * scale);
      if (q > .92 || !visible(i, j)) continue;
      const k = (j * size + i) * 4, px = [d[k], d[k + 1], d[k + 2], .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2], i, j];
      all.push(px); if (q < .28) core.push(px[3]); else if (q > .5) ring.push(px);
    }
    ring.sort((a, b) => a[3] - b[3]);
    const midRing = ring.slice((ring.length * .2) | 0, (ring.length * .75) | 0);
    const rgb = [0, 1, 2].map(k => Math.round(midRing.reduce((s, p) => s + p[k], 0) / (midRing.length || 1)));
    const ringL = midRing.reduce((s, p) => s + p[3], 0) / (midRing.length || 1);
    core.sort((a, b) => a - b);
    const coreL = core.length ? core[core.length >> 1] : ringL;
    /* reflections: small bright clusters inside the iris */
    const thresh = Math.max(150, ringL + 70);
    const bright = new Set(all.filter(p => p[3] > thresh).map(p => p[5] * size + p[4]));
    const glints = [];
    for (const start of bright) {
      let n = 0; const stack = [start]; bright.delete(start);
      let sx = 0, sy = 0;
      while (stack.length) {
        const v = stack.pop(); n++; sx += v % size; sy += v / size | 0;
        for (const nb of [v - 1, v + 1, v - size, v + size]) if (bright.has(nb)) { bright.delete(nb); stack.push(nb); }
      }
      if (n >= 6 && n < all.length * .2) glints.push([sx / n, sy / n, Math.sqrt(n / Math.PI) + 4]);
    }
    return { c, r, rgb, glints, pupil: ringL - coreL };
  }
  function colourName([r, g, b]) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 510, d = max - min;
    let h = 0;
    if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
    const s = d ? d / (255 - Math.abs(max + min - 255)) : 0;
    const depth = l < .18 ? 'very dark ' : l < .32 ? 'dark ' : l > .55 ? 'light ' : '';
    if (s < .12) return depth + (l < .18 ? 'brown or black' : 'grey');
    if (h < 45 || h > 330) return depth + 'brown';
    if (h < 70) return depth + 'hazel or amber';
    if (h < 170) return depth + 'green';
    return depth + 'blue or grey-blue';
  }
  /* darkest horizontal line between the lid and the brow, if clearly darker than the skin around it */
  function creaseVisible(lum, w, h, g, P) {
    let hits = 0, total = 0;
    for (const id of g.def.crease.slice(1, -1)) {
      const l = g.local(P[id]), u = l[0], U = g.upper(u);
      let found = false;
      const sample = v => {
        const x = Math.round(g.left[0] + u * g.ex[0] + v * g.ey[0]), y = Math.round(g.left[1] + u * g.ex[1] + v * g.ey[1]);
        return x >= 0 && y >= 0 && x < w && y < h ? lum[y * w + x] : 255;
      };
      const step = Math.max(1, g.width * .025);
      for (let v = U - g.open * .75; v < U - g.width * .06; v += step)
        if ((sample(v - step * 2) + sample(v + step * 2)) / 2 - sample(v) > 9) found = true;
      total++; if (found) hits++;
    }
    return hits / total;
  }
  function describeEye(g, st, crease, lashDark, P) {
    const ratio = g.open / g.width;
    const shape = ratio > .42 ? 'Round' : ratio > .28 ? 'Almond' : 'Narrow almond';
    const [a, b] = [g.left, g.right];
    const outerIsLeft = g.def.upper[0] === 33;
    const outer = outerIsLeft ? a : b, inner = outerIsLeft ? b : a;
    const tilt = Math.atan2(inner[1] - outer[1], Math.abs(outer[0] - inner[0])) * 180 / Math.PI - (g.faceRoll || 0) * (outerIsLeft ? 1 : -1);
    const tiltText = tilt > 4 ? 'slightly upturned' : tilt < -3 ? 'slightly downturned' : 'level corners';
    const top = g.def.browTop.map(i => P[i]), low = g.def.browLow.map(i => P[i]);
    const thick = top.reduce((s, p, i) => s + dist(p, low[i]), 0) / top.length / g.width;
    const ends = (g.local(top[0])[1] + g.local(top[4])[1]) / 2, peak = Math.min(...top.map(p => g.local(p)[1]));
    const arch = (ends - peak) / g.width;
    return {
      'Eye shape': `${shape}, ${tiltText}`,
      'Eyelid crease': crease > .6 ? 'Visible fold line above the lid' : crease > .2 ? 'Faint or partly visible' : 'Not clearly visible',
      'Lashes': lashDark > 45 ? 'Strong, dark lash line' : lashDark > 22 ? 'Soft lash line' : 'Too fine to make out here',
      'Brows': `${thick > .24 ? 'Full' : thick > .16 ? 'Medium' : 'Slim'}, ${arch > .17 ? 'arched' : arch > .08 ? 'gently curved' : 'fairly straight'}`,
      'Iris': `${colourName(st.rgb)}, about ${Math.round(st.r * 2 / g.width * 100)}% of eye width`,
      'Pupil': st.pupil > 14 ? 'Distinct dark centre' : 'Blends into the iris in this photo',
      'Reflections': st.glints.length ? `${st.glints.length} light reflection${st.glints.length > 1 ? 's' : ''} (circled)` : 'None detected'
    };
  }

  let faceBase, faceLines;
  function drawFace() {
    const c = $('#eFace'); c.width = faceBase.width; c.height = faceBase.height;
    const x = c.getContext('2d'); x.drawImage(faceBase, 0, 0);
    if (!$('#eMarks').checked) return;
    x.lineWidth = Math.max(1.5, c.width / 450); x.lineJoin = 'round';
    for (const l of faceLines) {
      x.strokeStyle = l.colour; x.beginPath();
      l.pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); if (l.close) x.closePath(); x.stroke();
    }
  }
  $('#eMarks').addEventListener('change', () => faceBase && drawFace());

  function showAnalysis(photo, P, geos, faceBox) {
    const [bx, by, bw, bh] = faceBox;
    faceBase = crop(photo, bx, by, bw, bh, 800); sharpen(faceBase, .9, 1.08);
    const map = p => [(p[0] - bx) * 800 / bw, (p[1] - by) * 800 / bw];
    faceLines = [];
    const roll = Math.atan2(geos[1].centre[1] - geos[0].centre[1], geos[1].centre[0] - geos[0].centre[0]) * 180 / Math.PI;
    const full = lumaOf(photo);
    const box = $('#eDetails'); box.textContent = '';
    for (const g of geos) {
      g.faceRoll = roll;
      const st = irisStats(photo, P, g);
      const pick = ids => ids.map(i => map(P[i]));
      faceLines.push({ pts: [...pick(g.def.upper), ...pick(g.def.lower).reverse()], close: true, colour: '#fff3b0' });
      faceLines.push({ pts: [...pick(g.def.browTop), ...pick(g.def.browLow).reverse()], close: true, colour: '#d9b8ff' });
      faceLines.push({ pts: Array.from({ length: 33 }, (_, i) => map([st.c[0] + Math.cos(i / 32 * 6.283) * st.r, st.c[1] + Math.sin(i / 32 * 6.283) * st.r])), colour: '#7fe3ff' });

      /* lash line: how much darker the upper lid margin is than the lid skin above it */
      let lash = 0;
      for (let i = 2; i <= 8; i++) {
        const u = g.width * i / 10, U = g.upper(u);
        const s = v => { const x = Math.round(g.left[0] + u * g.ex[0] + v * g.ey[0]), y = Math.round(g.left[1] + u * g.ex[1] + v * g.ey[1]); return full[Math.max(0, Math.min(photo.height - 1, y)) * photo.width + Math.max(0, Math.min(photo.width - 1, x))]; };
        let darkest = 255; for (let v = U - g.width * .05; v <= U + g.width * .03; v++) darkest = Math.min(darkest, s(v));
        lash += (s(U - g.width * .13) - darkest) / 7;
      }
      const notes = describeEye(g, st, creaseVisible(full, photo.width, photo.height, g, P), lash, P);

      const zoomW = g.width * 1.7, zx = g.centre[0] - zoomW / 2, zy = g.centre[1] - zoomW * .34;
      const zoom = crop(photo, zx, zy, zoomW, zoomW * .6, 640); sharpen(zoom, 1.1, 1.1);
      const x = zoom.getContext('2d'), k = 640 / zoomW;
      x.strokeStyle = '#fff'; x.lineWidth = 2;
      const irisK = st.r * 2.4 / 120;
      for (const [gx, gy, gr] of st.glints) {
        x.beginPath(); x.arc((st.c[0] - st.r * 1.2 + gx * irisK - zx) * k, (st.c[1] - st.r * 1.2 + gy * irisK - zy) * k, Math.max(6, gr * irisK * k), 0, 7); x.stroke();
      }
      const card = document.createElement('div'); card.className = 'eye-card';
      const h = document.createElement('h4'); h.textContent = g.def.name;
      const dl = document.createElement('dl');
      for (const [term, value] of Object.entries(notes)) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = term; dd.textContent = value;
        if (term === 'Iris') { const dot = document.createElement('span'); dot.style.cssText = `display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-right:.35em;background:rgb(${st.rgb})`; dd.prepend(dot); }
        dl.append(dt, dd);
      }
      card.append(h, zoom, dl); box.append(card);
    }
    drawFace();
  }

  /* ---------- main flow ---------- */
  function fail(message) {
    say(message); state = null; $('#eWork').hidden = true; $('#eDrop').hidden = false;
  }
  async function handle(file) {
    const mine = ++job;
    state = null; $('#eWork').hidden = true; $('#eDrop').hidden = false;
    let photo;
    try { photo = await OW.loadPhoto(file); } catch (e) { return say(e.message); }
    say(landmarker ? 'Looking for your eyes…' : 'Loading the face model (first time only, a few seconds)…');
    let model;
    try { model = await getLandmarker(); }
    catch (e) { console.error(e); return say('The face model could not load. Please check your internet connection and try again.'); }
    if (mine !== job) return;
    say('Looking for your eyes…');
    await new Promise(r => setTimeout(r, 30));
    let result;
    try { result = model.detect(photo); }
    catch (e) { console.error(e); return fail('Something went wrong reading that photo. Please try another.'); }
    if (!result.faceLandmarks?.length) return fail('I couldn’t find a face there. Please try a clear, front-facing photo in good light.');

    /* use the largest face */
    const faces = result.faceLandmarks.map(f => f.map(p => [p.x * photo.width, p.y * photo.height]));
    const boxOf = f => { const xs = f.map(p => p[0]), ys = f.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
    const P = faces.reduce((a, b) => boxOf(b)[2] > boxOf(a)[2] ? b : a);
    const geos = EYES.map(d => eyeGeometry(P, d));

    const ew = Math.min(geos[0].width, geos[1].width);
    if (ew < 45) return fail('Your eyes are too small in this photo to draw well. Please use a closer or higher-resolution picture.');
    const nose = P[1], dl = dist(nose, P[33]), dr = dist(nose, P[263]);
    if (Math.min(dl, dr) / Math.max(dl, dr) < .62) return fail('Your face is turned to the side. Please use a photo looking straight at the camera.');
    if (geos.some(g => g.open / g.width < .13)) return fail('Your eyes look closed or nearly closed. Please use a photo with both eyes open.');
    const sharp = Math.max(...geos.map(g => sharpness(photo, g)));
    if (sharp < 6) return fail('This photo is a little too blurry around the eyes. Please try a sharper one.');

    const [fx, fy, fw, fh] = boxOf(P), pad = fw * .12;
    const x0 = Math.max(0, fx - pad), y0 = Math.max(0, fy - fh * .2);
    const faceBox = [x0, y0, Math.min(photo.width, fx + fw + pad) - x0, Math.min(photo.height, fy + fh + pad) - y0];

    $('#eDrop').hidden = true; $('#eWork').hidden = false;
    const a = buildArtwork(photo, P, geos);
    art.width = a.outW; art.height = a.outH;
    showAnalysis(photo, P, geos, faceBox);
    state = { a, cache: new Map(), shown: -1, start: 0, next: performance.now() + 1200 };
    paint(actx, a, 0, 1);
    say(OW.reduced() ? 'Reduce motion is on, so the eyes stay still until you press “Blink now”.' : '');
    if (!raf) raf = requestAnimationFrame(animate);
  }
  OW.dropZone($('#eDrop'), $('#eFile'), handle);
  $('#eNew').addEventListener('click', () => $('#eFile').click());
  $('#eBlink').addEventListener('click', () => { if (state && !state.start) state.start = performance.now(); });
  $('#eJpg').addEventListener('click', async () => {
    if (!state) return;
    const s = 2.2, c = OW.canvas(state.a.outW * s, state.a.outH * s);
    paint(c.getContext('2d'), state.a, 0, s);
    await OW.saveJpg(c, 'obsession-symbol-eyes.jpg');
  });
  $('#eGif').addEventListener('click', async e => {
    if (!state) return;
    const b = e.currentTarget, label = b.textContent, a = state.a;
    b.disabled = true;
    try {
      const s = Math.min(1, 1100 / a.outW);
      const c = OW.canvas(a.outW * s, a.outH * s), x = c.getContext('2d', { willReadFrequently: true });
      const enc = OW.gif.create(c.width, c.height, [253, 248, 240], [36, 9, 15]);
      const blink = [[.2, 30], [.55, 30], [.85, 30], [1, 80], [.8, 30], [.55, 40], [.3, 40], [.1, 50]];
      const rest = () => 1700 + Math.random() * 1600;
      const frames = [[0, rest()], ...blink, [0, rest()], ...blink, [0, 500]];
      const cache = new Map();
      for (let i = 0; i < frames.length; i++) {
        const [t, ms] = frames[i];
        b.textContent = `Making GIF ${Math.round(i / frames.length * 100)}%`;
        await new Promise(r => setTimeout(r, 0));
        if (!cache.has(t)) { paint(x, a, t, s); cache.set(t, x.getImageData(0, 0, c.width, c.height).data); }
        enc.add(cache.get(t), ms);
      }
      OW.save(enc.finish(), 'obsession-blinking-eyes.gif');
    } catch (err) { console.error(err); say('The GIF could not be created on this device. The JPG download still works.'); }
    b.textContent = label; b.disabled = false;
  });
})();
