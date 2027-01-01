// End-to-end playtest using real keyboard/mouse events.
export const query = '?play=1';
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(1000);
  await ev(() => { dbg.freeze(); game.manual = true; });
  const st = () => ev('dbg.state()');
  const hold = async (k, s) => { await page.keyboard.down(k); await adv(s, false); await page.keyboard.up(k); };
  const tap = async (k) => { await page.keyboard.press(k); await adv(0.05, false); };

  let a = await st(); await hold('KeyW', 1.5); let b = await st();
  check('walk forward', a.pos[2] - b.pos[2] > 6, [a.pos, b.pos]);
  await page.keyboard.down('ShiftLeft'); await hold('KeyW', 1); await page.keyboard.up('ShiftLeft'); a = await st();
  check('sprint faster', b.pos[2] - a.pos[2] > 7.5, b.pos[2] - a.pos[2]);

  // stealth & catch chance
  await ev(() => { dbg.tp(40, 122, 0); dbg.clearNear(60); const c = dbg.spawn('charmander', 12, 12); c.yaw = Math.PI; c.timer = 99; });
  await adv(0.1, false);
  const exposed = await ev(() => game.catchChance(dbg.last));
  await tap('KeyC'); await adv(0.2, false); a = await st();
  check('hidden in tall grass', a.crouch && a.hidden);
  const sneak = await ev(() => game.catchChance(dbg.last));
  const weak = await ev(() => { const c = dbg.last; c.mon.hp = c.mon.maxHp * 0.2; const v = game.catchChance(c); c.mon.hp = c.mon.maxHp; return v; });
  check('sneaking raises catch chance', sneak > exposed, { exposed, sneak });
  check('weakening raises catch chance', weak > sneak, { sneak, weak });
  await adv(3, false); check('stays undetected while hidden', await ev('!dbg.last.aware'));

  // aim with RMB and throw with LMB
  await page.mouse.move(640, 360); await page.mouse.down({ button: 'right' }); await adv(0.5);
  a = await st(); check('aim locks target', a.target === 'charmander' && await ev('game.player.aiming && game.arc.visible'), a.target);
  await shot('p01_aim', 400);
  await ev('game.forceCatch = true');
  await page.mouse.down({ button: 'left' }); await page.mouse.up({ button: 'left' }); await adv(0.5, false);
  check('ball in flight', await ev('game.balls.length + game.captures.length') === 1);
  await page.mouse.up({ button: 'right' });
  const stages = new Set(); for (let i = 0; i < 80; i++) { await adv(0.1, false); const s = await ev('game.lastCapture && game.lastCapture.stage + game.lastCapture.n'); stages.add(s); if (s === 'wobble2' && !stages.has('shot')) { stages.add('shot'); await adv(0.1); await shot('p02_wobble'); } if (s === 'click3') break; }
  check('three wobbles then click', ['wobble1', 'wobble2', 'wobble3', 'click3'].every(s => stages.has(s)), [...stages]);
  await adv(0.2); await shot('p03_click');
  a = await st(); check('caught mon joins party & dex', a.party.length === 2 && a.dex === 2, a.party);
  await adv(1); await shot('p04_gotcha', 900); await adv(1.5, false);
  await ev('game.forceCatch = undefined'); await tap('KeyC');

  // breakout leads to battle
  await ev(() => { dbg.tp(10, 150, 0); dbg.clearNear(60); const c = dbg.spawn('bulbasaur', 10, 10); c.timer = 99; game.forceCatch = false; });
  await adv(0.3, false); await page.mouse.down({ button: 'right' }); await adv(0.3, false); await page.mouse.down(); await page.mouse.up(); await page.mouse.up({ button: 'right' });
  await adv(8, false); a = await st(); check('breakout starts battle', a.battle?.enemy === 'bulbasaur', a.battle);
  await ev('game.forceCatch = undefined');

  // battle
  await adv(1, false); const hp0 = (await st()).battle.hp;
  await tap('Digit2'); await adv(1.2, false); a = await st(); check('move damages enemy', a.battle && a.battle.hp < hp0, [hp0, a.battle?.hp]);
  await tap('Digit1'); await adv(0.6); await shot('p05_battle', 300);
  await adv(1.5, false);
  await tap('Space'); check('dodge triggers i-frames', await ev('game.player.invuln > 0 && (!game.ally || game.ally.invuln > 0 || game.battle?.over !== false)'));
  await adv(1, false);
  if ((await st()).battle && !(await st()).battle.over) { await tap('KeyR'); await adv(0.6, false); a = await st(); check('switch partner mid-battle', a.battle?.ally === 'charmander', a.battle); }
  for (let i = 0; i < 60 && (await st()).battle; i++) { await tap('Digit' + (1 + i % 4)); await adv(0.5, false); }
  a = await st(); check('battle won', !a.battle && await ev('game.battlesWon') >= 1, a.party);

  // type effectiveness
  const eff = await ev(() => { dbg.tp(10, 150, 0); dbg.clearNear(60); game.recall(true); game.lead = 0; game.healAll(); dbg.fight('garchomp', 30); dbg.advance(1, 30, false); game.passive = true; const e = game.battle.enemy; const h = e.mon.hp; game.battle.use(game.ally, e, 0); dbg.advance(1.6, 30, false); return [h, e.mon.hp]; });
  check('electric immune vs ground', eff[0] === eff[1], eff);
  // faint & forced switch
  await ev(() => { game.passive = false; game.ally.mon.hp = 1; game.battle.damage(game.battle.enemy, game.ally, { type: 'normal', power: 80, name: 'x' }, 1); });
  await adv(2.5, false); check('faint opens switch menu', await ev('game.ui.isOpen'));
  await ev('game.world.render()'); await shot('p06_switch', 600);
  await page.keyboard.press('Escape'); check('cannot dismiss forced switch', await ev('game.ui.isOpen'));
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  if (await ev('game.ui.isOpen')) { await page.keyboard.press('KeyD'); await page.keyboard.press('Enter'); }
  await adv(0.5, false); a = await st(); check('next mon sent out', a.battle?.ally === 'charmander' && !(await ev('game.ui.isOpen')), a.battle);
  await tap('KeyQ'); await adv(0.3, false); check('flee ends battle', !(await st()).battle);

  // party of 6 + box, menus
  await ev(() => { game.healAll(); for (const id of ['squirtle', 'eevee', 'lapras', 'gengar', 'snorlax']) dbg.give(id, 18); game.see('lucario'); game.see('magikarp'); });
  check('party capped at 6', await ev('game.party.length === 6 && game.box.length === 1'));
  await ev('game.party[1].hp = 20'); await adv(0.1);
  await page.keyboard.press('Tab'); await page.waitForTimeout(700); check('menu opens', await ev('game.ui.isOpen')); await shot('p07_party');
  await page.keyboard.press('Tab'); await page.waitForTimeout(200); check('menu closes', !(await ev('game.ui.isOpen')));
  await page.keyboard.press('KeyP'); await page.waitForTimeout(700); await shot('p08_dex');
  await page.keyboard.press('KeyD'); await page.keyboard.press('KeyD'); await page.waitForTimeout(400); await shot('p09_dex2');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); if (await ev('game.ui.isOpen')) await page.keyboard.press('Escape');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(600); await shot('p10_map'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // riding
  await ev(() => { dbg.tp(0, 170, 0); dbg.clearNear(50); }); await adv(0.2, false);
  await tap('KeyE'); a = await st(); check('mount Arcanine', a.mount === 'arcanine');
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await adv(1.5); await shot('p11_arcanine'); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  b = await st(); check('Arcanine gallops fast', a.pos[2] - b.pos[2] > 20, a.pos[2] - b.pos[2]);
  await tap('KeyE'); check('dismount', !(await st()).mount);
  await ev(() => { const d = game.props.dockEnd; dbg.tp(d.x - 3, d.z, -1.57); }); await adv(0.2, false);
  await tap('KeyE'); a = await st(); check('mount Lapras', a.mount === 'lapras');
  await page.keyboard.down('KeyW'); await adv(2.5); await shot('p12_lapras'); await page.keyboard.up('KeyW');
  b = await st(); check('Lapras swims', b.pos[0] - a.pos[0] > 12, b.pos[0] - a.pos[0]);
  await ev(() => { game.player.mount.dispose(); game.player.mount = null; game.player.mountKind = null; });

  // day/night gating
  await ev(() => dbg.time(12)); check('no Gengar by day', await ev("!game.creatures.some(c => c.id === 'gengar')"));
  await ev(() => dbg.time(22)); check('Gengar at night', await ev("game.creatures.some(c => c.id === 'gengar')"));
  await ev(() => dbg.time(12));
  const beh = await ev(() => { const r = {}; for (const c of game.creatures) r[c.id] = c.state; return r; });
  check('Snorlax sleeps, Charizard soars', beh.snorlax === 'sleep' && beh.charizard === 'soar', beh);
  check('12+ species in world', Object.keys(beh).length >= 12, Object.keys(beh).length);

  // defeat flow
  await ev(() => { dbg.tp(10, 150, 0); dbg.clearNear(60); game.recall(true); game.party.forEach((m, i) => m.hp = i ? 0 : 1); game.lead = 0; dbg.fight('arcanine', 25); });
  await adv(8, false); check('defeat screen', (await st()).mode === 'dead');
  await ev('game.world.render()'); await shot('p13_defeat', 1200); await page.keyboard.press('Enter'); await page.waitForTimeout(900); await adv(0.5, false);
  a = await st(); check('respawn healed at camp', a.mode === 'play' && await ev('game.party.every(m => m.hp === m.maxHp)'), a.pos);
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1;
};
