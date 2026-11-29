/* =====================================================================
   A small animated-GIF encoder for the time series animation (index.html, "Animation" box).
   GifEnc.encode({ width, height, frames: [ImageData], delay: ms, onProgress }) -> Promise<Blob>

   - One palette of up to 256 colours for the whole animation (median cut over a sample of the pixels
     of every frame), so colours do not flicker between frames; nearest-colour look-up through a
     6-bit-per-channel cache.
   - Later frames store only the rectangle that changed since the previous frame (the map and the
     graph's marker); the rest of the image stays from the frame before (disposal "do not dispose").
   - Loops forever; every frame shows for `delay` milliseconds (GIF counts in 1/100 s).
   Works frame by frame and yields to the page in between, so the page stays responsive.
   ===================================================================== */
(function () {
  "use strict";

  /* ---------- palette: median cut over sampled pixels ---------- */
  function buildPalette(frames, maxColours) {
    const target = 160000, sample = [];
    const per = Math.max(1, Math.floor(target / frames.length));
    frames.forEach(f => {
      const d = f.data, n = d.length / 4, step = Math.max(1, Math.floor(n / per));
      for (let i = 0; i < n; i += step) { const k = i * 4; sample.push((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); }
    });
    // exact colours first: flat images (white, text, lines) often have fewer than maxColours
    const uniq = new Map();
    for (const c of sample) { uniq.set(c, (uniq.get(c) || 0) + 1); if (uniq.size > 4096) break; }
    if (uniq.size <= maxColours) return [...uniq.keys()].map(c => [c >> 16 & 255, c >> 8 & 255, c & 255]);
    let boxes = [sample];
    while (boxes.length < maxColours) {
      // split the box with the widest channel range (weighted by its size)
      let best = -1, bestScore = -1, bestCh = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        let mn = [255, 255, 255], mx = [0, 0, 0];
        for (const c of b) {
          const r = c >> 16 & 255, g = c >> 8 & 255, bl = c & 255;
          if (r < mn[0]) mn[0] = r; if (r > mx[0]) mx[0] = r;
          if (g < mn[1]) mn[1] = g; if (g > mx[1]) mx[1] = g;
          if (bl < mn[2]) mn[2] = bl; if (bl > mx[2]) mx[2] = bl;
        }
        const rg = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]], ch = rg.indexOf(Math.max(...rg));
        const score = rg[ch] * Math.sqrt(b.length);
        if (score > bestScore) { bestScore = score; best = i; bestCh = ch; }
      });
      if (best < 0 || bestScore <= 0) break;
      const b = boxes[best], sh = 16 - bestCh * 8;
      b.sort((x, y) => ((x >> sh) & 255) - ((y >> sh) & 255));
      const mid = b.length >> 1;
      boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
    }
    return boxes.filter(b => b.length).map(b => {
      let r = 0, g = 0, bl = 0;
      for (const c of b) { r += c >> 16 & 255; g += c >> 8 & 255; bl += c & 255; }
      return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)];
    });
  }

  function makeMapper(pal) {
    const cache = new Int16Array(1 << 18).fill(-1);          // 6 bits per channel
    return (r, g, b) => {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let idx = cache[key];
      if (idx >= 0) return idx;
      let best = 0, bd = 1e9;
      for (let i = 0; i < pal.length; i++) {
        const p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
        const dd = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (dd < bd) { bd = dd; best = i; if (!dd) break; }
      }
      cache[key] = best;
      return best;
    };
  }

  /* ---------- output buffer ---------- */
  function Bytes() { this.a = new Uint8Array(1 << 20); this.n = 0; }
  Bytes.prototype.grow = function (k) { if (this.n + k > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } };
  Bytes.prototype.byte = function (v) { this.grow(1); this.a[this.n++] = v & 255; };
  Bytes.prototype.word = function (v) { this.byte(v); this.byte(v >> 8); };
  Bytes.prototype.str = function (s) { for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); };

  /* ---------- LZW (GIF variant), written in sub-blocks of up to 255 bytes ---------- */
  function lzw(out, pixels, minCode) {
    out.byte(minCode);
    const clear = 1 << minCode, eoi = clear + 1;
    let codeSize = minCode + 1, next = eoi + 1;
    const dict = new Map();
    let cur = 0, bits = 0;
    const block = new Uint8Array(255); let bn = 0;
    const flushByte = v => { block[bn++] = v; if (bn === 255) { out.byte(255); for (let i = 0; i < 255; i++) out.byte(block[i]); bn = 0; } };
    const emit = code => {
      cur |= code << bits; bits += codeSize;
      while (bits >= 8) { flushByte(cur & 255); cur >>>= 8; bits -= 8; }
    };
    emit(clear);
    let prefix = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i], key = prefix * 4096 + k;
      const found = dict.get(key);
      if (found !== undefined) { prefix = found; continue; }
      emit(prefix);
      if (next < 4096) {
        dict.set(key, next++);
        if (next > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {                                              // table full: start again
        emit(clear); dict.clear(); codeSize = minCode + 1; next = eoi + 1;
      }
      prefix = k;
    }
    emit(prefix); emit(eoi);
    if (bits > 0) flushByte(cur & 255);
    if (bn) { out.byte(bn); for (let i = 0; i < bn; i++) out.byte(block[i]); }
    out.byte(0);
  }

  const pause = () => new Promise(r => setTimeout(r, 0));

  async function encode({ width, height, frames, delay, onProgress }) {
    if (!frames.length) throw new Error("No frames to encode.");
    const pal = buildPalette(frames, 256), map = makeMapper(pal);
    while (pal.length < 256) pal.push([0, 0, 0]);
    const out = new Bytes();
    out.str("GIF89a"); out.word(width); out.word(height);
    out.byte(0xF7); out.byte(0); out.byte(0);                 // global colour table of 256 entries
    pal.forEach(([r, g, b]) => { out.byte(r); out.byte(g); out.byte(b); });
    out.str("!\xFF\x0BNETSCAPE2.0"); out.byte(3); out.byte(1); out.word(0); out.byte(0);   // loop forever
    const cs = Math.max(2, Math.round(delay / 10));
    let prev = null;
    for (let f = 0; f < frames.length; f++) {
      const d = frames[f].data, idx = new Uint8Array(width * height);
      for (let i = 0, k = 0; i < idx.length; i++, k += 4) idx[i] = map(d[k], d[k + 1], d[k + 2]);
      // the rectangle that changed since the previous frame (the whole image for the first)
      let x0 = 0, y0 = 0, x1 = width - 1, y1 = height - 1;
      if (prev) {
        x0 = width; y0 = height; x1 = -1; y1 = -1;
        for (let y = 0; y < height; y++) {
          const row = y * width;
          for (let x = 0; x < width; x++) if (idx[row + x] !== prev[row + x]) {
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          }
        }
        if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }               // identical frame: one pixel
      }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, sub = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) sub.set(idx.subarray((y0 + y) * width + x0, (y0 + y) * width + x0 + w), y * w);
      out.str("!\xF9"); out.byte(4); out.byte(0x04); out.word(cs); out.byte(0); out.byte(0);   // keep the previous frame below
      out.byte(0x2C); out.word(x0); out.word(y0); out.word(w); out.word(h); out.byte(0);
      lzw(out, sub, 8);
      prev = idx;
      if (onProgress) onProgress((f + 1) / frames.length);
      await pause();
    }
    out.byte(0x3B);
    return new Blob([out.a.subarray(0, out.n)], { type: "image/gif" });
  }

  window.GifEnc = { encode };
})();
