// Shared helpers for the campaign tests.
export function suite() {
  let fails = 0;
  return {
    check(n, ok, info = '') { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info).slice(0, 900) : ''}`); if (!ok) fails++; },
    done() { console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1; },
  };
}
export async function setup({ page, ev }) {
  await page.waitForFunction('game.mode==="play"');
  await ev(() => {
    game.manual = true;
    const tick = () => new Promise(r => setTimeout(r, 0));
    window.T = {
      // advance the simulation, letting promises settle
      async run(s, fps = 20) { const n = Math.round(s * fps); for (let i = 0; i < n; i++) { if (!game.ui.isOpen && !game.ui3.blocking) game.step(1 / fps); if (i % 4 === 0) await tick(); } await tick(); },
      async until(fn, s = 20) { const f = typeof fn === 'string' ? new Function('return ' + fn) : fn; for (let i = 0; i < s * 10; i++) { if (f()) return true; if (!game.ui.isOpen && !game.ui3.blocking) { game.step(0.05); game.step(0.05); } await tick(); if (i % 10 === 9) await new Promise(r => setTimeout(r, 5)); } return !!f(); },
      // click through dialogue, choosing `pick` (index or value) whenever asked
      async talk(pick = 0, max = 60) { const seen = []; for (let i = 0; i < max; i++) { await tick(); let m = game.ui3.modal; if (!m) { if (!game.adv.busy) break; await T.run(0.2); m = game.ui3.modal; if (!m) continue; } if (m.kind !== 'talk') break; m.finish(); seen.push(m.text);
          if (m.choices) { let k = typeof pick === "string" ? m.choices.findIndex(c => c.v === pick) : -1; if (k < 0) k = typeof pick === 'number' ? pick : 0; m.i = k; } game.ui3.nav('ok'); } await tick(); return seen; },
      async stage(ch, st = 0, team = ['charizard', 'blastoise', 'venusaur', 'lucario'], lv, done) {
        const g = game, A = g.adv; if (g.ui.isOpen) g.ui.closeMenu(); g.clearWorld(); g.resetState(); A.enable(true); A.setStage(ch, st, done); g.mode = 'play'; g.ui.showHud(true); g.ui.setLetterbox(false);
        g.party = team.map(id => dbg.DATA.makeMon(id, lv || dbg.STORY.CHAPTERS[ch].lv + 3)); g.party.forEach(m => g.dex[m.id] = { seen: true, caught: true, count: 1 }); await dbg.loadAll(team);
        g.player.place(-8, 242); g.populate(); g.timers = []; g.sendOut(true); A.noAggro = false;
      },
      async near(id, r = 2.4) { const n = game.adv.byId[id]; await dbg.load(n.key); const [x, z] = game.adv.freeNear(n.pos.x + Math.sin(n.yaw) * r, n.pos.z + Math.cos(n.yaw) * r); dbg.tp(x, z, Math.atan2(x - n.pos.x, z - n.pos.z)); await T.run(0.5); return n; },
      async kill() { const b = game.battle; await T.until(() => game.ally && !b.over); b.enemy.invuln = 0; b.enemy.mon.hp = 1; b.damage(game.ally, b.enemy, { ...dbg.DATA.MOVES.tackle, type: 'fire' }, 1); if (b.enemy.mon.hp > 0) { b.enemy.mon.hp = 0; b.faint(b.enemy); } },
      async win() { const b = game.battle; for (let i = 0; i < 8 && game.battle === b; i++) { await T.kill(); await T.until(() => game.battle !== b || !b.over, 8); } },
      fast(on = true) { game.ui3.fast = on; game.growth.instant = on; },
    };
  });
}
