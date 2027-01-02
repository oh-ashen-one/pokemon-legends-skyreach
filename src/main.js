import { Game } from './game.js';
import { Demo } from './demo.js';
import { installDebug } from './debug.js';
import { detectQuality, QUALITIES } from './quality.js';
import { guardImages, guardGame } from './recover.js';
import { useScore4 } from './audio.js';
import { installGfx } from './gfx6.js';

const game = new Game(document.getElementById('game'), document.getElementById('ui'));
window.game = game; guardImages(); guardGame(game);
{
  // Real play runs the story campaign. Bare ?play=1, the classic jump links and the demo stay in free-roam sandbox mode.
  const q = game.params, jump = q.get('jump'), legacy = q.get('autoplay') === '1' || (q.get('play') === '1' && q.get('story') !== '1') || q.get('classic') === '1';
  game.storyMode = !legacy && !jump;
  game.stream = game.storyMode;
  useScore4(!legacy && q.get('x4') !== '0');
  if (!legacy && (!jump || game.params.get('quality') === null)) {
    let saved = null; try { saved = localStorage.getItem('skyreach-quality'); } catch {}
    if (!q.get('quality')) {
      game.settings.quality = QUALITIES.includes(saved) ? saved : detectQuality(game.world.renderer);
      // On patch.gg the host may ask for lighter graphics. A preset the player picked wins.
      const host = window.patch, lower = () => { const h = QUALITIES.indexOf(host?.quality); return h > QUALITIES.indexOf(game.settings.quality) ? host.quality : null; };
      if (!QUALITIES.includes(saved) && host) {
        game.settings.quality = lower() || game.settings.quality;
        host.addEventListener?.('qualitychange', () => { let own = null; try { own = localStorage.getItem('skyreach-quality'); } catch {} const l = !own && lower(); if (l) { game.settings.quality = l; game.world.setQuality(l); } });
      }
      if (game.settings.quality !== 'high') game.world.setQuality(game.settings.quality);
    }
    game.remember = !jump && q.get('play') !== '1';
  }
}
installGfx(game);
game.init().then(() => {
  installDebug(game); game.gfx.ready();
  const q = game.params;
  if (q.get('autoplay') === '1') {
    game.audio.unlock(); new Demo(game).start();
    if (q.get('wait') === '1') { // hold the first frame until a key press, so recording and audio start together
      game.step(1 / 30); game.world.post.fx.fade = 0; game.world.render(); game.manual = true; game.audio.setMuted(true);
      const hint = document.createElement('div'); hint.textContent = 'Press any key to start the demo';
      hint.style.cssText = 'position:fixed;left:0;right:0;bottom:4vh;text-align:center;color:#fff;font:700 18px sans-serif;text-shadow:0 2px 6px #000;z-index:9999'; document.body.append(hint);
      const go = () => { removeEventListener('keydown', go, true); removeEventListener('pointerdown', go, true); hint.remove(); document.body.style.cursor = 'none'; game.audio.unlock(); game.audio.setMuted(false); setTimeout(() => { game.manual = false; game.last = performance.now(); }, 1500); };
      addEventListener('keydown', go, true); addEventListener('pointerdown', go, true);
    }
  }
  else if (q.get('jump')) { game.noSave = true; game.noLock = q.get('lock') === '0'; game.start('new').then(() => game.x.jump(q.get('jump'))).then(() => { window.jumped = true; if (q.get('room')) game.coop.launch(); }); }
  else if (q.get('play') === '1') { game.noSave = q.get('save') !== '1'; game.noLock = q.get('lock') !== '1'; game.start('new').then(() => { if (q.get('room')) game.coop.launch(); }); }
  else { game.toTitle(); if (game.ui.coopOk) game.coop.launch(); }
  window.ready = true;
}).catch(e => { console.error(e); window.failed = String(e.stack || e); if (window.recover) window.recover('The game couldn’t start', 'Failed to start: ' + e.message, true); else { const el = document.getElementById('err'); el.style.display = 'block'; el.textContent = 'Failed to start: ' + e.message; } });
