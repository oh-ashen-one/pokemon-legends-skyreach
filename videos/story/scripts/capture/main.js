import { Game } from 'game/game.js';
import { installDebug } from 'game/debug.js';
import { reseed } from 'game/util.js';
import { installClock } from './clock.js';
import { tapAudio, mixAudio } from './audio.js';
import { makeBot } from './bot.js';
import { script, CAST, SHINY } from '../../src/playthrough.js';
import { loadModels } from 'game/models.js';
import { DEX_ORDER, GOODS, BALLS } from 'game/data.js';
import NPCS from 'game/npcs.json';

let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const game = new Game(document.getElementById('game'), document.getElementById('ui'));
window.game = game;
let T = 0; const log = tapAudio(game.audio, () => T);
const flush = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };

game.init().then(async () => {
  installDebug(game); game.manual = true; game.noSave = true; game.noLock = true;
  await Promise.all(['800 20px "PK Nunito"', 'italic 800 20px "PK Nunito"', '20px "PK Logo"', '900 20px "PK Serif"'].map(f => document.fonts.load(f).catch(() => {})));
  await loadModels([...new Set(CAST), ...Object.keys(NPCS).map(n => '../npc/' + n)]);
  const goods = [...Object.values(GOODS), ...Object.values(BALLS)].map(o => o.icon).filter(Boolean);
  window.__imgs = await Promise.all([...DEX_ORDER.flatMap(i => ['art', 'icon'].map(k => `assets/img/${k}/${i}.webp`)), ...SHINY.map(i => `assets/img/shiny/${i}.webp`), ...Object.keys(NPCS).map(n => `assets/img/npc/${n}.webp`), ...goods].map(s => { const im = new Image(); im.src = s; return im.decode().then(() => im).catch(() => im); }));
  reseed(4242);
  const clock = installClock();
  game.ui.hideTitle(); game.ui._tstage = 'done'; game.mode = 'play'; game.ui.showHud(true); game.ui.fade(0, 0); game.world.post.fx.fade = 0;
  const bot = makeBot(game, () => T);
  const gen = script(bot, new URLSearchParams(location.search).get('only'));
  const render = game.world.render.bind(game.world); let draw = true; game.world.render = () => { if (draw) render(); };
  let wait = null, done = false;
  const R = window.rec = { marks: bot.marks, get t() { return T; }, get done() { return done; } };
  R.step = async (dt, d = true) => {
    draw = d; clock.tick(dt * 1000); await flush();
    for (let guard = 0; guard < 50 && !done; guard++) {
      if (wait) { wait.el += guard ? 0 : dt; if (wait.fn ? !(wait.fn() || wait.el >= wait.max) : wait.el < wait.s - 1e-6) break; if (wait.fn && wait.el >= wait.max && wait.name) console.log('TIMEOUT ' + wait.name + ' @' + T.toFixed(1)); }
      let r; try { r = gen.next(); } catch (e) { console.error('SCRIPT ' + e.stack); done = true; break; }
      if (r.done) { done = true; break; }
      wait = { el: 0, ...r.value }; await flush();
    }
    bot.update(dt); game.frame(dt); bot.post(dt); await flush(); clock.anims();
    T += dt;
  };
  R.mix = async () => { await fetch('/__log', { method: 'POST', body: JSON.stringify(log.filter(e => e.k === 'music' || e.k === 'jingle')) }); const b = await mixAudio(log, T); await fetch('/__audio', { method: 'POST', body: b }); return log.length; };
  window.ready = true;
}).catch(e => { window.failed = String(e.stack || e); });
