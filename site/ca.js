// The coin's address at the top, as on Heartbeat: short, one click copies all of it. SIRCA(mint) puts it there. Before the coin exists the live site says so and shows none.
(() => {
  const a = document.getElementById('ca'); if (!a) return; const E = (c, x) => { const e = document.createElement('span'); if (c) e.className = c; e.textContent = x; return e; };
  const sh = E('num', ''), w = E('do', ''); let mint = '', t = 0; a.replaceChildren(E('', 'CA: '), sh, w);
  const put = (m) => { if (m === mint) return; mint = m || ''; sh.textContent = mint ? mint.slice(0, 4) + '…' + mint.slice(-4) : 'not launched yet'; w.textContent = mint ? 'copy' : ''; a.title = mint; a.className = mint ? 'on' : ''; };
  const copy = async (x) => { try { await navigator.clipboard.writeText(x); return true; } catch { /* an old browser, or a page inside an app */ } const f = document.createElement('textarea'); f.value = x; f.setAttribute('readonly', ''); f.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.append(f); f.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } f.remove(); return ok; };
  a.addEventListener('click', async (e) => { e.preventDefault(); if (!mint) return; const ok = await copy(mint); w.textContent = ok ? 'copied' : 'failed'; clearTimeout(t); t = setTimeout(() => { w.textContent = 'copy'; }, 1300); });
  mint = null; put(''); window.SIRCA = put; window.SIRCOPY = copy;
  // the recorded run on this PC has no coin: the same stand-in as in POST.md
  if (!window.SIRLIVE && /^(localhost|127\.)/.test(location.hostname)) put('A'.repeat(40) + 'pump');
})();
