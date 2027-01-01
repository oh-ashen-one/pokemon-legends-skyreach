// Fast travel and save robustness, click handling, ball refunds and rebinding.
import fs from 'node:fs';
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '?play=1&story=1&save=1';
const OLD = JSON.parse(fs.readFileSync(new URL('../fixtures/oldsaves.json', import.meta.url)));
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx);
  const tr = await ev(async () => { await T.stage(3, 0); game.ui3.fast = false; dbg.tp(40, 470); game.openMenu('map'); const i = game.ui._ms.map.pois.findIndex(p => p.id === 'base'); game.ui._msel = i; game.ui._activate('travel');
    await new Promise(r => setTimeout(r, 100)); for (let k = 0; k < 100 && game.x.traveling; k++) await new Promise(r => setTimeout(r, 100));
    const ok = Math.hypot(game.player.pos.x + 8, game.player.pos.z - 242) < 3 && game.ui.fadeEl.style.opacity === '0';
    const w = game.x.warp; game.x.warp = async () => { throw new Error('test'); }; const cw = console.warn; console.warn = () => {}; await game.x.travel('base'); console.warn = cw; game.x.warp = w;
    return { ok, safe: game.ui.fadeEl.style.opacity === '0' && !game.x.traveling }; });
  check('fast travel to Base Camp arrives and clears the fade', tr.ok, tr); check('a failed warp never leaves a black screen', tr.safe);
  await page.route('**/models/*.glb', r => /pikachu|trainer|charizard/.test(r.request().url()) ? r.continue() : setTimeout(() => r.abort().catch(() => {}), 4000));
  const slow = await ev(async () => { game.adv.s.free = 1; game.x.s.found.forge = 1; const t = performance.now(); await game.x.travel('forge'); return { ms: performance.now() - t, o: game.ui.fadeEl.style.opacity }; });
  await page.unroute('**/models/*.glb');
  check('slow downloads hold the fade for only a few seconds', slow.ms < 6000 && slow.o === '0', slow);
  const ld = await ev(async OLD => { const out = {}; game.ui3.fast = true;
    for (const k in OLD) { localStorage.setItem('skyreach-save-v1', JSON.stringify(OLD[k])); await game.start('continue'); await T.run(0.5); out[k] = game.mode === 'play' && game.party.length === OLD[k].party.length; }
    game.save(); const s = JSON.parse(localStorage.getItem('skyreach-save-v1')); s.party.push({ id: 'missingno', level: 5 }); s.party[0].moves = ['nope']; s.party[0].hp = null; delete s.party[1].types; s.lead = 40; s.dex.ghostmon = { seen: true }; delete s.flags.x.ev; s.flags.adv.st = 99; delete s.inv;
    localStorage.setItem('skyreach-save-v1', JSON.stringify(s)); await game.start('continue'); await T.run(0.5); for (const t of ['party', 'bag', 'dex', 'journal', 'map']) game.openMenu(t); game.ui.closeMenu(); out.repaired = game.mode === 'play' && game.party[0].moves.length === 4 && game.lead < game.party.length; return out; }, OLD);
  check('old and damaged saves load', Object.values(ld).every(Boolean), ld);

  await ev(async () => { await T.stage(1, 0); game.adv.noAggro = true; dbg.tp(10, 150); dbg.clearNear(80); game.inv.poke = 10; game.ui3.closedAt = -1e9; await T.run(0.3); });
  await page.mouse.down(); await page.mouse.up(); check('a plain left click does not throw', await ev(() => game.inv.poke === 10 && !game.throwing));
  await page.mouse.down({ button: 'right' }); await ev(() => T.run(0.3)); await page.mouse.down(); await page.mouse.up();
  check('left click throws while aiming', await ev(() => game.inv.poke === 9)); await page.mouse.up({ button: 'right' });
  check('missed balls come back', await ev(async () => { await T.run(5); return game.inv.poke === 10 && !game.balls.length; }));
  await ev(async () => { await T.near('prof'); game.ui3.closedAt = -1e9; }); await page.mouse.down(); await page.mouse.up();
  check('left click talks to people', await ev(async () => { await T.run(0.2); return game.ui3.modal?.kind === 'talk'; }));
  await ev(() => T.talk(1)); await ev(() => T.run(0.3));

  await ev(() => game.openMenu('help')); await shot('controls', 400);
  check('controls page fits', await ev(() => { const r = document.querySelector('.pk-controls').getBoundingClientRect(), f = game.ui.mfoot.getBoundingClientRect(); return r.bottom <= f.top + 4; }));
  await page.click('[data-nav="bind:1"]'); await ev(() => { const m = game.ui3.modal; m.i = dbg.IN.ACTIONS.findIndex(a => a[0] === 'KeyC'); game.ui3.nav('ok'); }); await page.keyboard.press('KeyN'); await shot('rebind', 300);
  await page.keyboard.press('Escape'); await ev(() => { game.ui.closeMenu(); game.player.crouch = false; }); await page.keyboard.press('KeyN');
  check('rebound keys work and show in prompts', await ev(() => game.player.crouch && game.fmt('{C}') === 'N' && JSON.parse(localStorage.getItem('skyreach-keys')).keys.KeyC === 'KeyN'));
  await page.keyboard.press('KeyC'); check('the old key is released', await ev(() => game.player.crouch));
  check('conflicts swap', await ev(() => { dbg.IN.bindKey('KeyC', 'KeyE'); const ok = dbg.IN.BIND.keys.KeyE === 'KeyN'; dbg.IN.resetBinds(); game.player.crouch = false; return ok; }));
  await pad(ev); await ev(() => G.tap('Start')); await ev(() => { game.ui._setTab('help'); game.ui._focus('bind:1'); return G.tap('A'); }); await ev(() => G.tap('Down', 'A')); await ev(() => G.tap('Y'));
  check('controller buttons can be remapped', await ev(() => dbg.IN.BIND.pad.X === 'Y' && dbg.IN.BIND.pad.Y === 'X')); await shot('rebind_pad', 300);
  await ev(async () => { await G.tap('B', 'B'); await T.run(0.2); await G.tap('Y'); }); check('remapped button crouches', await ev(() => game.player.crouch));
  await ev(() => { dbg.IN.resetBinds(); G.off(); });
  done();
};
