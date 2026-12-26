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

/* ---------- Symbol Portrait ---------- */
(() => {
  const cv = $('#pCanvas'), ctx = cv.getContext('2d');
  const inputs = { detail: $('#pDetail'), size: $('#pSize'), contrast: $('#pContrast'), compare: $('#pCompare') };
  let photo = null, art = null, pending = 0;
  const RATIO = .62;   /* symbol cell width / height */

  function render(width) {
    const cols = +inputs.detail.value;
    const cw = width / cols, ch = cw / RATIO;
    const rows = Math.max(1, Math.round(photo.height / photo.width * cols * RATIO));
    const c = OW.canvas(width, rows * ch), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const g = OW.symbols.sample(photo, cols, rows);
    const { tone } = OW.symbols.enhance(g, cols, rows, inputs.contrast.value / 100);
    OW.symbols.draw(x, tone, cols, rows, { cw, ch, scale: inputs.size.value / 100 });
    return c;
  }
  const exportWidth = () => {
    const cols = +inputs.detail.value;
    let w = Math.max(2800, cols * 16);
    const h = w * photo.height / photo.width, max = 15e6;   /* safe canvas size on phones */
    if (w * h > max) w *= Math.sqrt(max / (w * h));
    return Math.round(w);
  };
  function compose() {
    ctx.drawImage(art, 0, 0);
    const split = cv.width * inputs.compare.value / 100;
    if (split > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, cv.height); ctx.clip();
      ctx.drawImage(photo, 0, 0, cv.width, cv.height); ctx.restore();
      ctx.fillStyle = '#9d1436'; ctx.fillRect(split - 2, 0, 4, cv.height);
    }
  }
  function labels() {
    $('#pDetailOut').textContent = inputs.detail.value + ' columns';
    $('#pSizeOut').textContent = inputs.size.value + '%';
    $('#pContrastOut').textContent = inputs.contrast.value + '%';
    $('#pCompareOut').textContent = inputs.compare.value + '% original';
  }
  function update() {
    labels(); if (!photo) return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      art = render(Math.max(1200, Math.min(2000, +inputs.detail.value * 9)));
      cv.width = art.width; cv.height = art.height; compose();
    });
  }
  ['detail', 'size', 'contrast'].forEach(k => inputs[k].addEventListener('input', update));
  inputs.compare.addEventListener('input', () => { labels(); if (art) compose(); });

  OW.dropZone($('#pDrop'), $('#pFile'), async file => {
    $('#pMsg').textContent = 'Reading your photo…';
    try {
      photo = await OW.loadPhoto(file);
      $('#pDrop').hidden = true; $('#pWork').hidden = false; $('#pMsg').textContent = '';
      inputs.compare.value = 0; update();
    } catch (e) { $('#pMsg').textContent = e.message; }
  });
  $('#pNew').addEventListener('click', () => $('#pFile').click());
  $('#pDownload').addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true;
    await new Promise(r => setTimeout(r, 30));
    try { await OW.saveJpg(render(exportWidth()), 'obsession-symbol-portrait.jpg'); }
    catch { $('#pMsg').textContent = 'Your browser could not export that size. Try a lower detail level.'; }
    b.disabled = false;
  });
  labels();
})();
