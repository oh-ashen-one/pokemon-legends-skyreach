// Left click stays out of gameplay; talking, dialogue and throwing use rebindable keys.
import fs from 'node:fs';
import { suite, setup4, pad } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup4(ctx);
  const click = async (x = 640, y = 400) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); };
  const key = async k => { await page.waitForTimeout(30); await page.keyboard.press(k); await ev(() => T.run(0.1)); };
  await ev(async () => { dbg.freeze(); dbg.weather('clear'); await T.stage(1, 0); game.adv.noAggro = true; game.adv.saga.noEvents = true; game.flags.fought = 1; dbg.IN.resetBinds();
    T.prey = () => { dbg.tp(10, 150, 0); dbg.clearNear(100); const c = dbg.spawn('eevee', 10, 10); c.graceT = 99; c.timer = 99; game.inv.poke = 10; game.setBall('poke'); game.forceCatch = false; return c; };
    T.reset = async () => { await T.run(6); if (game.battle) game.endBattle('x'); await T.run(0.5); }; });

  // throwing
  await ev(async () => { T.prey(); await T.run(0.3); });
  await click(); check('left click does not throw outside battle', await ev(() => game.inv.poke === 10 && !game.throwing));
  await page.mouse.down({ button: 'right' }); await ev(() => T.run(0.3));
  check('aim hint names the throw key', await ev(() => /X\s*Throw/.test(game.ui.hints.textContent) && !game.ui.hints.querySelector('.mouse.l')));
  await page.mouse.down(); await page.mouse.up(); check('left click does not throw while aiming', await ev(() => game.inv.poke === 10 && !game.throwing));
  await key('KeyX'); check('X throws while aiming', await ev(() => game.inv.poke === 9)); await page.mouse.up({ button: 'right' });
  await ev(async () => { await T.run(6); if (!game.battle) game.startBattle(dbg.last); await T.run(1); game.passive = true; });
  const n = await ev(() => game.inv.poke); await click();
  check('left click does not throw in battle', await ev(n => !!game.battle && game.inv.poke === n && !game.throwing, n));
  check('battle hint names the throw key', await ev(() => /X\s*Throw/.test(game.ui.hints.textContent)));
  await key('KeyX'); check('X throws in battle', await ev(n => game.inv.poke === n - 1, n));
  await ev(async () => { game.passive = false; await T.reset(); });

  // talking
  await ev(async () => { await T.near('prof'); game.ui3.closedAt = -1e9; }); await click();
  check('left click does not talk', await ev(async () => { await T.run(0.3); return !game.ui3.open && !game.adv.busy; }));
  await key('KeyE'); check('E talks', await ev(async () => { await T.until('game.ui3.open', 3); return game.ui3.modal?.kind === 'talk'; }));
  await ev(async () => { await T.talk(1); await T.run(0.3); });
  await ev(() => { window.said = 'open'; game.ui3.talk(['One', 'Two', { text: 'Three', choices: [{ t: 'Yes', v: 'y' }, { t: 'No', v: 'n' }] }]).then(v => window.said = v); });
  const box = await page.locator('.pk-talk').boundingBox(); await click(box.x + box.width / 2, box.y + box.height / 2); await click();
  check('left click does not advance dialogue', await ev(() => game.ui3.modal.text === 'One'));
  check('dialogue shows its key', await ev(() => document.querySelector('.pk-talk .more').textContent === 'Enter'));
  await ev(() => T.render()); await shot('talk', 300);
  await key('Enter'); check('Enter advances dialogue', await ev(() => game.ui3.modal.text === 'Two'));
  await key('KeyE'); check('E advances dialogue', await ev(() => game.ui3.modal.text === 'Three'));
  await page.click('.pk-choices [data-i="1"]'); check('choices can still be clicked', await ev(() => said === 'n'));
  await ev(() => game.openMenu('party')); await page.waitForTimeout(400); await page.click('.pk-tab[data-tab="bag"]').catch(() => {});
  check('menus can still be clicked', await ev(() => game.ui._tab === 'bag'), await ev(() => game.ui._tab)); await ev(() => game.ui.closeMenu());

  // rebinding through the real menu
  const bind = async (def, to) => { await ev(def => { if (!game.ui3.open) game.ui3.rebind(); const m = game.ui3.modal; m.i = dbg.IN.ACTIONS.findIndex(a => a[0] === def); game.ui3.nav('ok'); }, def); await key(to); };
  await bind('KeyX', 'KeyL'); await bind('KeyE', 'KeyO'); await bind('Enter', 'KeyU'); await key('Escape');
  check('all three actions rebind and persist', await ev(() => { const k = JSON.parse(localStorage.getItem('skyreach-keys')).keys; return k.KeyX === 'KeyL' && k.KeyE === 'KeyO' && k.Enter === 'KeyU'; }));
  await ev(async () => { T.prey(); await T.run(0.3); });
  check('hints follow the new binding', await ev(() => /L\s*Throw/.test(game.ui.hints.textContent)));
  await key('KeyX'); check('the old throw key is dead', await ev(() => game.inv.poke === 10));
  await key('KeyL'); check('the new throw key works', await ev(() => game.inv.poke === 9));
  await ev(async () => { await T.run(6); if (!game.battle) game.startBattle(dbg.last); await T.run(1); });
  check('the catch prompt follows the new binding', await ev(() => document.querySelector('.pk-catch6 .k').textContent === 'L'));
  await ev(async () => { await T.reset(); await T.near('prof'); });
  await key('KeyE'); check('the old talk key is dead', await ev(() => !game.ui3.open && !game.adv.busy));
  await key('KeyO'); check('the new talk key works', await ev(async () => { await T.until('game.ui3.open', 3); return game.ui3.modal?.kind === 'talk'; }));
  await ev(async () => { await T.talk(1); await T.run(0.3); game.ui3.talk(['A', 'B', 'C']); });
  await key('Enter'); await key('KeyE'); check('old dialogue keys are released', await ev(() => game.ui3.modal.text === 'A' && document.querySelector('.pk-talk .more').textContent === 'U'));
  await key('KeyU'); await key('KeyO'); check('new dialogue keys work', await ev(() => game.ui3.modal.text === 'C')); await key('KeyU');
  await ev(() => game.openMenu('help'));
  check('controls screen shows rebound keys', await ev(() => { const r = [...document.querySelectorAll('.pk-htab .pk-crow')].map(e => e.textContent); return r.some(t => /^LThrow/.test(t)) && r.some(t => /^UAdvance/.test(t)) && r.some(t => /^OTalk/.test(t)); }));
  await ev(() => { dbg.IN.resetBinds(); game.ui.refreshKeys(); }); await shot('controls', 400);
  check('controls screen fits and drops left click', await ev(() => { const c = document.querySelector('.pk-htab .pk-controls'), r = c.getBoundingClientRect(), f = game.ui.mfoot.getBoundingClientRect(); return r.bottom <= f.top + 4 && !c.querySelector('.mouse.l') && !/left click/i.test(c.textContent); }));
  await ev(() => game.ui.closeMenu());
  const src = fs.readdirSync('src').filter(f => f.endsWith('.js')).filter(f => /\[LMB|\{LMB|'LMB'|left click (also|to)|click to (throw|talk|continue)/i.test(fs.readFileSync('src/' + f, 'utf8')));
  check('no hint or tutorial mentions left click', !src.length, src);

  // controller
  await pad(ev);
  check('controller throws, talks and advances', await ev(async () => { T.prey(); await T.run(0.3); await G.tap('RT'); const a = game.inv.poke === 9; await T.reset(); await T.near('prof'); await G.tap('A'); await T.until('game.ui3.open', 3); const b = game.ui3.modal?.kind === 'talk'; await T.talk(1); await T.run(0.3);
    game.ui3.talk(['A', 'B']); const g = !!document.querySelector('.pk-talk .more .pad'); await G.tap('A'); const c = game.ui3.modal.text === 'B'; await G.tap('A'); game.openMenu('help'); return a && b && g && c; }));
  await shot('controls-pad', 400);
  check('controller controls screen fits', await ev(() => document.querySelector('.pk-htab .pk-controls').getBoundingClientRect().bottom <= game.ui.mfoot.getBoundingClientRect().top + 4));
  await ev(() => { game.ui.closeMenu(); G.off(); });
  check('?jump=controls opens the controls', await ev(async () => { await game.x.jump('controls'); await T.run(1); const ok = game.ui.isOpen && game.ui._tab === 'help'; game.ui.closeMenu(); return ok; }));
  done();
};
