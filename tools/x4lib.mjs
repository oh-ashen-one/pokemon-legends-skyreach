// Shared helpers for the second expansion's tests.
import { suite, setup } from './x3lib.mjs';
export { suite, setup };
export const pad = ev => ev(() => { const B = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
  const f = game.pad.fake = { id: 'Xbox 360 Controller (STANDARD GAMEPAD)', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.G = { set(b, on) { f.buttons[B.indexOf(b)] = { pressed: on, value: on ? 1 : 0 }; },
    async hold(s, ...bs) { bs.forEach(b => G.set(b, true)); for (let t = 0; t < s; t += 0.05) { game.pad.poll(0.05); if (game.manual && !game.ui.isOpen && !game.ui3.blocking) game.step(0.05); await new Promise(r => setTimeout(r, 0)); } bs.forEach(b => G.set(b, false)); game.pad.poll(0.05); },
    async tap(...bs) { for (const b of bs) { game.pad.poll(0.05); G.set(b, true); game.pad.poll(0.05); G.set(b, false); game.pad.poll(0.05); await new Promise(r => setTimeout(r, 20)); } },
    stick(x, y, i = 0) { f.axes[i] = x; f.axes[i + 1] = y; }, off() { game.pad.fake = null; game.pad.poll(0.05); } }; });
export async function setup4(ctx) {
  await setup(ctx);
  await ctx.ev(() => {
    T.fast(); game.noLock = true; game.ui3.learn = async () => -1;
    T.duel = async (id, lv = 30) => { if (game.battle) game.endBattle('x'); game.timers = []; game.vfx.clear(); game.healAll(); game.recall(true); game.lead = 0; dbg.tp(10, 150, 0); dbg.clearNear(150); await dbg.load(id); const e = dbg.spawn(id, 10, lv, 0); e.flying = false; e.alt = 0; e.state = 'idle'; e.pos.set(10, 0, 140); e.sync(0); game.startBattle(e); await T.until('!!game.ally'); await T.run(0.6); return game.battle; };
    T.trainer = async (ids, lv = 30, o = {}) => { if (game.battle) game.endBattle('x'); game.timers = []; game.healAll(); game.recall(true); game.lead = 0; dbg.tp(10, 150, 0); dbg.clearNear(150); const n = game.adv.byId.t14; await dbg.load(n.key); n.place(10, 140); n.show(); await game.adv.startTrainer(n, game.adv.team(ids, lv), o); await T.until('!!game.ally'); await T.run(0.6); return game.battle; };
    T.render = () => game.world.render();
  });
}
// Drives expanded-campaign steps to completion with teleports and instant wins.
export const driver = ev => ev(() => {
  const g = game, A = g.adv, S = A.saga;
  T.errs = []; const ce = console.error; console.error = (...a) => { T.errs.push(String(a[0]?.stack || a[0])); ce(...a); };
  T.settle = async (pick = 0) => { for (let i = 0; i < 40; i++) { await T.run(0.1); const m = g.ui3.modal; if (m?.kind === 'talk') await T.talk(pick); else if (m) { g.ui3.nav('ok'); } else if (!A.busy && !S.queue.length && !g.cine) return; else if (!A.busy && S.queue.length) await T.run(0.2); } };
  T.at = async (x, z, r = 3) => { const [px, pz] = A.freeNear(x + r, z); g.player.clearMount(); dbg.tp(px, pz, Math.atan2(px - x, pz - z)); A.tickT = 0; g.x.tick = 0; await T.run(0.3); };
  T.slay = async () => { await T.until('!!game.battle', 10); if (!g.battle) return false; await T.win(); await T.until('!game.battle', 10); return true; };
  // Complete one step. Returns an error string on failure.
  T.doStep = async (t, pick = 0) => {
    S.sync(); const R = S.runs.get(t.key); if (!R) return 'no run ' + t.key; const live = () => S.active().includes(t); g.healAll(); R.cool = 0;
    for (let k = 0; k < 14 && live(); k++) {
      g.healAll(); await T.settle(pick); if (!live()) break; R.cool = 0;
      if (g.battle) { await T.slay(); continue; }
      if (t.k === 'call' || t.k === 'end4' || (t.k === 'choose' && !t.who)) { await T.run(0.3); continue; }
      if (t.k === 'count') { A.event(t.ev, t.n); await T.run(0.3); continue; }
      const p = S.target(t); if (!p) return 'no target ' + t.key;
      const n = R.n || R.npcs.find(n => n.pos === p);
      if (n) { await T.at(n.pos.x, n.pos.z, 2.5); await dbg.load(n.key); n.show(); if (!A.busy) A.talkTo(n); await T.talk(pick); await T.until('!!game.battle || !game.adv.busy', 10); if (g.battle) await T.slay(); continue; }
      if (t.k === 'boss4') { await dbg.load(R.boss.id); await T.at(p.x, p.z, 8); await T.until(() => g.battle || g.ui3.open || g.cine, 10); await T.talk(pick); await T.until('!!game.battle', 12); if (g.battle) { g.battle.cx.mech.force = true; g.battle.cx.mech.cd = 0; await T.run(4); await T.slay(); } continue; }
      if (t.k === 'piece') { await T.at(p.x, p.z, 2); await T.until(() => g.ui3.open || S.piece, 5); await T.talk(0); await T.until(() => S.piece, 10); if (!S.piece) return 'piece did not start ' + t.key; await T.run(1); const err = await T.playPiece(S.piece); if (err) return err; continue; }
      await T.at(p.x, p.z, 6); for (let i = 0; i < 30 && !g.battle && live() && S.target(t) && Math.hypot(S.target(t).x - p.x, S.target(t).z - p.z) < 12; i++) { await T.run(0.2); const q = S.target(t); if (q && !g.battle && !A.busy && i > 3) dbg.tp(q.x + 1, q.z); if (g.ui3.open) await T.talk(); if (i % 5 === 4) await new Promise(r => setTimeout(r, 50)); }
      if (g.battle) await T.slay();
    }
    await T.settle(pick); return live() ? 'stuck ' + t.key + ' ' + S.text(t) : null;
  };
  T.playPiece = async pc => {
    const P = g.player; const put = (x, z) => { P.pos.x = x; P.pos.z = z; P.pos.y = g.groundAt(x, z); A.safe = [x, z]; };
    for (let i = 0; i < 1500 && S.piece === pc; i++) {
      if (g.battle) { await T.slay(); continue; } if (g.ui3.open) { await T.talk(); continue; }
      const f = (pc.foes || []).find(c => c.alive && c.mon.hp > 0);
      if (f) { put(f.pos.x + 3, f.pos.z); await T.run(0.5); if (!g.battle && f.alive) g.startBattle(f); continue; }
      if (pc.R0 && pc.t.kind === 'chase') { if (pc.time > 3.2) put(pc.pos.x + 1, pc.pos.z); else { const q = pc.R0.at(pc.s - 15); put(q.x, q.z); } }
      else if (pc.t.kind === 'escape') { const q = pc.R0.at(pc.s + 10); put(q.x, q.z); }
      else if (pc.t.kind === 'escort') { pc.s = Math.min(pc.R0.len, pc.s + 3); put(pc.n.pos.x + 1, pc.n.pos.z); }
      else { const q = pc.goal(); if (q && pc.t.kind !== 'defend' && pc.t.kind !== 'gauntlet') put(q.x, q.z); }
      await T.run(0.25);
    }
    return S.piece === pc ? 'piece hung ' + pc.t.kind : (S.fails?.length ? 'piece failed ' + S.fails.join() : null);
  };
});
// Starts the fight or set piece behind a ?jump= link. Used for screenshots and benchmarks.
export const scenes = ev => ev(() => {
  const g = game, A = g.adv, S = A.saga;
  T.scene = async k => {
    g.godMode = false; await g.x.jump(k); await T.run(0.5); const t = S.tracked() || A.step, R = t && S.runs.get(t.key);
    if (k === 'raid') { const [x, z] = dbg.SITES4[dbg.WORLD4.DENS.valley.site]; await T.at(x, z, 3); await T.run(0.6); A.interactable().fn(); await T.talk(0); }
    else if (k === 'invasion') { await T.until(() => S.inv, 5); await dbg.load(S.inv.id); await T.until(() => S.inv.c, 5); await T.at(S.inv.c.pos.x, S.inv.c.pos.z, 24); return S.inv; }
    else if (R?.boss) { await dbg.load(R.boss.id); R.told = 1; await T.at(R.boss.x, R.boss.z, 10); }
    else if (R?.n) { await T.at(R.n.pos.x, R.n.pos.z, 2.5); await dbg.load(R.n.key); R.n.show(); if (!A.busy) A.talkTo(R.n); await T.talk(0); }
    else if (R?.site) { await T.at(R.site[0], R.site[1], 2); R.cool = 0; await T.until('game.ui3.open', 5); await T.talk(0); await T.until(() => S.piece, 10); return S.piece; }
    else return true;
    await T.until('!!game.battle', 15); if (g.battle) g.godMode = true; return g.battle;
  };
});
