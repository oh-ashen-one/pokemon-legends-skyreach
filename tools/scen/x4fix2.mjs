// Separate dodges, stable Pokédex thumbnails, and recovery from errors.
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1&save=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx);
  await ev(async () => { await T.stage(2, 0); if (game.adv.saga) game.adv.saga.noEvents = true; game.adv.noAggro = true; game.passive = true; await T.duel('snorlax', 20); await T.run(1); });
  await page.keyboard.press('Space');
  check('Space dodges only the Pokémon', await ev(() => game.ally.dodgeT > 0 && !(game.player.dodgeT > 0)));
  await ev(() => T.run(1.2)); await page.keyboard.press('KeyN');
  check('N rolls only the trainer', await ev(() => game.player.dodgeT > 0 && !(game.ally.dodgeT > 0)));
  await ev(() => { dbg.advance(0.1); }); check('both dodges show on the HUD', await ev(() => !game.ui.roll.hidden && !game.ui.dodge.hidden)); await shot('dodge', 1500);
  await ev(() => T.run(1.2)); await pad(ev); await ev(() => G.tap('L3')); check('L3 rolls the trainer on a controller', await ev(() => game.player.dodgeT > 0 && !(game.ally.dodgeT > 0))); await ev(() => { G.off(); game.endBattle('x'); game.passive = false; });
  await ev(() => game.openMenu('help')); await shot('controls', 400);
  check('controls page still fits', await ev(() => { const r = document.querySelector('.pk-controls').getBoundingClientRect(), f = game.ui.mfoot.getBoundingClientRect(); return r.bottom <= f.top + 4; }));

  await ev(() => { dbg.DATA.DEX_ORDER.forEach((id, i) => { if (i % 2) game.dex[id] = { seen: true, caught: i % 4 === 1, count: 1 }; }); game.openMenu('dex'); window.img0 = document.querySelector('.pk-dcell img'); for (let i = 0; i < 60; i++) game.ui._focus('d:' + (i * 5)); });
  await page.waitForFunction(() => [...document.querySelectorAll('.pk-dcell img')].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {});
  const D = await ev(() => { const l = [...document.querySelectorAll('.pk-dcell img')]; return { kept: l[0] === img0, bad: l.filter(i => !i.naturalWidth || i.getBoundingClientRect().height < 20).length, sel: document.querySelectorAll('.pk-dcell.sel').length, anim: (game.ui._focus('d:3'), document.querySelector('.pk-dcell').getAnimations().length) }; });
  check('thumbnails survive rapid browsing', D.kept && !D.bad && !D.anim && D.sel === 1, D); await shot('dex', 300);
  let n = 0; await page.route('**/img/icon/flaky.webp*', r => n++ < 1 ? r.abort() : r.fulfill({ path: 'assets/img/icon/pikachu.webp', contentType: 'image/webp' }));
  await ev(() => { window.fl = new Image(); fl.src = 'assets/img/icon/flaky.webp'; game.ui.el.append(fl); window.gone = new Image(); gone.src = 'assets/img/icon/nothing-here.webp'; game.ui.el.append(gone); });
  await page.waitForFunction(() => fl.naturalWidth > 0 && gone.naturalWidth > 0, null, { timeout: 15000 }).catch(() => {});
  check('failed images retry and fall back', await ev(() => { const ok = fl.naturalWidth > 0 && fl.src.includes('?r=1') && gone.src.includes('poke-ball') && !fl.style.visibility; fl.remove(); gone.remove(); return ok; }));
  await ev(() => { game.dex[dbg.DATA.DEX_ORDER[0]] = { seen: true, caught: true, count: 1 }; game.ui.updateMenu(game.menuState()); });
  check('new catches still refresh the grid', await ev(() => document.querySelector('.pk-dcell').classList.contains('caught')));
  await ev(() => { game.ui.closeMenu(); game.openMenu('dex'); }); check('reopening rebuilds the grid', await page.locator('.pk-dcell').count() === 605); await ev(() => game.ui.closeMenu());

  check('a stray frame error is survived', await ev(async () => { const f = game.frame, ce = console.error; let k = 0; console.error = () => {}; game.frame = function (dt) { if (!k++) throw new Error('blip'); return f.call(this, dt); }; dbg.resume(); await new Promise(r => setTimeout(r, 400)); game.frame = f; console.error = ce; game.manual = true; return k > 3 && !game.lost; }));
  await ev(async () => { game.save(); game.prevAt = 1; game.save(); const ce = console.error; console.error = () => {}; game.frame = () => { throw new Error('boom'); }; dbg.resume(); await new Promise(r => setTimeout(r, 1500)); console.error = ce; });
  check('persistent errors offer recovery', await page.locator('#gate .acts button').count() === 3); await shot('recover', 200);
  await page.click('text=Safe mode'); await page.waitForFunction('window.ready', null, { timeout: 60000 });
  check('safe mode restarts on low graphics with the save intact', await ev(async () => { const q = game.settings.quality; await game.start('continue'); return q === 'low' && game.mode === 'play' && game.party.length === 4; }));
  await ev(() => game.world.renderer.forceContextLoss()); await page.waitForTimeout(500);
  check('a lost graphics context offers a reload', /graphics/.test(await page.locator('#gate h1').textContent()));
  done();
};
