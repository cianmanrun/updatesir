// The chart of the tab "SIR holders": everybody who holds SIR since the launch. White below = came on their own, red on top = infected. The whole time always fits the width.
//   const c = new Growth(canvas, { clock: (sec) => '01:23' })     c.feed(tf, [[regular, infected, infected in it], ...])   slot 0 begins with the launch, one slot is tf seconds
//   c.on = (slot | null, x, kept)     the pointer is over a slot, or one was clicked (kept)      c.keep(slot | null)
(() => {
  const TF = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 43200, 86400], FONT = '"Lucida Console",Monaco,"DejaVu Sans Mono",monospace', num = (v) => Math.round(v).toLocaleString('en-US');
  const nice = (x) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, x))); return Math.max(1, [1, 2, 5, 10].find((k) => k * p >= x) * p); };
  window.Growth = class {
    constructor(cv, o = {}) { Object.assign(this, { cv, g: cv.getContext('2d'), clock: o.clock || String, C: [], tf: 1, kept: -1, hx: -1, W: 0, H: 0 });
      const at = (e) => e.clientX - cv.getBoundingClientRect().left; cv.addEventListener('pointermove', (e) => { this.hx = at(e); this.draw(); }); cv.addEventListener('pointerleave', () => { this.hx = -1; this.draw(); }); cv.addEventListener('click', (e) => { const s = this.slot(at(e)); this.keep(s < 0 || s === this.kept ? null : s); }); }
    /** seconds a slot stands for, so that no slot is thinner than three pixels */
    static tfOf(sec, width) { return TF.find((t) => (sec / t + 1) * 3 <= width) || TF.at(-1); }
    get padR() { return this.H > 220 ? 62 : 0; } // on the whole window there is room for a scale
    slot(x) { const xr = this.W - this.padR; return x < 0 || x >= xr || !this.C.length ? -1 : Math.min(this.C.length - 1, Math.floor(x / xr * this.C.length)); }
    keep(s) { this.kept = s ?? -1; this.draw(); }
    feed(tf, L) { if (tf !== this.tf) this.kept = this.kept < 0 ? -1 : Math.floor(this.kept * this.tf / tf); this.tf = tf; this.C = L.map(([r, i, d], s) => ({ s, r, i, d })); }
    draw() {
      const { cv, g, C } = this, k = devicePixelRatio || 1, W = this.W = cv.clientWidth, H = this.H = cv.clientHeight, n = C.length; if (W < 60 || H < 40 || !n) return; if (cv.width !== Math.round(W * k) || cv.height !== Math.round(H * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
      const xr = W - this.padR, big = !!this.padR, B = H - 19, top = Math.max(1, ...C.map((c) => c.r + c.i)) * 1.04, X = (i) => Math.round(i / n * xr), Y = (v) => Math.round(v / top * B); g.font = `12px ${FONT}`;
      if (big) { const st = nice(top / Math.max(2, Math.floor(B / 60))); g.textBaseline = 'middle'; g.textAlign = 'left'; for (let v = st; v < top; v += st) { g.fillStyle = '#ffffff17'; g.fillRect(0, B - Y(v), xr, 1); g.fillStyle = '#9a9a9a'; if (B - Y(v) > 6) g.fillText(num(v), xr + 9, B - Y(v)); } }
      for (let i = 0; i < n; i++) { const c = C[i], x = X(i), w = X(i + 1) - x, a = Y(c.r), b = Y(c.r + c.i); g.fillStyle = '#ff4136'; g.fillRect(x, B - b, w, b - a); g.fillStyle = '#ececec'; g.fillRect(x, B - a, w, a); }
      const hov = this.kept >= 0 ? this.kept : this.slot(this.hx), c = C[hov] || null, mid = c ? (X(hov) + X(hov + 1)) / 2 : 0; if (c) { g.fillStyle = this.kept >= 0 ? '#ffffff' : '#ffffff8c'; const w = Math.max(2, X(hov + 1) - X(hov)), y = Y(c.r + c.i); g.fillRect(Math.round(mid - w / 2), 0, w, Math.max(0, B - y)); }
      const key = c ? [c.s, c.r, c.i, c.d, Math.round(mid), this.kept].join() : ''; if (key !== this.said) { this.said = key; this.on?.(c, mid, this.kept >= 0); }
      g.fillStyle = '#3d3d3d'; g.fillRect(0, B + 1, xr, 1); g.fillStyle = '#9a9a9a'; g.textBaseline = 'bottom'; g.textAlign = 'left'; g.fillText('launch', 0, H); g.textAlign = 'right'; g.fillText('now', xr, H); g.textAlign = 'center';
      if (!big) g.fillText('holders since launch', xr / 2, H); else { const need = 110 / xr * n * this.tf, s = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 21600, 43200, 86400, 172800, 604800].find((v) => v >= need) || 604800; for (let t = s; t < n * this.tf; t += s) { const x = t / this.tf / n * xr; if (x < 90 || x > xr - 70) continue; g.fillText(this.clock(t), x, H); } }
    }
  };
})();
