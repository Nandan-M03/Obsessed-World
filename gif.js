'use strict';
/* Small looping GIF89a encoder for two-tone (paper + ink) artwork. No libraries. */
OW.gif = (() => {
  function lzw(pixels, minCode, out) {
    const CLEAR = 1 << minCode, END = CLEAR + 1;
    let size = minCode + 1, next = END + 1, dict = new Map(), bits = 0, nbits = 0, block = [];
    const flush = () => { if (block.length) { out.push(block.length, ...block); block = []; } };
    const emit = code => {
      bits |= code << nbits; nbits += size;
      while (nbits >= 8) { block.push(bits & 255); bits >>>= 8; nbits -= 8; if (block.length === 255) flush(); }
    };
    out.push(minCode); emit(CLEAR);
    let cur = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i], key = cur * 256 + k, found = dict.get(key);
      if (found !== undefined) { cur = found; continue; }
      emit(cur);
      if (next < 4096) {
        dict.set(key, next);
        if (next === (1 << size) && size < 12) size++;
        next++;
      } else { emit(CLEAR); dict = new Map(); size = minCode + 1; next = END + 1; }
      cur = k;
    }
    emit(cur); emit(END);
    if (nbits > 0) block.push(bits & 255);
    flush(); out.push(0);
  }

  /* width, height, paper [r,g,b], ink [r,g,b] */
  function create(width, height, paper, ink) {
    const LEVELS = 32, out = [];
    const word = v => out.push(v & 255, v >> 8 & 255);
    const text = s => { for (const c of s) out.push(c.charCodeAt(0)); };
    text('GIF89a'); word(width); word(height); out.push(0xF4, 0, 0);       /* 32 colour table */
    for (let i = 0; i < LEVELS; i++) for (let k = 0; k < 3; k++) out.push(Math.round(paper[k] + (ink[k] - paper[k]) * i / (LEVELS - 1)));
    out.push(0x21, 0xFF, 11); text('NETSCAPE2.0'); out.push(3, 1, 0, 0, 0); /* loop forever */
    const span = [0, 1, 2].reduce((s, k) => s + (ink[k] - paper[k]) ** 2, 0);
    return {
      /* rgba: ImageData.data, delay in milliseconds */
      add(rgba, delay) {
        const px = new Uint8Array(width * height);
        for (let i = 0; i < px.length; i++) {
          let t = 0; for (let k = 0; k < 3; k++) t += (rgba[i * 4 + k] - paper[k]) * (ink[k] - paper[k]);
          px[i] = Math.max(0, Math.min(LEVELS - 1, Math.round(t / span * (LEVELS - 1))));
        }
        out.push(0x21, 0xF9, 4, 4); word(Math.max(2, Math.round(delay / 10))); out.push(0, 0);
        out.push(0x2C); word(0); word(0); word(width); word(height); out.push(0);
        lzw(px, 5, out);
      },
      finish() { out.push(0x3B); return new Blob([new Uint8Array(out)], { type: 'image/gif' }); }
    };
  }
  return { create };
})();
