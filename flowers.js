'use strict';
/* 26 flowers painted on Canvas. Each draws inside a circle of radius 100 centred at (0,0). */
OW.flowers = (() => {
  const TAU = Math.PI * 2;

  /* One petal pointing "up" from the origin, rotated by angle a. */
  function petal(x, a, len, wid, o) {
    const { base, mid, tip, shape = 'oval', vein = 'rgba(255,255,255,.35)', veins = 3, curl = 0, offset = 0, edge = 'rgba(70,0,30,.16)', ruffle = 0 } = o;
    x.save(); x.rotate(a); x.translate(0, -offset);
    const w = wid / 2;
    x.beginPath(); x.moveTo(0, 0);
    if (shape === 'point') { x.bezierCurveTo(-w * 1.3, -len * .25, -w, -len * .7, curl, -len); x.bezierCurveTo(w, -len * .7, w * 1.3, -len * .25, 0, 0); }
    else if (shape === 'round') { x.bezierCurveTo(-w * .7, -len * .15, -w * 1.35, -len * .95, -w * .25, -len); x.quadraticCurveTo(curl, -len * (.93), w * .25, -len); x.bezierCurveTo(w * 1.35, -len * .95, w * .7, -len * .15, 0, 0); }
    else if (shape === 'frill') {
      x.bezierCurveTo(-w * .6, -len * .2, -w * 1.2, -len * .55, -w, -len * .82);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x0 = -w + 2 * w * i / n, x1 = -w + 2 * w * (i + 1) / n;
        const dome = q => -len * (.82 + .16 * Math.sin(Math.PI * (q + w) / (2 * w)));
        x.quadraticCurveTo((x0 + x1) / 2, dome((x0 + x1) / 2) - len * (ruffle || .12), x1, dome(x1));
      }
      x.bezierCurveTo(w * 1.2, -len * .55, w * .6, -len * .2, 0, 0);
    }
    else { x.bezierCurveTo(-w * 1.25, -len * .2, -w * 1.1, -len * .98, curl, -len); x.bezierCurveTo(w * 1.1, -len * .98, w * 1.25, -len * .2, 0, 0); }
    x.closePath();
    const g = x.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, base); g.addColorStop(.55, mid || base); g.addColorStop(1, tip || mid || base);
    x.fillStyle = g; x.fill();
    x.save(); x.clip();
    const s = x.createLinearGradient(-w, 0, w, 0);
    s.addColorStop(0, 'rgba(60,0,30,.20)'); s.addColorStop(.45, 'rgba(255,255,255,.10)'); s.addColorStop(1, 'rgba(60,0,30,.06)');
    x.fillStyle = s; x.fillRect(-wid, -len * 1.3, wid * 2, len * 1.4);
    x.strokeStyle = vein; x.lineWidth = .7;
    for (let i = 0; i < veins; i++) {
      const t = veins === 1 ? 0 : i / (veins - 1) * 2 - 1;
      x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(t * w * .7, -len * .5, t * w * .6 + curl * .5, -len * .9); x.stroke();
    }
    x.restore();
    x.strokeStyle = edge; x.lineWidth = .8; x.stroke();
    x.restore();
  }
  function ring(x, r, n, len, wid, o, phase = 0, jitter = .08) {
    for (let i = 0; i < n; i++) petal(x, phase + i / n * TAU + (r() - .5) * jitter, len * (1 - r() * .1), wid * (1 - r() * .08), o);
  }
  function dot(x, px, py, rad, colour, light) {
    const g = x.createRadialGradient(px - rad * .35, py - rad * .35, rad * .1, px, py, rad);
    g.addColorStop(0, light || '#fff'); g.addColorStop(1, colour);
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
  }
  function disk(x, r, rad, colour, light, seeds, seedColour, seedLight) {
    dot(x, 0, 0, rad, colour, light);
    for (let i = 1; i <= seeds; i++) {
      const a = i * 2.39996, d = Math.sqrt(i / seeds) * rad * .93;
      dot(x, Math.cos(a) * d, Math.sin(a) * d, rad / Math.sqrt(seeds) * .85, seedColour, seedLight);
    }
  }
  function stamens(x, r, n, from, spread, len, colour, anther) {
    for (let i = 0; i < n; i++) {
      const a = from + (n === 1 ? 0 : (i / (n - 1) - .5) * spread), l = len * (.8 + r() * .3);
      const ex = Math.sin(a) * l, ey = -Math.cos(a) * l;
      x.strokeStyle = colour; x.lineWidth = 1.8; x.lineCap = 'round';
      x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(ex * .2, ey * .8, ex, ey); x.stroke();
      x.save(); x.translate(ex, ey); x.rotate(a + 1.57); x.fillStyle = anther; x.beginPath(); x.ellipse(0, 0, 5, 2.4, 0, 0, TAU); x.fill(); x.restore();
    }
  }
  function branch(x, x0, y0, cx, cy, x1, y1, w = 3, colour = '#628a4c') {
    x.strokeStyle = colour; x.lineWidth = w; x.lineCap = 'round';
    x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(cx, cy, x1, y1); x.stroke();
  }
  function at(x, px, py, rot, scale, fn) { x.save(); x.translate(px, py); x.rotate(rot); x.scale(scale, scale); fn(); x.restore(); }
  function floret(x, r, size, n, o, centre) {
    ring(x, r, n, size, size * (n <= 4 ? 1.05 : .8), o, r() * TAU, .12);
    dot(x, 0, 0, size * .16, centre, '#fffbe0');
  }
  /* sunflower-style packing for clusters */
  function cluster(r, n, rad) {
    return Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996 + r() * .4, d = Math.sqrt((i + .6) / n) * rad;
      return [Math.cos(a) * d, Math.sin(a) * d];
    }).reverse();
  }

  const F = [
    ['Amaryllis', (x, r) => {
      const o = { base: '#f8ead2', mid: '#e8473e', tip: '#b80f2a', shape: 'point', veins: 7, vein: 'rgba(120,0,20,.35)' };
      [0, 2.094, 4.189].forEach(a => petal(x, a + 1.047, 90, 52, o));
      [0, 2.094, 4.189].forEach((a, i) => { petal(x, a, 98, i ? 58 : 66, o); x.save(); x.rotate(a); branch(x, 0, -8, 3, -40, 0, -78, 3, 'rgba(255,238,215,.85)'); x.restore(); });
      stamens(x, r, 6, 2.7, 1.3, 68, '#f7d9c0', '#d9a21b');
    }],
    ['Bluebell', (x, r) => {
      branch(x, 10, 95, -50, -60, 55, -75, 5);
      [[-20, -38, .95], [8, -66, .8], [50, -74, .65], [-28, 6, 1.1], [-2, 46, 1]].forEach(([px, py, s], i) => {
        const side = i % 2 ? -1 : 1, bx = px + side * 26, by = py + 14;
        branch(x, px, py, bx, py - 14, bx, by, 2.5);
        at(x, bx, by, side * -.12, s, () => {
          const g = x.createLinearGradient(-20, 0, 20, 0); g.addColorStop(0, '#3d3fa6'); g.addColorStop(.5, '#7f8be6'); g.addColorStop(1, '#4a46b0');
          x.fillStyle = g; x.beginPath(); x.moveTo(0, -2);
          x.bezierCurveTo(16, 0, 13, 26, 24, 42); x.quadraticCurveTo(14, 36, 9, 46); x.quadraticCurveTo(3, 36, 0, 45);
          x.quadraticCurveTo(-3, 36, -9, 46); x.quadraticCurveTo(-14, 36, -24, 42); x.bezierCurveTo(-13, 26, -16, 0, 0, -2); x.fill();
          branch(x, -4, 4, -8, 20, -9, 38, 1, 'rgba(255,255,255,.4)'); branch(x, 4, 4, 8, 20, 9, 38, 1, 'rgba(255,255,255,.3)');
          dot(x, 0, -1, 4, '#4f7a4a', '#9cc083');
        });
      });
    }],
    ['Camellia', (x, r) => {
      const o = { base: '#c73561', mid: '#ee6f93', tip: '#f9a9bd', shape: 'round', curl: 0 };
      ring(x, r, 7, 92, 82, o); ring(x, r, 6, 70, 66, o, .45); ring(x, r, 5, 50, 50, o, .2); ring(x, r, 5, 34, 34, o, .8);
      for (let i = 0; i < 38; i++) { const a = r() * TAU, d = r() * 18; branch(x, 0, 0, 0, 0, Math.cos(a) * d, Math.sin(a) * d, 1.4, '#f6e3a8'); dot(x, Math.cos(a) * d, Math.sin(a) * d, 2.8, '#d99a0b', '#ffe57a'); }
    }],
    ['Dahlia', (x, r) => {
      [[20, 97, 26], [18, 82, 25], [16, 67, 23], [13, 52, 21], [11, 38, 18], [8, 24, 15], [6, 13, 10]].forEach(([n, len, w], i) =>
        ring(x, r, n, len, w, { base: '#7c0b45', mid: i < 4 ? '#d21f6a' : '#e4492f', tip: i < 4 ? '#f877a5' : '#ffab57', shape: 'point', veins: 2 }, i * .17, .05));
      disk(x, r, 7, '#8a1b30', '#e0683c', 10, '#a8322f', '#ffb15c');
    }],
    ['Eustoma', (x, r) => {
      const o = { base: '#e9f1d2', mid: '#fdfaff', tip: '#8b5cc7', shape: 'frill', veins: 5, vein: 'rgba(120,80,170,.25)' };
      ring(x, r, 6, 92, 80, o, 0); ring(x, r, 5, 68, 62, o, .55); ring(x, r, 3, 44, 46, o, .2);
      dot(x, 0, 0, 13, '#8aa850', '#e8f0b4');
      stamens(x, r, 6, 0, 5.2, 24, '#dce7a8', '#e3b21d');
    }],
    ['Freesia', (x, r) => {
      branch(x, -30, 96, -45, -5, 25, -30, 5); branch(x, 25, -30, 70, -48, 82, -82, 3);
      [[62, -60, .34], [74, -74, .26], [83, -86, .19]].forEach(([px, py, s]) => at(x, px, py, .5, s, () => petal(x, 0, 100, 48, { base: '#7da052', mid: '#d5cf58', tip: '#f7d93f' })));
      const o = { base: '#f0a214', mid: '#ffd93b', tip: '#fff29a', veins: 3, vein: 'rgba(200,110,0,.35)' };
      [[-25, 14, -.75, .95], [8, -20, -.1, 1.05], [46, -34, .65, .8]].forEach(([px, py, rot, s]) => at(x, px, py, rot, s, () => {
        petal(x, -.75, 58, 34, o); petal(x, .75, 58, 34, o); petal(x, 0, 68, 36, o);
        stamens(x, r, 3, 0, .5, 48, '#fff6c8', '#c98a10');
        petal(x, -.35, 50, 32, o); petal(x, .35, 50, 32, o);
        petal(x, 0, 26, 24, { base: '#5f8a3f', mid: '#b9bf45', tip: '#f4b922' });
      }));
    }],
    ['Gardenia', (x, r) => {
      const o = { base: '#efe3b8', mid: '#fffaea', tip: '#fffefa', shape: 'round', curl: 14, edge: 'rgba(150,120,60,.35)', vein: 'rgba(180,160,100,.2)' };
      ring(x, r, 6, 96, 74, o, 0); ring(x, r, 6, 72, 60, o, .55); ring(x, r, 5, 52, 46, o, 1.1); ring(x, r, 4, 34, 32, o, 1.7); ring(x, r, 3, 19, 20, o, 2.3);
      dot(x, 0, 0, 6, '#e8d692', '#fff8d8');
    }],
    ['Hydrangea', (x, r) => {
      ring(x, r, 5, 98, 58, { base: '#4f7d46', mid: '#6d9a58', tip: '#86b06a', shape: 'point' }, .3);
      const colours = [['#5e6fc4', '#93a7ec', '#c3d2fa'], ['#7a64bd', '#a995e3', '#d6c8f6'], ['#5585c2', '#8db9ea', '#cbe3fa']];
      cluster(r, 30, 72).forEach(([px, py]) => {
        const [base, mid, tip] = colours[(r() * 3) | 0];
        at(x, px, py, 0, 1, () => floret(x, r, 23, 4, { base, mid, tip, shape: 'point', veins: 1 }, '#6b5aa6'));
      });
    }],
    ['Iris', (x, r) => {
      const up = { base: '#5a3aa0', mid: '#8e6cd4', tip: '#b9a0ee', shape: 'frill', veins: 5, vein: 'rgba(60,20,110,.35)' };
      x.save(); x.translate(0, 8);
      petal(x, -.62, 84, 46, up); petal(x, .62, 84, 46, up); petal(x, 0, 100, 56, up);
      [-1.9, 1.9, 3.1416].forEach(a => {
        petal(x, a, a > 3 ? 82 : 90, a > 3 ? 46 : 56, { base: '#f4e9b0', mid: '#5b33a6', tip: '#3f2486', shape: 'frill', veins: 7, vein: 'rgba(235,220,255,.4)' });
        petal(x, a, 46, 9, { base: '#e58a06', mid: '#ffc62a', tip: '#fff0a0', veins: 0 });
      });
      [-1.9, 1.9, 0].forEach(a => petal(x, a, 38, 20, { base: '#8d70c8', mid: '#c9b6f2', tip: '#e6dbfa', shape: 'point' }));
      x.restore();
    }],
    ['Jasmine', (x, r) => {
      [[-70, -35], [66, -52], [58, 58], [-55, 62]].forEach(([px, py]) => { branch(x, 0, 30, px * .5, py * .2, px, py, 3); at(x, (px + 0) * .62, py * .55, Math.atan2(px, -py) + 1, .42, () => petal(x, 0, 90, 46, { base: '#3f6b37', mid: '#5f8f4c', tip: '#7fae66', shape: 'point' })); });
      [[-70, -35], [66, -52], [58, 58]].forEach(([px, py]) => at(x, px, py, Math.atan2(px, -py), 1, () => petal(x, 0, 30, 14, { base: '#d96b8c', mid: '#f7c4d0', tip: '#fff3f5' })));
      [[-30, -46, 36], [30, -20, 40], [-44, 22, 38], [14, 40, 36], [8, -68, 28], [-2, -4, 42]].forEach(([px, py, s]) =>
        at(x, px, py, r(), 1, () => floret(x, r, s, 5 + (r() > .5 ? 1 : 0), { base: '#f3edc8', mid: '#fffef6', tip: '#ffffff', shape: 'oval', edge: 'rgba(130,120,80,.4)' }, '#dcc03a')));
    }],
    ['Kalanchoe', (x, r) => {
      [[-1.9, 1], [1.9, 1], [3.14, .9]].forEach(([a, s]) => petal(x, a, 96 * s, 70, { base: '#3e6b3d', mid: '#57874b', tip: '#74a35f', shape: 'frill', ruffle: .07, veins: 3 }));
      cluster(r, 27, 68).forEach(([px, py]) => at(x, px, py - 10, 0, 1, () =>
        floret(x, r, 19, 4, { base: '#c93a0c', mid: '#f4651c', tip: '#ff9a3d', shape: 'point', veins: 1 }, '#f2b50f')));
    }],
    ['Lily', (x, r) => {
      const o = { base: '#f8f0d4', mid: '#f27ea6', tip: '#fbd3df', shape: 'point', veins: 3 };
      const spots = a => { x.save(); x.rotate(a); for (let i = 0; i < 16; i++) dot(x, (r() - .5) * 22, -18 - r() * 42, 1.6, '#8e1243', '#b5285c'); x.restore(); };
      [1.047, 3.14, 5.236].forEach(a => { petal(x, a, 98, 40, o); spots(a); });
      [0, 2.094, 4.189].forEach(a => { petal(x, a, 98, 52, { ...o, curl: 9 }); spots(a); branch(x, 0, -10, 2, -45, 7, -88, 1.8, 'rgba(255,255,255,.8)'); });
      stamens(x, r, 6, .25, 4.6, 66, '#d6dd9a', '#8f3b12');
      branch(x, 0, 0, 22, -20, 26, -54, 3, '#b9c873'); dot(x, 26, -56, 6, '#6e8a2a', '#cbe07a');
    }],
    ['Magnolia', (x, r) => {
      const o = { base: '#a9316a', mid: '#f2bcd2', tip: '#fffafb', shape: 'round', veins: 5, vein: 'rgba(160,40,100,.22)', edge: 'rgba(120,30,80,.28)' };
      petal(x, -1.55, 94, 62, o); petal(x, 1.55, 94, 62, o); petal(x, 2.65, 82, 62, o); petal(x, -2.65, 82, 62, o);
      petal(x, -.75, 98, 64, o); petal(x, .75, 98, 64, o); petal(x, 0, 92, 60, o);
      stamens(x, r, 14, 0, 6, 28, '#c4566e', '#f4c66a');
      at(x, 0, 0, 0, 1, () => { for (let i = 0; i < 24; i++) { const a = r() * TAU, d = r() * 11; dot(x, Math.cos(a) * d * .7, Math.sin(a) * d - 4, 4, '#a9902f', '#f1df8f'); } });
    }],
    ['Narcissus', (x, r) => {
      const o = { base: '#eee4ae', mid: '#fffdf0', tip: '#ffffff', shape: 'point', veins: 5, vein: 'rgba(170,150,80,.3)', edge: 'rgba(140,120,60,.3)' };
      ring(x, r, 3, 98, 66, o, 1.047); ring(x, r, 3, 98, 68, o, 0);
      for (let i = 0; i < 16; i++) petal(x, i / 16 * TAU, 38, 19, { base: '#e07a00', mid: '#ffbe12', tip: '#f4620a', shape: 'round', veins: 1, edge: 'rgba(170,60,0,.25)' });
      dot(x, 0, 0, 19, '#d97700', '#ffd44a');
      stamens(x, r, 6, 0, 5, 14, '#fff0a8', '#f7b500');
    }],
    ['Orchid', (x, r) => {
      const o = { base: '#f8e6f4', mid: '#d566bd', tip: '#b13a9c', shape: 'oval', veins: 7, vein: 'rgba(110,0,90,.4)' };
      petal(x, 0, 90, 56, o); petal(x, -2.35, 90, 52, o); petal(x, 2.35, 90, 52, o);
      petal(x, -1.35, 96, 100, { ...o, shape: 'round' }); petal(x, 1.35, 96, 100, { ...o, shape: 'round' });
      const lip = { base: '#ffd83a', mid: '#b8127c', tip: '#8c0c63', shape: 'round', veins: 3 };
      petal(x, -2.2, 38, 28, lip); petal(x, 2.2, 38, 28, lip); petal(x, 3.1416, 62, 44, { ...lip, curl: 0, shape: 'frill' });
      for (let i = 0; i < 8; i++) dot(x, (r() - .5) * 14, 8 + r() * 14, 1.7, '#7a0a45', '#a5215f');
      dot(x, 0, -2, 11, '#e5b8dc', '#fff'); dot(x, 0, -8, 4, '#e8b200', '#fff0a0');
    }],
    ['Peony', (x, r) => {
      const c = (i) => ({ base: '#d8567e', mid: i < 2 ? '#f6a9be' : '#f08ba8', tip: i < 2 ? '#fde0e6' : '#fbc3d1', shape: 'frill', veins: 5, edge: 'rgba(150,30,70,.22)' });
      ring(x, r, 8, 98, 80, c(0)); ring(x, r, 8, 80, 66, c(1), .4); ring(x, r, 9, 60, 46, c(2), .15, .5); ring(x, r, 8, 42, 34, c(3), .6, .7); ring(x, r, 7, 26, 24, c(1), .3, .9);
      stamens(x, r, 11, 0, 6, 17, '#f7cf6a', '#f2b21c');
    }],
    ['Queen Anne’s Lace', (x, r) => {
      const heads = cluster(r, 24, 80);
      heads.forEach(([px, py]) => branch(x, 0, 82, px * .25, py * .6 + 22, px, py, 2, '#88a868'));
      heads.forEach(([px, py]) => cluster(r, 13, 17).forEach(([qx, qy]) => {
        branch(x, px, py + 5, px, py, px + qx, py + qy, .7, '#9ab87c');
        at(x, px + qx, py + qy, r(), 1, () => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; dot(x, Math.cos(a) * 3.1, Math.sin(a) * 3.1, 2.9, '#ded9c6', '#ffffff'); } dot(x, 0, 0, 1.4, '#c4b978', '#f3edc0'); });
      }));
      dot(x, 0, -4, 3.5, '#4a0f28', '#8d2a50');
    }],
    ['Red Rose', (x, r) => {
      const o = { base: '#5e0318', mid: '#b00d31', tip: '#e02a4d', shape: 'round', veins: 3, vein: 'rgba(255,150,170,.2)', edge: 'rgba(255,150,170,.55)' };
      ring(x, r, 5, 97, 108, o, 0); ring(x, r, 5, 78, 88, o, .63);
      let a = .3;
      for (let i = 0; i < 15; i++) { const k = 1 - i / 17; petal(x, a, 60 * k + 7, 68 * k + 5, { ...o, mid: i % 2 ? '#9d0828' : '#bd1238' }); a += 2.4; }
      x.strokeStyle = '#ec5572'; x.lineWidth = 2; x.lineCap = 'round'; x.beginPath();
      for (let t = 0; t < 10; t += .2) { const d = 1 + t * 1.25; const px = Math.cos(t) * d, py = Math.sin(t) * d * .85; t ? x.lineTo(px, py) : x.moveTo(px, py); }
      x.stroke();
    }],
    ['Sunflower', (x, r) => {
      const o = { base: '#e58600', mid: '#ffc107', tip: '#ffe14a', shape: 'point', veins: 3, vein: 'rgba(190,100,0,.45)' };
      ring(x, r, 21, 99, 28, o, .15); ring(x, r, 21, 91, 27, o, 0);
      disk(x, r, 46, '#2f1606', '#7a430f', 190, '#3b1d08', '#b4721f');
      x.strokeStyle = 'rgba(226,160,40,.8)'; x.lineWidth = 3; x.setLineDash([2, 4]); x.beginPath(); x.arc(0, 0, 42, 0, TAU); x.stroke(); x.setLineDash([]);
    }],
    ['Tulip', (x, r) => {
      const o = { base: '#f8c24a', mid: '#f0563f', tip: '#d81e4c', shape: 'point', veins: 7, vein: 'rgba(255,220,160,.3)' };
      x.save(); x.translate(0, 72);
      petal(x, 0, 165, 76, { ...o, mid: '#c92f35', tip: '#a81440' }); petal(x, -.36, 150, 72, o); petal(x, .36, 150, 72, o);
      petal(x, -.14, 138, 80, { ...o, shape: 'oval', curl: -10 }); petal(x, .2, 134, 76, { ...o, shape: 'oval', curl: 12 });
      dot(x, 0, -2, 11, '#4f7a40', '#a6c77f');
      x.restore();
    }],
    ['Ursinia', (x, r) => {
      const o = { base: '#c23c00', mid: '#f87a00', tip: '#ffb000', shape: 'round', veins: 5, vein: 'rgba(130,30,0,.45)' };
      ring(x, r, 13, 96, 42, o, 0, .04);
      for (let i = 0; i < 13; i++) petal(x, i / 13 * TAU, 46, 20, { base: '#2b0a18', mid: '#5d1430', tip: 'rgba(120,30,30,0)', veins: 0, edge: 'transparent' });
      disk(x, r, 22, '#1d0710', '#5b2137', 60, '#3a0f20', '#8c3b45');
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; dot(x, Math.cos(a) * 19, Math.sin(a) * 19, 2.6, '#e8a400', '#ffe766'); }
    }],
    ['Violet', (x, r) => {
      petal(x, 2.25, 80, 62, { base: '#4d8045', mid: '#689a55', shape: 'round' }); petal(x, -2.25, 80, 62, { base: '#4d8045', mid: '#689a55', shape: 'round' });
      const o = { base: '#efe6ff', mid: '#6a35c4', tip: '#8a5ae0', shape: 'round', veins: 3, vein: 'rgba(60,10,120,.4)' };
      x.save(); x.translate(0, -4);
      petal(x, -.5, 86, 74, { ...o, base: '#4a1f96' }); petal(x, .5, 86, 74, { ...o, base: '#4a1f96' });
      petal(x, -1.65, 80, 62, o); petal(x, 1.65, 80, 62, o);
      petal(x, 3.1416, 86, 80, { ...o, veins: 9, vein: 'rgba(40,0,90,.7)' });
      dot(x, -8, 1, 6, '#e9e2f5', '#fff'); dot(x, 8, 1, 6, '#e9e2f5', '#fff'); dot(x, 0, 4, 7, '#e88a00', '#ffd94a');
      x.restore();
    }],
    ['Wisteria', (x, r) => {
      branch(x, -75, -80, 0, -105, 80, -70, 6, '#7b6248');
      for (let i = 0; i < 12; i++) at(x, -70 + i * 13, -80 - Math.sin(i / 11 * Math.PI) * 10, (i % 2 ? 1 : -1) * 2.3, .4, () => petal(x, 0, 80, 38, { base: '#4f7d40', mid: '#79a75c', shape: 'point' }));
      [[-46, -82, .72], [44, -80, .8], [0, -86, 1]].forEach(([px, py, s]) => {
        branch(x, px, py, px + 8 * s, py + 80 * s, px - 2, py + 170 * s, 2);
        const n = 22;
        for (let i = 0; i < n; i++) {
          const t = i / n, side = i % 2 ? 1 : -1, size = (1 - t * .78) * s;
          at(x, px + side * (15 - t * 9) * s + (r() - .5) * 6, py + 10 + t * 165 * s, side * .35, size, () => {
            const light = t < .7;
            petal(x, 0, 19, 32, { base: light ? '#b49ae0' : '#8a6cc4', mid: light ? '#dccdf6' : '#a78bdb', tip: light ? '#f3ecff' : '#c2a9ea', shape: 'round', veins: 1 });
            petal(x, Math.PI - .45 * side, 17, 17, { base: '#7a55bd', mid: '#8c66cc', tip: '#6840a8', veins: 0 });
            dot(x, 0, 0, 3.4, '#d9c23a', '#fff6b0');
          });
        }
      });
    }],
    ['Xeranthemum', (x, r) => {
      const o = { base: '#a3447f', mid: '#dc8fc0', tip: '#f9e2f0', shape: 'point', veins: 1, vein: 'rgba(255,255,255,.75)', edge: 'rgba(130,40,100,.35)' };
      ring(x, r, 16, 98, 27, o, 0, .06); ring(x, r, 15, 82, 26, o, .2, .08); ring(x, r, 13, 63, 24, o, .05, .08);
      ring(x, r, 12, 40, 17, { ...o, base: '#8a2f68', mid: '#b9518f', tip: '#e59cc8' }, .3, .15);
      disk(x, r, 17, '#8a4a2c', '#e6b866', 45, '#a8652f', '#f7dc8c');
    }],
    ['Yarrow', (x, r) => {
      const heads = cluster(r, 17, 76);
      for (let i = 0; i < 9; i++) at(x, 0, 45, -2.2 + i * .55, 1, () => { branch(x, 0, 0, 6, -24, 2, -50, 1.6, '#789466'); for (let j = 1; j < 7; j++) { branch(x, 2, -j * 7, -6, -j * 7 - 2, -10, -j * 7 - 8, 1.2, '#86a272'); branch(x, 2, -j * 7, 10, -j * 7 - 2, 14, -j * 7 - 8, 1.2, '#86a272'); } });
      heads.forEach(([px, py]) => branch(x, 0, 90, px * .2, py * .5 + 25, px, py * .78, 2.4, '#7a9a5e'));
      heads.forEach(([px, py]) => cluster(r, 11, 18).forEach(([qx, qy]) =>
        at(x, px + qx, py * .78 + qy * .75, r(), 1, () => floret(x, r, 7.5, 5, { base: '#d99800', mid: '#f7c61e', tip: '#ffe462', veins: 0 }, '#c47f00'))));
    }],
    ['Zinnia', (x, r) => {
      [[18, 97, 34], [16, 79, 32], [14, 61, 28], [11, 43, 23]].forEach(([n, len, w], i) =>
        ring(x, r, n, len, w, { base: '#8f0a3c', mid: i % 2 ? '#e8246a' : '#f23c5e', tip: i % 2 ? '#ff6c96' : '#ff8a72', shape: 'round', veins: 3 }, i * .19, .07));
      disk(x, r, 19, '#6b0c24', '#b5243f', 30, '#8f1030', '#e04b55');
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r() * .2; at(x, Math.cos(a) * 15, Math.sin(a) * 15, r(), 1, () => floret(x, r, 7, 5, { base: '#f0a500', mid: '#ffd21f', tip: '#fff07a', shape: 'point', veins: 0 }, '#e08800')); }
    }]
  ];

  const names = F.map(f => f[0]);
  const cache = new Map();
  /* cached sprite; the flower fills a circle of radius size*0.45 */
  function sprite(i, size = 560) {
    const key = i + ':' + size;
    if (!cache.has(key)) {
      const c = OW.canvas(size, size), x = c.getContext('2d');
      x.translate(size / 2, size / 2); x.scale(size / 220, size / 220);
      F[i][1](x, OW.rng(100 + i * 17));
      cache.set(key, c);
    }
    return cache.get(key);
  }
  return { names, sprite };
})();
