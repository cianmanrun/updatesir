// Candles out of single trades. The rules are the ones of Heartbeat's chart (site/src/app.ts): a slot for every candle that has a trade, no gaps,
// the open is the close before it, a trade of next to nothing never sets a price, both scales hold still until the price or the volume leaves them.
// charttest.mjs runs Heartbeat's own code next to this one on the same trades: every candle and every number of the view has to be the same.
//   const c = new Chart(canvas, { tf: 1, live: true, small: false, cap: (v) => '312 SOL' })
//   c.set(trades)            trades: [[ms, cap, SOL, 1 bought / 0 sold, wallet], ...] oldest first. many trades of one second as one: [ms, last cap, SOL, 1 / 0, '', highest cap, lowest cap, first cap, SOL bought, how many trades]
//   c.refill(trades)         the same coin with older trades in front: the view, the timeframe and a kept candle stay where they are
//   c.push(trade)            c.mark({ t, up: 1 below the candle / 0 above, kind: 'in' | 'out' | 'hit' | 'cut' | 'bag', text, id })
//                            a purchase of the agents ('bag') has n and who as well: when there are more of them than words fit, neighbours become one mark with the sum. c.view1() / c.look(v): the same view in another chart of the same coin
//   c.red(t, n)              n wallets infected in that moment: the red part of the bars at the bottom
//   c.on = (candle | null)   which candle is under the pointer or kept by a click (a second click or Escape lets it go, c.keep(null) too), c.touched: somebody has moved it by hand, c.pick = (mark) a mark was clicked
(() => {
  const BASE = 9, STAGES = [2.667, 1.778, 1.333], DUST = .001, STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400], p2 = (n) => String(n).padStart(2, '0');
  const COL = { fg: '#ececec', up: '#ececec', down: '#6b6b6b', vol: '#333', red: '#ff4136', yellow: '#ffd400', faint: '#6a6a6a', dim: '#9a9a9a', bg: '#000' }, FONT = '"Lucida Console",Monaco,"DejaVu Sans Mono",monospace';
  const ALL = new Set(); let last = 0, asked = false;
  const frame = (t) => { asked = false; const dt = Math.min(64, t - last || 16); last = t; let more = false; for (const c of ALL) if (c.live && c.seen()) more = c.draw(dt, t) || more; if (more || [...ALL].some((c) => c.live)) again(); };
  const again = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };

  class Chart {
    constructor(cv, o = {}) {
      Object.assign(this, { cv, g: cv.getContext('2d'), tf: 1, small: false, live: true, cap: (v) => Math.round(v).toLocaleString('en-US'), clock: null, padL: o.small ? 4 : 28, padR: o.small ? 46 : 84, T: [], M: [], R: new Map() }, o);
      cv.chart = this; this.C = []; this.drawn = []; this.ver = 0; this.sight = true; this.view(); this.size(); this.eyes = [new ResizeObserver(() => { this.size(); this.draw(16, performance.now()); })]; /* what is scrolled away is not drawn */ if (window.IntersectionObserver) this.eyes.push(new IntersectionObserver((L) => { this.sight = L.at(-1).isIntersecting; }, { rootMargin: '240px' })); for (const e of this.eyes) e.observe(cv); if (!this.small && this.live) this.hands(); ALL.add(this); again();
    }
    gone() { ALL.delete(this); if (this.key) document.removeEventListener('keydown', this.key); for (const e of this.eyes) e.disconnect?.(); }
    seen() { return this.sight && this.cv.isConnected && this.cv.offsetParent !== null; }
    size() { this.ver++; this.dpr = window.devicePixelRatio || 1; this.W = this.cv.clientWidth; this.H = this.cv.clientHeight; this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr); }
    view() { Object.assign(this, { step: BASE, stepD: NaN, ri: 0, riD: NaN, auto: true, zoom: null, drag: null, hx: -1, hy: -1, yLo: NaN, yHi: NaN, tLo: NaN, tHi: NaN, waste: 0, vMax: 0, vT: 0, vW: 0, rMax: 0, rT: 0, rW: 0, dC: 0, act: 0, wait: false, kept: -1 }); }
    // ---- trades into candles
    slot(t) { return Math.floor(t / 1000 / this.tf); }
    add(x) {
      const C = this.C, s = this.slot(x[0]); let c = C.at(-1); const px = x[2] < DUST && c ? c.c : x[1] || c?.c; if (!px) return; const up = x[5] || px, dn = x[6] || px; this.ver++;
      if (!c || c.s < s) { const o = c ? c.c : x[7] || px, j = C.length; C.push(c = { s, o, h: Math.max(o, up), l: Math.min(o, dn), c: px, v: 0, b: 0, n: 0, r: 0, m: [], k: [] }); if (this.ready) { this.dC = o; if (!this.auto && this.ri < j && this.ri >= j - 1 - 1e-6) { if (this.hx >= 0 || this.drag) this.wait = true; else this.ri = j; } } }
      else { if (up > c.h) c.h = up; if (dn < c.l) c.l = dn; }
      c.c = px; c.v += x[2]; if (x[3]) c.b += x[8] ?? x[2]; c.n += x[9] ?? 1; c.k.push(x);
    }
    set(T, M = this.M) { this.touched = false; this.T = T; this.M = M; this.build(); this.view(); this.ready = true; this.auto = this.W > 20 ? this.C.length * BASE < this.W - this.padL - this.padR : null; this.ri = this.C.length - 1; this.dC = this.C.at(-1)?.c || 0; if (!this.live) this.draw(1e4, 0); }
    refill(T, M = this.M) { const n = this.C.length, kept = this.kept; this.T = T; this.M = M; this.ready = false; this.build(); this.ready = true; if (this.auto !== false) { this.view(); this.ri = this.C.length - 1; } else { const d = this.C.length - n; this.ri += d; if (this.riD === this.riD) this.riD += d; if (this.zoom) this.zoom.p += d; if (this.drag) this.drag.r += d; } this.kept = kept; this.dC = this.C.at(-1)?.c || 0; }
    build() { this.ver++; this.C = []; for (const x of this.T) this.add(x); for (const m of this.M) this.put(m); for (const [t, n] of this.R) { const c = this.at(t); if (c) c.r += n; } }
    push(x) { this.T.push(x); this.add(x); }
    // the candle a moment belongs to: the last one that had begun by then
    at(t) { const s = this.slot(t), C = this.C; let lo = 0, hi = C.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].s <= s) { r = m; lo = m + 1; } else hi = m - 1; } return C[r] || C[0]; }
    put(m) { this.ver++; const c = this.at(m.t); if (c) c.m.push(m); }
    mark(m) { if (m.text === undefined) m.text = ''; this.M.push(m); this.put(m); }
    red(t, n) { this.ver++; this.R.set(t, (this.R.get(t) || 0) + n); const c = this.at(t); if (c) c.r += n; }
    frameOf(tf) { this.tf = tf; this.ready = false; this.build(); this.view(); this.ready = true; this.auto = this.W > 20 ? this.C.length * BASE < this.W - this.padL - this.padR : null; this.ri = this.C.length - 1; this.dC = this.C.at(-1)?.c || 0; }
    find(s) { const C = this.C; let lo = 0, hi = C.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].s === s) return m; if (C[m].s < s) lo = m + 1; else hi = m - 1; } return -1; }
    keep(s) { this.kept = s ?? -1; }
    // what somebody looks at, for a chart that takes this one's place
    view1() { return { tf: this.tf, auto: this.auto, step: this.step, at: this.C[Math.round(this.ri)]?.s, off: this.ri - Math.round(this.ri), kept: this.kept, touched: this.touched }; }
    look(v) { if (this.tf !== v.tf) this.frameOf(v.tf); this.kept = v.kept; this.touched = v.touched; if (v.auto) return; this.auto = false; this.step = this.stepD = v.step; const i = this.C.indexOf(this.at(v.at * this.tf * 1000)); this.ri = this.riD = (i < 0 ? this.C.length - 1 : i) + v.off; }
    toLive() { this.ri = this.C.length - 1; this.wait = false; }
    // ---- drag, wheel, pointer: 1:1 with the hand
    hands() {
      const cv = this.cv, own = () => { this.touched = true; if (this.auto) { this.auto = false; this.step = this.stepD; this.ri = this.riD; } }, X = (e) => e.clientX - cv.getBoundingClientRect().left, leave = () => { this.hx = this.hy = -1; if (this.wait) this.toLive(); };
      // two fingers zoom around the point between them, what the wheel does with a mouse
      const F = new Map(), wide = () => { const [a, b] = [...F.values()]; return { d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 }; }; let pinch = null;
      cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); if (pinch) { if (F.size !== 2 || !F.has(e.pointerId)) return; F.set(e.pointerId, { x: e.clientX, y: e.clientY }); const w = wide(), x = w.x - r.left; this.zoom = { x, p: this.riD - (this.W - this.padR - x) / this.stepD }; this.step = Math.max(2.5, Math.min(40, pinch.step * w.d / pinch.d)); this.wait = false; this.act = performance.now(); return; } this.hx = e.clientX - r.left; this.hy = e.clientY - r.top; const d = this.drag; if (d) { if (!d.moved && Math.abs(e.clientX - d.x) > 3) { d.moved = true; own(); d.r = this.ri; d.x = e.clientX; this.zoom = null; this.wait = false; } if (d.moved) { this.ri = d.r - (e.clientX - d.x) / this.stepD; this.act = performance.now(); } } });
      cv.addEventListener('pointerleave', () => { if (!this.drag) leave(); });
      cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { F.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (F.size === 2) { own(); this.drag = null; this.hx = this.hy = -1; pinch = { d: wide().d, step: this.step }; cv.setPointerCapture(e.pointerId); return; } if (F.size > 2) return; } this.drag = { x: e.clientX, r: this.ri, moved: false }; cv.setPointerCapture(e.pointerId); });
      const end = (e) => { F.delete(e.pointerId); if (pinch) { if (!F.size) pinch = null; this.drag = null; this.hx = this.hy = -1; return; } const d = this.drag, at = [this.hx, this.hy]; this.drag = null; if (!d) return; const n = this.C.length; if (e.pointerType === 'touch') leave(); if (d.moved) { if (this.ri < n - 1 && this.ri >= n - 2) this.ri = n - 1; return; } if (e.type !== 'pointerup') return; const m = this.pick && this.near(...at); if (m) return void this.pick(m); if (!this.on) return; if (this.kept >= 0) return void (this.kept = -1); const i = Math.round(this.riD - (this.W - this.padR - X(e)) / this.stepD + .5); if (i >= 0 && i < n) this.kept = this.C[i].s; };
      this.key = (e) => { if (e.key === 'Escape') this.kept = -1; }; document.addEventListener('keydown', this.key);
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('dblclick', () => this.toLive());
      cv.addEventListener('wheel', (e) => { e.preventDefault(); own(); const x = X(e); this.zoom = { x, p: this.riD - (this.W - this.padR - x) / this.stepD }; this.step = Math.max(2.5, Math.min(40, this.step * Math.exp(-e.deltaY * .0016))); this.wait = false; this.act = performance.now(); }, { passive: false });
    }
    near(x, y) { let b = null, d = 14; for (const [mx, my, m] of this.drawn || []) { const q = Math.hypot(mx - x, my - y); if (q < d) { d = q; b = m; } } return b; }
    // ---- drawing
    draw(dt, now) {
      const { g, W, H, C, small } = this, n = C.length;
      // a small chart is painted again only when something in it changed, as the coins on Heartbeat's page
      if (small && this.live) { const k = this.ver + ':' + this.most + ':' + this.crowd; if (n && k === this.told && this.dC === C[n - 1].c) return true; this.told = k; }
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, W, H); if (!n || W < 20) return false;
      if (this.auto === null) this.auto = n * BASE < W - this.padL - this.padR; const xr = W - this.padR, av = xr - this.padL, drag = this.drag, moving = !!drag && drag.moved, ease = this.live && this.ready ? (ms) => 1 - Math.exp(-dt / ms) : () => 1;
      const tc = C[n - 1].c; this.dC += (tc - this.dC) * ease(45); if (Math.abs(tc - this.dC) < tc * 1e-7) this.dC = tc;
      if (small) { this.step = Math.max(2.4, Math.min(this.crowd ? 11 : 9, av / Math.max(24, Math.min(n, this.most || 90)))); if (this.fill && n > 1) this.step = Math.max(2.4, Math.min(26, av / n)); /* whole pixels: every candle and every gap has the same width */ this.step = Math.max(2, Math.floor(this.step * this.dpr) / this.dpr); this.stepD = this.step; this.riD = this.ri = n * this.step < av ? av / this.step - 1 : n - 1; }
      else {
        if (this.auto) { if (n * BASE >= av) { this.auto = false; this.step = BASE; this.ri = n - 1; } else { this.step = BASE; for (const m of STAGES) if ((n + 1) * BASE * m <= av) { this.step = BASE * m; break; } } }
        if (!(this.stepD === this.stepD)) this.stepD = this.step; else this.stepD += (this.step - this.stepD) * ease(this.zoom ? 60 : 150);
        if (this.auto) this.ri = this.riD = av / this.stepD - 1;
        else if (this.zoom) { this.ri = this.riD = this.zoom.p + (xr - this.zoom.x) / this.stepD; if (Math.abs(this.stepD - this.step) < .02) { this.stepD = this.step; this.zoom = null; } }
        else { this.ri = Math.max(Math.min(2, n - 1), Math.min(this.ri, n - 1 + .85 * av / this.stepD)); if (drag || !(this.riD === this.riD)) this.riD = this.ri; else { this.riD += (this.ri - this.riD) * ease(85); if (Math.abs(this.ri - this.riD) < .002) this.riD = this.ri; } }
      }
      const { stepD, riD } = this, X = (i) => xr - (riD - i) * stepD - stepD / 2, i1 = Math.min(n - 1, Math.ceil(riD + (W - xr) / stepD)), i0 = Math.max(0, Math.floor(riD - xr / stepD) - 1);
      const vol = small ? Math.round(H * .16) : this.R.size ? Math.max(84, Math.min(190, Math.round(H * .34))) : Math.max(H < 300 ? 34 : 70, Math.min(150, Math.round(H * .2))), foot = small ? 2 : 24, top = small ? (this.crowd ? 22 : 2) : 12, mp = small ? 13 : H < 300 ? 10 : H < 380 ? 22 : 34, box = H - top - vol - foot - (small ? 2 : 8);
      let lo = Infinity, hi = -Infinity, vn = 0, rn = 0; for (let i = i0; i <= i1; i++) { const c = C[i]; if (c.l < lo) lo = c.l; if (c.h > hi) hi = c.h; if (c.v > vn) vn = c.v; if (c.r > rn && X(i) + stepD / 2 > 0) rn = c.r; } if (i1 < i0) lo = hi = tc;
      const r = Math.max(hi - lo, hi * .002), acting = moving || !!this.zoom || now - this.act < 350;
      if (!(this.tLo === this.tLo) || small) { const q = small ? .1 : .15; this.tHi = this.yHi = hi + r * q; this.tLo = this.yLo = lo - r * q; this.waste = 0; this.vT = this.vMax = vn * 1.1; this.rT = this.rMax = rn * 1.1; }
      else { if (acting) { this.tHi = hi + r * .15; this.tLo = lo - r * .15; this.vT = vn * 1.1; this.rT = rn * 1.1; this.waste = this.vW = this.rW = 0; } else if (hi > this.tHi || lo < this.tLo) { if (hi > this.tHi) this.tHi = hi + r * .22; if (lo < this.tLo) this.tLo = lo - r * .22; this.waste = 0; } else if (this.tHi - this.tLo > 2.4 * r) { this.waste += dt; if (this.waste > 3500) { this.tHi = hi + r * .15; this.tLo = lo - r * .15; this.waste = 0; } } else this.waste = 0;
        if (!acting) { /* the bars keep their scale too, until one does not fit or all of them have been small for a while */ if (vn > this.vT) { this.vT = vn * 1.1; this.vW = 0; } else if (vn < this.vT * .4) { this.vW += dt; if (this.vW > 3500) { this.vT = vn * 1.15; this.vW = 0; } } else this.vW = 0; if (rn > this.rT) { this.rT = rn * 1.1; this.rW = 0; } else if (rn < this.rT * .4) { this.rW += dt; if (this.rW > 3500) { this.rT = rn * 1.15; this.rW = 0; } } else this.rW = 0; }
        const k = ease(acting ? 90 : 200); this.yLo += (this.tLo - this.yLo) * k; this.yHi += (this.tHi - this.yHi) * k; this.vMax += (this.vT - this.vMax) * k; this.rMax += (this.rT - this.rMax) * k; }
      const { yLo, yHi } = this, span = box - 2 * mp, Y = (p) => top + mp + (yHi - p) / (yHi - yLo) * span, bw = Math.max(1, Math.round(stepD * .72)), base = H - foot, ms = small ? 7 : Math.max(6, Math.min(11, stepD * .85));
      const held = this.kept >= 0 ? this.find(this.kept) : -1, idx = this.kept >= 0 ? held : this.hx >= 0 && !moving ? Math.round(riD - (xr - this.hx) / stepD + .5) : -1, hov = idx >= i0 && idx <= i1 ? idx : -1, told1 = held >= 0 ? held : hov; if (this.on && (told1 < 0 ? null : C[told1]) !== this.hov) { this.hov = told1 < 0 ? null : C[told1]; this.on(this.hov, held >= 0); }
      if (hov >= 0) { g.fillStyle = held >= 0 ? '#ffffff20' : '#ffffff14'; g.fillRect(Math.round(X(hov) - stepD / 2), 0, Math.ceil(stepD), H - 4); }
      // bars at the bottom: SOL traded in grey, wallets infected in red in front of them, each with a scale of its own
      let cell = 0, cols = 1; if (rn) for (cell = 8; cell >= 3; cell--) { cols = Math.floor((bw + 1) / cell); if (cols && Math.ceil(rn / cols) * cell <= vol) break; } if (cell < 3) cell = 0; let told = -1e9; const tell = (c, i, y) => { if (c.r < 10 || X(i) - told < 24) return; told = X(i); g.font = `11px ${FONT}`; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.fillStyle = COL.red; g.fillText(c.r, X(i), y - 5); g.textAlign = 'left'; };
      for (let i = i0; i <= i1; i++) { const c = C[i], x0 = Math.round(X(i) - bw / 2), h = this.vMax > 0 && c.v > 0 ? Math.max(1.5, c.v / this.vMax * vol) : 0; if (h) { g.fillStyle = rn ? '#262626' : COL.vol; g.fillRect(x0, base - h, bw, h); } if (c.r && cell) { const q = Math.min(cols, c.r), w0 = x0 + Math.floor((bw - cols * cell + 1) / 2); g.fillStyle = COL.red; if (cell < 4) for (let j = 0; j < c.r; j++) g.fillRect(w0 + j % cols * cell, base - (Math.floor(j / cols) + 1) * cell + 1, cell - 1, cell - 1); else { g.beginPath(); for (let j = 0; j < c.r; j++) { const x = w0 + j % cols * cell + (cell - 1) / 2, y = base - (Math.floor(j / cols) + 1) * cell + 1 + (cell - 1) / 2; g.moveTo(x + cell / 2 - .3, y); g.arc(x, y, cell / 2 - .3, 0, 7); } g.fill(); } tell(c, i, base - Math.max(h, Math.ceil(c.r / cols) * cell)); } else if (c.r) { const q = Math.max(2, c.r / this.rMax * vol * .8), w = Math.max(1, Math.round(bw * .5)); g.fillStyle = COL.red; g.fillRect(x0 + Math.round((bw - w) / 2), base - q, w, q); tell(c, i, base - Math.max(h, q)); } }
      for (let i = i0; i <= i1; i++) { const c = C[i], x0 = Math.round(X(i) - bw / 2), k = i === n - 1 ? this.dC : c.c, up = k >= c.o, yo = Y(c.o), yc = Y(k), y1 = Math.min(yo, yc), h = Math.max(1, Math.abs(yc - yo)), xm = x0 + (bw >> 1) + .5, yh = Y(c.h), yl = Y(c.l); g.fillStyle = g.strokeStyle = up ? COL.up : COL.down; g.lineWidth = 1; if (yl - yh > h + .5) { g.beginPath(); g.moveTo(xm, yh); g.lineTo(xm, yl); g.stroke(); } g.fillRect(x0, y1, bw, h); }
      // marks
      this.drawn = []; const lane = []; g.font = `${small ? 10 : 11}px ${FONT}`; g.textBaseline = 'middle';
      if (this.crowd) { const s = small ? 6 : 8, end = base - 2, late = []; for (let i = i0; i <= i1; i++) { const c = C[i]; if (!c.m.length) continue; const x = X(i); let dn = Y(c.l) + 4 + s / 2, up = Y(c.h) - 4 - s / 2; for (const m of c.m) { let y; if (dn < end) { y = dn; dn += s + 1; } else if (up > top) { y = up; up -= s + 1; } else continue; (m.kind === 'in' ? late : this.drawn).push([x, y, m]); } } this.drawn.sort((a, b) => (a[2].kind === 'hit') - (b[2].kind === 'hit')); this.drawn.push(...late); for (const [x, y, m] of this.drawn) this.shape(m, x, y, m.kind === 'in' ? s + 3 : s + 1); }
      else for (let i = i0; i <= i1; i++) { const c = C[i]; if (!c.m.length) continue; const x = X(i), yb = Y(c.l) + 7 + ms / 2, ya = Y(c.h) - 7 - ms / 2; let kb = 0, ka = 0; for (const m of c.m) { if (m.kind === 'bag') { lane.push([x, Y(c.l), m]); continue; } const q = m.up ? kb++ : ka++; if (q > 5) continue; const y = m.up ? yb + q * (ms + 3) : ya - q * (ms + 3); this.shape(m, x, y, ms); this.drawn.push([x, y, m]); } }
      // many purchases of the agents close together: neighbours become one mark that says the sum. it stands at the first of them, so it holds still while more come
      if (!small && lane.length) { const room = 3 * av / 230; this.packed = lane.length > (this.packed ? .6 : 1) * room; if (this.packed) { let k = 1; for (const v of [2, 5, 10, 20, 50, 100, 200, 500]) if (k * stepD * 3 < 230) k = v; const Q = new Map(); for (const [x, y, m] of lane) { const i = Math.floor(Math.round(riD - (xr - x) / stepD + .5) / k), q = Q.get(i); if (!q) Q.set(i, { x, y, n: m.n || 0, who: m.who, L: [m] }); else { q.n += m.n || 0; if (q.who !== m.who) q.who = null; q.L.push(m); } } lane.length = 0; for (const q of Q.values()) lane.push([q.x, q.y, q.L.length === 1 ? q.L[0] : { t: q.L[0].t, up: 1, kind: 'bag', L: q.L, text: q.n < 20 ? '' : `${q.who || 'agents'} bought for ${q.n.toLocaleString('en-US')} wallets` }]); } }
      // words next to a mark, only where there is room
      const boxes = [], rows = [-1e9, -1e9, -1e9]; if (i1 === n - 1) { const t = this.cap(this.dC).length * (small ? 6.7 : 7.9), x = Math.min(W - t - 2, X(n - 1) + stepD / 2 + (small ? 5 : 10)); boxes.push([x, x + t, Y(this.dC)]); } lane.sort((a, b) => !a[2].text - !b[2].text || a[0] - b[0]); for (const [x, yl, m] of lane) { const w = m.text ? ms + 4 + g.measureText(m.text).width : ms, q = m.text ? rows.findIndex((r) => x - ms > r + 6) : -1, y = top + box - 7 - Math.max(0, q) * 16; if (q < 0) { this.shape(m, x, yl + 6 + ms / 2, ms); continue; } rows[q] = x + w; if (y - ms > yl + 6) { g.strokeStyle = COL.faint; g.lineWidth = 1; g.setLineDash([1, 3]); g.beginPath(); g.moveTo(Math.round(x) + .5, yl + 4); g.lineTo(Math.round(x) + .5, y - ms); g.stroke(); g.setLineDash([]); } this.shape(m, x, y, ms); this.drawn.push([x, y, m]); }
      for (const [x, y, m] of [...this.drawn].reverse()) { if (!m.text) continue; const w = g.measureText(m.text).width; let tx = x + ms; if (tx + w > W - 2) tx = x - ms - w; if (boxes.some(([a, b, c]) => tx < b + 6 && tx + w > a - 6 && Math.abs(y - c) < 13)) continue; boxes.push([tx, tx + w, y]); g.fillStyle = '#000c'; g.fillRect(tx - 2, y - 7, w + 4, 14); g.fillStyle = m.kind === 'hit' ? COL.red : m.kind === 'bag' ? COL.fg : COL.yellow; g.fillText(m.text, tx, y + .5); }
      // the last price next to the last candle
      if (i1 === n - 1) { g.font = `${small ? 11 : 13}px ${FONT}`; const t = this.cap(this.dC), y = Y(this.dC), x = Math.min(W - g.measureText(t).width - 2, X(n - 1) + stepD / 2 + (small ? 5 : 10)); g.fillStyle = COL.fg; g.fillText(t, x, Math.max(8, Math.min(H - 8, y))); }
      if (small) return true;
      { g.font = `11px ${FONT}`; g.fillStyle = COL.faint; g.textAlign = 'center'; const need = 150 / stepD * this.tf; let st = 86400; for (const v of STEPS) if (v >= need) { st = v; break; } let lx = -1e9; for (let i = Math.max(1, i0); i <= i1; i++) { if (Math.floor(C[i].s * this.tf / st) === Math.floor(C[i - 1].s * this.tf / st)) continue; const x = X(i); if (x < 40 || x > xr - 6 || x - lx < 76) continue; lx = x; g.fillText(this.label(C[i].s * this.tf, st), x, H - 9); } g.textAlign = 'left'; }
      if (this.hx >= 0 && !moving && this.hy > top && this.hy < top + box) { const y = Math.round(this.hy) + .5, p = yHi - (this.hy - top - mp) / span * (yHi - yLo); g.strokeStyle = COL.faint; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(xr + 6, y); g.moveTo(Math.round(this.hx) + .5, top); g.lineTo(Math.round(this.hx) + .5, H - 4); g.stroke(); g.setLineDash([]); if (p > 0) { g.font = `12px ${FONT}`; const t = this.cap(p), w = g.measureText(t).width + 10; g.fillStyle = COL.fg; g.fillRect(W - w - 2, y - 10, w, 20); g.fillStyle = COL.bg; g.fillText(t, W - w + 3, y + .5); } }
      return true;
    }
    label(sec, st) { if (this.clock) return this.clock(sec); const d = new Date(sec * 1000), w = `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; return st >= 60 ? w.slice(0, 5) : w; }
    // in: it bought (a triangle that points up), out: it sold (down), hit: infected (a red dot), cut: left out (an empty ring), bag: an agent bought SIR for the airdrops
    shape(m, x, y, s) {
      const g = this.g, h = s / 2; g.beginPath(); if (m.kind === 'in') { g.moveTo(x, y - h); g.lineTo(x + h * 1.1, y + h); g.lineTo(x - h * 1.1, y + h); g.closePath(); } else if (m.kind === 'out') { g.moveTo(x, y + h); g.lineTo(x + h * 1.1, y - h); g.lineTo(x - h * 1.1, y - h); g.closePath(); } else g.arc(x, y, h * .85, 0, 6.2832);
      g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = COL.bg; g.stroke(); if (m.kind === 'cut') { g.lineWidth = 1.4; g.strokeStyle = COL.dim; g.stroke(); } else { g.fillStyle = m.kind === 'hit' ? COL.red : m.kind === 'bag' ? '#fff' : COL.yellow; g.fill(); }
    }
  }
  window.Chart = Chart; window.Chart.stepAll = (dt) => { for (const c of ALL) if (c.seen()) c.draw(dt, performance.now()); };
})();
