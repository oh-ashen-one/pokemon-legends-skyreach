// Real-time check that a ?jump= link drops the player into the new content.
export const query = '?jump=groudon&lock=0';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
export default async ({ ev, shot, page }) => {
  await page.waitForFunction('window.jumped', null, { timeout: 30000 });
  await page.waitForTimeout(1500); await shot('j_groudon');
  const s = await ev(() => ({ ...dbg.state(), save: localStorage.length }));
  check('jump link starts beside Groudon with a ready team', s.mode === 'play' && s.party.length === 6 && Math.hypot(s.pos[0] - 560, s.pos[2] + 330) < 30, s.pos);
  await page.keyboard.down('KeyW'); await page.waitForFunction('!!game.cine', null, { timeout: 5000 }).catch(() => {}); await page.keyboard.up('KeyW');
  await page.waitForFunction('!!game.battle', null, { timeout: 10000 }).catch(() => {});
  check('walking in starts the fight in real time', await ev('game.battle?.enemy.id') === 'groudon');
  await page.keyboard.press('Digit1'); await shot('j_fight', 1500);
  check('jump sessions do not overwrite saves', await ev('localStorage.length') === 0);
  // every named jump resolves
  const bad = await ev(async () => { game.manual = true; const bad = []; for (const k of [...Object.keys(dbg.X.JUMPS), ...dbg.TER.POIS.map(p => p.id), 'tyranitar', 'gyarados', 'umbreon']) { try { dbg.weather('clear'); const J = await game.x.jump(k); dbg.advance(0.3, 10, false); const p = game.player.pos; const want = J.boss || J.lair || J.roamer || J.species; if (!isFinite(p.x + p.y + p.z) || !dbg.TER.inBounds(p.x, p.z)) bad.push(k + ':pos'); if (want && !game.creatures.some(c => c.id === want)) bad.push(k + ':missing'); } catch (e) { bad.push(k + ':' + e.message); } } return bad; });
  check('every jump target works', !bad.length, bad);
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1;
};
