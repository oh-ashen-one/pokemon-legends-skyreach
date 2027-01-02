import { L, MAP_C, MAP_SIZE } from './terrain.js';

export function fieldMap(g, markers) {
  let el = g.fieldCanvas;
  if (!el) {
    el = g.fieldCanvas = document.createElement('canvas');
    el.className = 'pk-field-map';
    el.width = el.height = 320;
    el.setAttribute('aria-label','Local map. North is up. Gold marks your objective.');
    g.ui.hud.append(el);
  }
  el.hidden = !g.settings.minimap || !!(g.battle || g.cine || g.demo || g.player.aiming || g.ui3.open);
  if (el.hidden || performance.now() < (g.nextMap || 0)) return;
  g.nextMap = performance.now()+75;
  const c = el.getContext('2d'), p = g.player.pos;
  const scale = g.player.mountFly ? 0.7 : 1.65, span = MAP_SIZE * scale;
  c.fillStyle = '#264868'; c.fillRect(0,0,320,320);
  c.drawImage(g.mapCanvas, 160-span/2-(p.x-MAP_C.x)*scale,160-span/2-(p.z-MAP_C.z)*scale,span,span);
  c.save(); c.translate(160,160);
  for (const m of [...markers].reverse()) {
    if (m.dist*scale > 141 && !['goal','waypoint'].includes(m.kind)) continue;
    const r = Math.min(136,Math.max(['goal','waypoint'].includes(m.kind) ? 37 : 0,m.dist*scale)), x = -Math.sin(m.angle)*r, y = -Math.cos(m.angle)*r;
    c.beginPath(); c.arc(x,y,m.kind === 'goal' ? 15 : m.kind === 'waypoint' ? 14 : 8,0,Math.PI*2);
    c.fillStyle = m.kind === 'waypoint' ? '#24faff' : m.kind === 'goal' ? '#ffd141' : m.kind === 'camp' ? '#f57238' : '#62caff';
    c.fill(); c.strokeStyle='#162544'; c.lineWidth=4; c.stroke();
    if (m.kind === 'goal') { c.fillStyle='#162544'; c.font='bold 24px sans-serif'; c.textAlign='center'; c.fillText('!',x,y+8); }
  }
  c.rotate(-g.cam.yaw);
  c.beginPath(); c.moveTo(0,-24); c.lineTo(15,16); c.lineTo(0,10); c.lineTo(-15,16); c.closePath();
  c.fillStyle='#fff'; c.fill(); c.strokeStyle='#10274c'; c.lineWidth=5; c.stroke(); c.restore();
  c.textAlign='center'; c.font='900 25px sans-serif'; c.lineWidth=7; c.strokeStyle='#162544'; c.strokeText('N',160,29); c.fillStyle='white'; c.fillText('N',160,29);
}
