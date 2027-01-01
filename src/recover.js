// Keeps one bad frame, a lost graphics context or a failed image from breaking the session.

// Retry images that fail to load, then fall back to related art.
export function guardImages(root = document) {
  root.addEventListener('error', e => {
    const img = e.target; if (!(img instanceof HTMLImageElement)) return; const s = img.getAttribute('src'); if (!s || s.startsWith('data:')) return;
    const base = img._base && s.startsWith(img._base) ? img._base : (img._n = 0, img._base = s.split('?')[0]);
    img._n = (img._n || 0) + 1; img.style.visibility = 'hidden';
    if (img._n <= (img._alt ? 0 : 3)) { setTimeout(() => { if (img.getAttribute('src') === s) img.src = `${base}?r=${img._n}`; }, 300 * img._n * img._n); return; }
    const m = base.match(/img\/(icon|art|shiny)\/(.+)$/);
    if (m && !img._alt) { img._alt = 1; img._base = null; img.src = `assets/img/${m[1] === 'icon' ? 'art' : 'icon'}/${m[2]}`; return; }
    img._base = null; img.src = 'assets/img/poke-ball.png';
  }, true);
  root.addEventListener('load', e => { const img = e.target; if (img instanceof HTMLImageElement && img.style.visibility === 'hidden') img.style.visibility = ''; }, true);
}

export function guardGame(g) {
  g.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); g.lost = true; try { if (g.mode === 'play') g.save(); } catch {} window.recover?.('The graphics driver stopped', 'Your progress is saved. Reload to carry on, or use safe mode for lighter graphics.'); });
  g.canvas.addEventListener('webglcontextrestored', () => location.reload());
}
// Called when a frame throws. A few stray errors are skipped; a persistent one offers recovery.
export function frameError(g, e) {
  const now = performance.now(); g.errs = (g.errs || []).filter(t => now - t < 3000); g.errs.push(now);
  if (g.errs.length === 1) console.error(e);
  if (g.errs.length > 20 && !g.lost) { g.lost = true; window.recover?.('Something went wrong', 'The game hit an error it couldn’t get past. Your last save is safe. ' + (e?.message || ''), true); }
}
