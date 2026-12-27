'use strict';
/* Flower Alphabet Bouquet */
(() => {
  const { names, sprite } = OW.flowers;
  const cv = $('#bCanvas'), ctx = cv.getContext('2d');
  const W = 1000, H = 1300, TIE = [500, 900], MAX = 40;
  const LETTER = i => String.fromCharCode(65 + i);
  const WRAPS = { Cream: '#f8edd6', Ivory: '#fdf9ec', Blush: '#f6d5d8', Peach: '#fbdcc6', Mint: '#d8efe1', Sky: '#d5e8f7', Lavender: '#e4daf3' };
  const RIBBONS = { Rose: '#9d1436', Blush: '#e88a9d', Gold: '#c99a3d', Sage: '#86a583', Plum: '#76508f', White: '#fbf7ef' };
  const TAGS = { Ivory: '#fffbef', Kraft: '#d9bb8d', Blush: '#f9dbe0', Lavender: '#e8ddf6', Mint: '#dcf0e3', Rose: '#9d1436' };

  let items = [];                /* {f: flower index, id} */
  const history = [];
  let nextId = 1, seed = 7;
  const opt = { wrap: WRAPS.Cream, ribbon: RIBBONS.Rose, tag: TAGS.Ivory };
  const anim = new Map();        /* id -> bloom start time */
  let raf = 0;

  /* ---------- colour helpers ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const shade = (h, k) => 'rgb(' + rgb(h).map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)) + ')';
  const textOn = h => { const [r, g, b] = rgb(h); return r * .299 + g * .587 + b * .114 > 140 ? '#4a1a27' : '#fffaf2'; };

  /* ---------- layout ---------- */
  function layout() {
    const n = items.length;
    const spread = Math.min(1, .28 + Math.sqrt(n) * .17);
    const size = Math.max(150, Math.min(330, 620 / Math.sqrt(n + 2.4)));
    return items.map((it, k) => {
      const r = OW.rng(it.id * 977 + seed * 131);
      const a = k * 2.39996 + seed * 1.7, d = n === 1 ? 0 : Math.sqrt((k + .45) / n);
      const x = 500 + Math.cos(a) * d * 320 * spread + (r() - .5) * 30;
      const y = 445 + Math.sin(a) * d * 250 * spread + (r() - .5) * 30;
      const tilt = (x - TIE[0]) / 520 + (r() - .5) * .35;
      return { it, x, y, tilt, size: size * (.9 + r() * .22), r };
    }).sort((p, q) => p.y - q.y);
  }

  /* ---------- drawing ---------- */
  function leaf(x, px, py, angle, len, colour) {
    x.save(); x.translate(px, py); x.rotate(angle);
    const g = x.createLinearGradient(-len * .25, 0, len * .25, 0);
    g.addColorStop(0, shade(colour, -.18)); g.addColorStop(.5, shade(colour, .12)); g.addColorStop(1, colour);
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(-len * .38, -len * .3, -len * .2, -len * .8, 0, -len);
    x.bezierCurveTo(len * .24, -len * .75, len * .34, -len * .3, 0, 0); x.fill();
    x.strokeStyle = 'rgba(235,245,215,.55)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * .03, -len * .5, 0, -len * .92); x.stroke();
    x.lineWidth = 1;
    for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(0, -len * i / 7); x.quadraticCurveTo(s * len * .08, -len * (i + .7) / 7, s * len * .17, -len * (i + 1) / 7); x.stroke(); }
    x.restore();
  }
  function stem(x, x1, y1, bend, end) {
    const [tx, ty] = TIE;
    x.lineCap = 'round';
    for (const [w, c] of [[11, '#47693a'], [5, '#6f9656']]) {
      x.strokeStyle = c; x.lineWidth = w;
      x.beginPath(); x.moveTo(x1, y1);
      x.quadraticCurveTo(x1 * .35 + tx * .65 + bend, y1 * .45 + ty * .55, tx + bend * .12, ty);
      x.lineTo(end[0], end[1]); x.stroke();
    }
  }
  function path(x, pts) {
    x.beginPath(); x.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) pts[i].length === 2 ? x.lineTo(...pts[i]) : x.quadraticCurveTo(...pts[i]);
    x.closePath();
  }
  function paper(x, pts, colour, light, dark, shadow = true) {
    x.save();
    if (shadow) { x.shadowColor = 'rgba(70,35,30,.22)'; x.shadowBlur = 24; x.shadowOffsetY = 8; }
    const g = x.createLinearGradient(150, 500, 850, 1100);
    g.addColorStop(0, shade(colour, light)); g.addColorStop(.55, colour); g.addColorStop(1, shade(colour, -dark));
    x.fillStyle = g; path(x, pts); x.fill(); x.restore();
    x.strokeStyle = shade(colour, -.16); x.lineWidth = 2.5; path(x, pts); x.stroke();
  }
  function backWrap(x, grow) {
    const c = opt.wrap, s = .72 + grow * .28;
    const X = v => 500 + (v - 500) * s;
    paper(x, [[500, 1085], [X(95), 470], [X(105), 380, X(205), 335], [X(235), 205], [X(360), 240, X(420), 160], [X(505), 205, X(600), 135], [X(660), 235, X(775), 215], [X(790), 330], [X(905), 385, X(905), 470]], c, -.05, .14);
  }
  function frontWrap(x, grow) {
    const c = opt.wrap, s = .72 + grow * .28;
    const X = v => 500 + (v - 500) * s;
    paper(x, [[475, 1095], [X(110), 545], [X(230), 640, X(400), 690], [590, 905], [555, 1095]], c, .35, .04);
    paper(x, [[445, 1095], [430, 930], [X(590), 690], [X(760), 640, X(892), 535], [535, 1095]], c, .2, .1);
    /* crisp fold highlights */
    x.strokeStyle = shade(c, .6); x.lineWidth = 4; x.lineCap = 'round';
    x.beginPath(); x.moveTo(X(135), 565); x.quadraticCurveTo(330, 780, 468, 1070); x.moveTo(X(868), 556); x.quadraticCurveTo(690, 770, 530, 1070); x.stroke();
  }
  function ribbon(x) {
    const c = opt.ribbon, [tx, ty] = TIE;
    const grad = () => { const g = x.createLinearGradient(tx - 180, ty - 80, tx + 180, ty + 200); g.addColorStop(0, shade(c, .25)); g.addColorStop(.5, c); g.addColorStop(1, shade(c, -.25)); return g; };
    const shape = pts => {
      x.save(); x.shadowColor = 'rgba(60,20,30,.3)'; x.shadowBlur = 10; x.shadowOffsetY = 5;
      x.fillStyle = grad(); x.beginPath(); x.moveTo(...pts[0]);
      pts.slice(1).forEach(p => p.length === 2 ? x.lineTo(...p) : p.length === 4 ? x.quadraticCurveTo(...p) : x.bezierCurveTo(...p));
      x.closePath(); x.fill(); x.restore();
      x.strokeStyle = shade(c, -.3); x.lineWidth = 1.5; x.stroke();
    };
    shape([[tx - 14, ty + 8], [tx - 40, ty + 80, tx - 110, ty + 110, tx - 105, ty + 215], [tx - 80, ty + 190], [tx - 52, ty + 225], [tx - 70, ty + 130, tx + 10, ty + 90, tx + 12, ty + 12]]);
    shape([[tx + 14, ty + 8], [tx + 30, ty + 90, tx + 95, ty + 110, tx + 80, ty + 230], [tx + 105, ty + 205], [tx + 135, ty + 222], [tx + 135, ty + 110, tx + 50, ty + 80, tx + 26, ty]]);
    shape([[tx, ty], [tx - 60, ty - 80, tx - 175, ty - 70, tx - 150, ty], [tx - 135, ty + 55, tx - 50, ty + 30, tx, ty]]);
    shape([[tx, ty], [tx + 60, ty - 80, tx + 175, ty - 70, tx + 150, ty], [tx + 135, ty + 55, tx + 50, ty + 30, tx, ty]]);
    x.fillStyle = shade(c, -.35);
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(tx + s * 18, ty); x.quadraticCurveTo(tx + s * 70, ty - 34, tx + s * 112, ty - 16); x.quadraticCurveTo(tx + s * 70, ty - 8, tx + s * 18, ty + 6); x.fill(); }
    shape([[tx - 30, ty - 24], [tx, ty - 32, tx + 30, ty - 24], [tx + 38, ty, tx + 28, ty + 26], [tx, ty + 34, tx - 28, ty + 26], [tx - 38, ty, tx - 30, ty - 24]]);
  }
  function wrapText(x, text, width) {
    const lines = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (let word of para.split(/\s+/).filter(Boolean)) {
        while (x.measureText(word).width > width && word.length > 1) {
          let cut = word.length - 1; while (cut > 1 && x.measureText(word.slice(0, cut)).width > width) cut--;
          if (line) { lines.push(line); line = ''; }
          lines.push(word.slice(0, cut)); word = word.slice(cut);
        }
        const test = line ? line + ' ' + word : word;
        if (x.measureText(test).width > width && line) { lines.push(line); line = word; } else line = test;
      }
      if (line) lines.push(line);
    }
    return lines;
  }
  function tag(x) {
    const text = $('#tagText').value.trim();
    if (!text) return;
    const c = opt.tag, font = $('#tagFont').value;
    const cx = 745, cy = 1140, w = 360, h = 220;
    x.strokeStyle = '#8a6a45'; x.lineWidth = 3; x.beginPath(); x.moveTo(TIE[0] + 22, TIE[1] + 14); x.quadraticCurveTo(560, 1100, cx - w / 2 + 34, cy - 20); x.stroke();
    x.save(); x.translate(cx, cy); x.rotate(.07);
    const L = -w / 2, T = -h / 2;
    x.shadowColor = 'rgba(60,30,20,.3)'; x.shadowBlur = 18; x.shadowOffsetY = 7;
    x.fillStyle = c; x.beginPath();
    x.moveTo(L + 52, T); x.lineTo(-L - 14, T); x.quadraticCurveTo(-L, T, -L, T + 14); x.lineTo(-L, -T - 14); x.quadraticCurveTo(-L, -T, -L - 14, -T);
    x.lineTo(L + 52, -T); x.lineTo(L, 34); x.lineTo(L, -34); x.closePath(); x.fill();
    x.shadowColor = 'transparent';
    x.strokeStyle = textOn(c); x.globalAlpha = .35; x.lineWidth = 2; x.setLineDash([7, 6]); x.strokeRect(L + 66, T + 14, w - 80, h - 28); x.setLineDash([]); x.globalAlpha = 1;
    x.fillStyle = '#fffdf8'; x.beginPath(); x.arc(L + 34, -2, 13, 0, 7); x.fill(); x.strokeStyle = '#a5804f'; x.lineWidth = 5; x.stroke();
    x.beginPath(); x.moveTo(L + 34, -2); x.quadraticCurveTo(L + 8, -22, L - 8, -24); x.strokeStyle = '#8a6a45'; x.lineWidth = 3; x.stroke();

    const style = font === 'Playfair Display' ? 'italic 600' : font === 'Great Vibes' ? '400' : '600';
    let size = font === 'Great Vibes' ? 58 : 46, lines;
    do { x.font = `${style} ${size}px "${font}", cursive`; lines = wrapText(x, text, w - 112); size -= 2; }
    while ((lines.length * size * 1.15 > h - 40) && size > 18);
    x.fillStyle = textOn(c); x.textAlign = 'center'; x.textBaseline = 'middle';
    const lh = size * 1.15;
    lines.forEach((l, i) => x.fillText(l, 26, (i - (lines.length - 1) / 2) * lh));
    x.restore();
  }

  function render(now = performance.now()) {
    const bg = ctx.createRadialGradient(500, 520, 80, 500, 600, 900);
    bg.addColorStop(0, '#fffdf9'); bg.addColorStop(1, '#f4e6e4');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const list = layout();
    if (!list.length) {
      ctx.fillStyle = '#8c5663'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'italic 600 44px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('Press a letter to pick your first flower', 500, 620);
      return false;
    }
    const grow = Math.min(1, .25 + list.length / 8);
    let busy = false;
    const bloom = id => {
      const t0 = anim.get(id); if (t0 === undefined) return 1;
      const t = (now - t0) / 550;
      if (t >= 1) { anim.delete(id); return 1; }
      busy = true; const u = Math.max(0, t) - 1; return Math.max(.01, 1 + 2.4 * u * u * u + 1.4 * u * u);
    };
    backWrap(ctx, grow);
    /* foliage behind the blooms */
    list.forEach((p, i) => {
      const r = OW.rng(p.it.id * 53 + seed), side = p.x < 500 ? -1 : 1;
      leaf(ctx, p.x * .6 + 200, p.y * .55 + 330, side * (.45 + r() * .7), 150 + r() * 90 * grow, ['#557d45', '#6b9255', '#4a7350', '#7c9c63'][i % 4]);
    });
    for (const s of [-1, 1]) { leaf(ctx, 500 + s * 40, 700, s * .9, 200 + 100 * grow, '#5f874c'); leaf(ctx, 500 + s * 20, 640, s * .45, 190 + 90 * grow, '#4d7443'); }
    /* stems */
    list.forEach(p => {
      const r = OW.rng(p.it.id * 31);
      stem(ctx, p.x, p.y + 10, (r() - .5) * 90, [500 - (p.x - 500) * .22 + (r() - .5) * 20, 1150 + r() * 55]);
    });
    /* blooms, back to front */
    list.forEach(p => {
      const s = p.size * bloom(p.it.id);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.tilt);
      ctx.shadowColor = 'rgba(45,20,25,.28)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 9;
      ctx.drawImage(sprite(p.it.f), -s / 2, -s / 2, s, s);
      ctx.restore();
    });
    frontWrap(ctx, grow);
    ribbon(ctx);
    tag(ctx);
    return busy;
  }
  function draw() {
    cancelAnimationFrame(raf);
    const step = now => { if (render(now)) raf = requestAnimationFrame(step); };
    step(performance.now());
  }

  /* ---------- actions ---------- */
  const snapshot = () => { history.push({ items: items.slice(), seed }); if (history.length > 200) history.shift(); };
  function status(extra) {
    const word = items.map(i => LETTER(i.f)).join('');
    $('#bSpelled').textContent = extra || (items.length ? `${word} · ${items.length === 1 ? names[items[0].f] : items.length + ' flowers, latest: ' + names[items[items.length - 1].f]}` : '');
    const chips = $('#bLetters'); chips.textContent = '';
    items.forEach(it => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = LETTER(it.f) + ' \u00d7';
      b.title = 'Remove ' + names[it.f];
      b.setAttribute('aria-label', `Remove ${LETTER(it.f)}, ${names[it.f]}`);
      b.addEventListener('click', () => remove(it.id));
      chips.append(b);
    });
    $('#bClear').hidden = !items.length;
    cv.setAttribute('aria-label', items.length ? 'Bouquet of ' + items.map(i => names[i.f]).join(', ') : 'Empty bouquet');
  }
  function add(indices) {
    const room = MAX - items.length;
    if (!indices.length) return;
    if (room <= 0) return status(`A bouquet holds ${MAX} flowers. Undo or clear to change it.`);
    snapshot();
    indices.slice(0, room).forEach((f, i) => {
      const id = nextId++; items = items.concat({ f, id });
      if (!OW.reduced()) anim.set(id, performance.now() + i * 90);
    });
    status(); draw();
  }
  function remove(id) { snapshot(); items = items.filter(it => it.id !== id); anim.delete(id); status(); draw(); }
  function undo() { const s = history.pop(); if (!s) return; items = s.items; seed = s.seed; anim.clear(); status(); draw(); }
  function clear() { if (!items.length) return; snapshot(); items = []; anim.clear(); status(); draw(); }
  function shuffle() {
    if (items.length < 2) return;
    snapshot(); seed++;
    const r = OW.rng(seed * 7919), list = items.slice();
    for (let i = list.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [list[i], list[j]] = [list[j], list[i]]; }
    items = list;
    if (!OW.reduced()) items.forEach((it, i) => anim.set(it.id, performance.now() + i * 25));
    status(); draw();
  }

  /* ---------- UI ---------- */
  const keys = [];
  function buildKeyboard() {
    const kb = $('#keyboard');
    names.forEach((name, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'key'; b.setAttribute('aria-label', `${LETTER(i)}: ${name}`);
      const c = OW.canvas(108, 108);
      const l = document.createElement('b'); l.textContent = LETTER(i);
      const s = document.createElement('span'); s.textContent = name;
      b.append(c, l, s); kb.append(b); keys.push(b);
      b.addEventListener('click', () => add([i]));
    });
  }
  let keysPainted = false;
  function paintKeys() {
    if (keysPainted) return; keysPainted = true;
    let i = 0;
    const next = () => {
      for (let n = 0; n < 3 && i < 26; n++, i++) keys[i].querySelector('canvas').getContext('2d').drawImage(sprite(i), 0, 0, 108, 108);
      if (i < 26) setTimeout(next, 0);
    };
    next();
  }
  function swatches(el, set, key, label) {
    const buttons = [];
    const choose = (colour, btn) => { opt[key] = colour; buttons.forEach(b => b.setAttribute('aria-pressed', b === btn)); draw(); };
    Object.entries(set).forEach(([name, colour]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.style.background = colour; b.title = name;
      b.setAttribute('aria-label', `${name} ${label}`); b.setAttribute('aria-pressed', colour === opt[key]);
      b.addEventListener('click', () => choose(colour, b));
      buttons.push(b); el.append(b);
    });
    const wrap = document.createElement('label'); wrap.className = 'picker';
    const input = document.createElement('input'); input.type = 'color'; input.value = opt[key];
    input.setAttribute('aria-label', `Custom ${label} colour`);
    input.addEventListener('input', () => choose(input.value, null));
    wrap.append(input, 'Custom'); el.append(wrap);
  }
  const toIndices = text => [...text.normalize('NFD').toUpperCase()].filter(ch => ch >= 'A' && ch <= 'Z').map(ch => ch.charCodeAt(0) - 65);

  buildKeyboard();
  swatches($('#wrapSwatches'), WRAPS, 'wrap', 'wrapper');
  swatches($('#ribbonSwatches'), RIBBONS, 'ribbon', 'ribbon');
  swatches($('#tagSwatches'), TAGS, 'tag', 'tag');
  $('#bForm').addEventListener('submit', e => {
    e.preventDefault();
    const list = toIndices($('#bWord').value);
    if (!list.length) return status('Use the letters A to Z.');
    add(list); $('#bWord').value = '';
  });
  $('#bUndo').addEventListener('click', undo);
  $('#bClear').addEventListener('click', clear);
  $('#bShuffle').addEventListener('click', shuffle);
  const fontReady = () => document.fonts.load(`40px "${$('#tagFont').value}"`).catch(() => {}).then(draw);
  $('#tagText').addEventListener('input', draw);
  $('#tagFont').addEventListener('change', fontReady);
  document.addEventListener('keydown', e => {
    if (OW.view !== 'bouquet' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Backspace') { e.preventDefault(); return undo(); }
    if (!/^[a-z]$/i.test(e.key) || e.repeat) return;
    const i = e.key.toUpperCase().charCodeAt(0) - 65;
    add([i]);
    keys[i].classList.add('hit'); setTimeout(() => keys[i].classList.remove('hit'), 220);
  });
  $('#bDownload').addEventListener('click', async () => {
    if (!items.length) return status('Add at least one flower before downloading.');
    await document.fonts.load(`40px "${$('#tagFont').value}"`).catch(() => {});
    anim.clear(); cancelAnimationFrame(raf);
    /* paint at twice the size so petals and lettering stay sharp, then copy and restore */
    cv.width = W * 2; cv.height = H * 2; ctx.setTransform(2, 0, 0, 2, 0, 0); render();
    const big = OW.canvas(W * 2, H * 2); big.getContext('2d').drawImage(cv, 0, 0);
    cv.width = W; cv.height = H; draw();
    await OW.saveJpg(big, 'obsession-bouquet.jpg');
  });

  /* little bouquet on the home card */
  function card() {
    const x = $('#cardBouquet').getContext('2d');
    x.clearRect(0, 0, 480, 300);
    [[1, 120, 175, 150], [19, 365, 180, 145], [12, 165, 92, 150], [21, 318, 95, 135], [18, 240, 165, 205], [9, 245, 62, 100]].forEach(([i, px, py, s]) => {
      x.strokeStyle = '#5c8449'; x.lineWidth = 5; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo((px + 240) / 2, 240, 240, 310); x.stroke();
      x.drawImage(sprite(i), px - s / 2, py - s / 2, s, s);
    });
  }

  window.addEventListener('ow:view', e => { if (e.detail === 'bouquet') { paintKeys(); draw(); document.fonts.ready.then(draw); } });
  window.addEventListener('DOMContentLoaded', () => { card(); draw(); });
})();
