// Screenshots of the expanded content, reached through the ?jump= links.
import { suite, setup4, driver, scenes } from '../x4lib.mjs';
export const query = '?play=1&story=1&x4=1';
const only = process.env.ONLY?.split(',');
export default async (ctx) => {
  const { ev, shot } = ctx; const { check, done } = suite(); await setup4(ctx); await driver(ev); await scenes(ev);
  const want = k => !only || only.includes(k);
  const snap = async (k, w = 700) => { await ev(() => { game.ui.clearTransient(); game.ui.intro.classList.remove('on', 'show', 'play'); game.ui.intro.style.visibility = 'hidden'; dbg.advance(0.05); }); await shot(k, w); };
  for (const k of ['chase', 'stealth', 'escort', 'defend', 'avalanche', 'vents', 'gauntlet', 'race'].filter(want)) {
    const ok = await ev(async k => { const S = game.adv.saga; await game.x.jump(k); await T.run(0.5); const t = S.tracked() || game.adv.step, R = S.runs.get(t.key); await T.at(R.site[0], R.site[1], 2); R.cool = 0; await T.until('game.ui3.open', 5); await T.talk(0); await T.until(() => S.piece, 10); const p = S.piece; if (!p) return false;
      const P = game.player; if (k === 'chase') { await T.run(2); const q = p.R0.at(p.s - 14); P.place(q.x, q.z, q.yaw); game.cam.yaw = q.yaw + Math.PI; game.snapCam = true; await T.run(0.5); }
      else if (k === 'avalanche') { await T.run(3); let at = 80, bs = 1e9; for (let s = 60; s < p.R0.len - 20; s += 10) { const a = p.R0.at(s), c = p.R0.at(s - 45), ha = game.groundAt(a.x, a.z), hc = game.groundAt(c.x, c.z); let bump = 0; for (let k = 1; k < 10; k++) { const f = k / 10; bump = Math.max(bump, game.groundAt(a.x + (c.x - a.x) * f, a.z + (c.z - a.z) * f) - (ha + (hc - ha) * f)); } if (bump < bs) { bs = bump; at = s; } }
        p.s = at; p.w = at - 45; const q = p.R0.at(at), b = p.R0.at(at - 45); P.place(q.x, q.z, q.yaw); p.wy = undefined; game.cam.yaw = Math.atan2(q.x - b.x, q.z - b.z); game.cam.pitch = -0.05; game.snapCam = true; await T.run(0.3); }
      else if (k === 'defend') { await T.run(7); const f = p.foes[0]; game.cam.yaw = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z); await T.run(0.3); }
      else if (k === 'vents') { const q = p.goal(); await T.at(q.x, q.z, 12); }
      else if (k === 'stealth') { P.place(p.cover[0].x, p.cover[0].z); await T.run(3); }
      else if (k === 'gauntlet') { await T.until('!!game.battle', 8); await T.run(2); }
      else await T.run(1.5);
      return true; }, k);
    check(k + ' starts', ok); await snap(k, k === 'gauntlet' ? 1500 : 600);
  }
  for (const k of ['lugia', 'zamazenta', 'arceus', 'thundurus', 'heatran', 'cresselia', 'hunt'].filter(want)) {
    const ok = await ev(async k => { const S = game.adv.saga; await game.x.jump(k); await T.run(0.5); const t = S.tracked() || game.adv.step, R = S.runs.get(t.key); await dbg.load(R.boss.id); R.told = 1; await T.at(R.boss.x, R.boss.z, 10); await T.until('!!game.battle', 15); const b = game.battle; if (!b) return false; game.godMode = true; await T.run(2); b.cx.mech.cd = 0; await T.run(k === 'lugia' ? 4.2 : 2.5); return b.cx.mech.count > 0; }, k);
    check(k + ' boss mechanic runs', ok); await snap(k, 800); await ev(() => { game.godMode = false; });
  }
  for (const k of ['cult', 'hideout', 'gym', 'gym-misty', 'gym-brock', 'gym-lorelei', 'gym-blaine', 'gym-mina', 'gym-surge', 'league', 'tale', 'saga'].filter(want)) { await ev(async k => { await game.x.jump(k); await T.run(1); }, k); await snap(k, 400); }
  for (const k of ['raid', 'doubles', 'invasion'].filter(want)) { const ok = await ev(async k => { const b = await T.scene(k); if (!b) return false; if (k !== 'invasion') { await T.run(4); for (let i = 0; i < 3; i++) { game.battle.command(i); await T.run(0.5); } if (k === 'raid') { b.cx.mech.cd = 0; await T.run(1.2); } } return true; }, k); check(k + ' starts', ok); await snap(k); await ev(() => { game.godMode = false; }); }
  for (const k of ['town', 'thornwick'].filter(want)) { await ev(async k => { await game.x.jump(k); await T.run(1.5); }, k); await snap(k, 1200); }
  if (want('choice')) { await ev(async () => { await game.x.jump('choice'); const R = game.adv.saga.runs.get(game.adv.step.key); await T.at(R.n.pos.x, R.n.pos.z, 2.5); await dbg.load(R.n.key); R.n.show(); if (!game.adv.busy) game.adv.talkTo(R.n); await T.run(0.5); }); await snap('choice'); }
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
