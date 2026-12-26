'use strict';
/* Shared helpers, page switching and falling petals */
const OW = window.OW = {};
const $ = s => document.querySelector(s);
const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
OW.reduced = () => reduceQuery.matches;

OW.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/* seeded random so flowers and arrangements are repeatable */
OW.rng = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

OW.save = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
OW.saveJpg = (canvas, name) => new Promise((res, rej) =>
  canvas.toBlob(b => b ? (OW.save(b, name), res()) : rej(new Error('export failed')), 'image/jpeg', 0.93));

/* Read a JPG/PNG locally (EXIF rotation is applied by the browser). Nothing is uploaded. */
OW.loadPhoto = (file, maxSide = 2000) => new Promise((resolve, reject) => {
  if (!file || !/^image\/(jpeg|png)$/.test(file.type)) return reject(new Error('Please choose a JPG or PNG photo.'));
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = OW.canvas(img.naturalWidth * k, img.naturalHeight * k), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url); resolve(c);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read. Please try another photo.')); };
  img.src = url;
});

OW.dropZone = (zone, input, onFile) => {
  input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; });
  ['dragenter', 'dragover'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => zone.addEventListener(t, e => { e.preventDefault(); zone.classList.remove('over'); }));
  zone.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) onFile(f); });
};
/* stop a missed drop from navigating away */
['dragover', 'drop'].forEach(t => window.addEventListener(t, e => e.preventDefault()));

/* ---------- Pages ---------- */
const views = ['home', 'portrait', 'eyes', 'bouquet'];
OW.view = 'home';
function route(focus) {
  const id = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  OW.view = id;
  views.forEach(v => document.getElementById(v).classList.toggle('active', v === id));
  window.scrollTo(0, 0);
  if (focus && id !== 'home') document.querySelector('#' + id + ' h2').focus({ preventScroll: true });
  window.dispatchEvent(new CustomEvent('ow:view', { detail: id }));
}
window.addEventListener('hashchange', () => route(true));
window.addEventListener('DOMContentLoaded', () => route(false));

/* ---------- Falling petals ---------- */
(() => {
  const cv = $('#petals'), ctx = cv.getContext('2d');
  const shades = [['#c3143d', '#ee6b86'], ['#e0526f', '#f9b3bf'], ['#f08ca0', '#fcd5da'], ['#a80f35', '#d8405f'], ['#f6a9a0', '#fde0d3'], ['#d96a93', '#f3c1d6']];
  const rnd = (a, b) => a + Math.random() * (b - a);

  function shapePath(x, kind) {
    x.beginPath(); x.moveTo(0, 46);
    if (kind === 0) { x.bezierCurveTo(-44, 26, -52, -30, -18, -44); x.quadraticCurveTo(-6, -48, 0, -34); x.quadraticCurveTo(8, -50, 22, -42); x.bezierCurveTo(52, -26, 42, 28, 0, 46); }
    else if (kind === 1) { x.bezierCurveTo(-38, 20, -38, -40, 0, -46); x.bezierCurveTo(40, -40, 36, 18, 0, 46); }
    else if (kind === 2) { x.bezierCurveTo(-56, 20, -40, -46, 4, -42); x.bezierCurveTo(48, -38, 46, 14, 0, 46); }
    else { x.bezierCurveTo(-22, 22, -30, -20, -6, -46); x.bezierCurveTo(30, -30, 32, 16, 0, 46); }
    x.closePath();
  }
  function sprite(kind, [dark, light], blur) {
    const c = OW.canvas(110, 110), x = c.getContext('2d');
    x.translate(55, 55);
    const g = x.createRadialGradient(0, 34, 4, 0, 0, 62); g.addColorStop(0, light); g.addColorStop(.35, dark); g.addColorStop(1, light);
    x.fillStyle = g; shapePath(x, kind); x.fill();
    x.save(); x.clip();
    const s = x.createLinearGradient(-40, 0, 40, 0); s.addColorStop(0, 'rgba(90,0,30,.22)'); s.addColorStop(.5, 'rgba(255,255,255,.12)'); s.addColorStop(1, 'rgba(90,0,30,.08)');
    x.fillStyle = s; x.fillRect(-55, -55, 110, 110);
    x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = .8;
    for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(0, 44); x.quadraticCurveTo(i * 9, 8, i * 11, -34); x.stroke(); }
    x.restore();
    if (!blur) return c;
    /* blur by shrinking then enlarging: works in every browser */
    const small = OW.canvas(110 / blur, 110 / blur), sx = small.getContext('2d');
    sx.drawImage(c, 0, 0, small.width, small.height);
    const mid = OW.canvas(55, 55), mx = mid.getContext('2d'); mx.drawImage(small, 0, 0, 55, 55);
    return mid;
  }

  const sprites = [];
  for (let k = 0; k < 4; k++) for (let s = 0; s < shades.length; s++)
    sprites.push({ sharp: sprite(k, shades[s], 0), soft: sprite(k, shades[s], 2.6), softer: sprite(k, shades[s], 4.5) });

  let W = 0, H = 0, petals = [], last = 0, wind = 0, time = 0, raf = 0;
  function make(anyHeight) {
    const z = Math.random() ** 1.3;                 /* 0 = far, 1 = near */
    const size = 9 + z * 26 + rnd(-3, 4);
    const sp = sprites[(Math.random() * sprites.length) | 0];
    return {
      z, size, img: z < .22 ? sp.softer : z < .45 ? sp.soft : sp.sharp,
      x: rnd(-.1, 1.1) * W, y: anyHeight ? rnd(-H * .1, H) : rnd(-H * .35, -50),
      vy: 18 + z * 52 + rnd(-6, 10), drift: rnd(-8, 16),
      sway: rnd(12, 46), swaySpeed: rnd(.5, 1.5), p: rnd(0, 7),
      rot: rnd(0, 7), spin: rnd(-1.1, 1.1),
      flip: rnd(0, 7), flipSpeed: rnd(.7, 2.6), tumble: rnd(.55, 1),
      alpha: .45 + z * .45
    };
  }
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = Math.round(Math.min(60, Math.max(22, W * H / 24000)));
    while (petals.length < want) petals.push(make(true));
    petals.length = want; petals.sort((a, b) => a.z - b.z);
    if (OW.reduced()) draw();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    const dim = OW.view === 'home' ? 1 : .4;      /* quieter while you work */
    for (const p of petals) {
      const c = Math.cos(p.flip);
      const x = p.x + Math.sin(time * p.swaySpeed + p.p) * p.sway;
      ctx.save();
      ctx.globalAlpha = p.alpha * dim * (c < 0 ? .82 : 1);
      ctx.translate(x, p.y); ctx.rotate(p.rot + Math.sin(time * p.swaySpeed + p.p) * .5);
      ctx.scale(1 - (1 - p.tumble) * Math.sin(p.flip * .6), Math.abs(c) < .12 ? .12 : c);
      ctx.drawImage(p.img, -p.size, -p.size, p.size * 2, p.size * 2);
      ctx.restore();
    }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; time += dt;
    wind = Math.sin(time * .23) * 16 + Math.sin(time * .71) * 8;
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      p.y += p.vy * (1 - .25 * Math.abs(Math.cos(p.flip))) * dt;   /* flat petals float more */
      p.x += (p.drift + wind * (.4 + p.z)) * dt;
      p.rot += p.spin * dt; p.flip += p.flipSpeed * dt;
      if (p.y > H + 60 || p.x > W + 90 || p.x < -90) {
        const n = make(false); if (p.x > W + 90 && p.y <= H + 60) { n.x = -70; n.y = rnd(0, H * .8); }
        petals[i] = n; petals.sort((a, b) => a.z - b.z);
      }
    }
    draw(); raf = requestAnimationFrame(frame);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (OW.reduced()) { petals.forEach(p => { p.y = Math.random() * H; }); draw(); }
    else { last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('ow:view', () => { if (OW.reduced()) draw(); });
  reduceQuery.addEventListener?.('change', start);
  resize(); start();
})();
