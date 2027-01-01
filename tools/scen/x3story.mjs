// Story structure, seals, rival, objectives, saving mid-story, old saves, finale and postgame.
import fs from 'node:fs';
import { suite, setup } from '../x3lib.mjs';
export const query = '?play=1&story=1';
const OLD = JSON.parse(fs.readFileSync(new URL('../fixtures/oldsaves.json', import.meta.url)));
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await setup(ctx);
  const S = await ev(() => { const { CHAPTERS, CAST, RIVAL_FIGHTS } = dbg.STORY; const steps = CHAPTERS.flatMap(c => c.steps);
    const rivals = steps.filter(s => s.k === 'rival').map(s => RIVAL_FIGHTS[s.id]);
    const unlocks = CHAPTERS.filter(c => c.steps.some(s => s.k === 'boss' && dbg.X.ALPHAS[s.id])).every(c => { const i = c.steps.findIndex(s => s.k === 'boss'); return c.steps.slice(i).some(s => s.give?.open || s.give?.mount); });
    const missing = []; for (const c of CHAPTERS) for (const s of c.steps) { if (s.who && !dbg.SPOTS[s.who]) missing.push(s.who); (s.spots || []).forEach((_, i) => { const p = dbg.SPOTS[c.id + (s.tag || '') + '_' + i]?.p; if (!p) missing.push(c.id + i); else if (dbg.ADV.regAt(p[0], p[1]) !== c.reg) missing.push(c.id + ':region'); }); for (const id of [...(s.guards || []), ...(s.waves || []).flat(), ...(s.team || [])]) if (id && !dbg.DATA.SPECIES[id]) missing.push(id); }
    return { ch: CHAPTERS.length, bosses: steps.filter(s => s.k === 'boss').map(s => s.id), rivals: rivals.length, grows: rivals.every((r, i) => !i || (r.lv > rivals[i - 1].lv && r.team.length >= rivals[i - 1].team.length)), unlocks, missing, tips: CHAPTERS[0].steps.filter(s => s.tip).length, lines: CAST.filter(c => c.lines.length === 4 && new Set(c.lines).size === 4).length }; });
  check('story spans chapters and every boss', S.ch >= 6 && ['zygarde', 'mewtwo', 'giratina', 'articuno', 'groudon', 'rayquaza', 'eternatus'].every(b => S.bosses.includes(b)), S.bosses);
  check('rival fights at least three times with a growing team', S.rivals >= 3 && S.grows);
  check('each alpha victory unlocks a mount or region', S.unlocks);
  check('every objective has a valid place and cast', !S.missing.length, S.missing);
  check('opening teaches controls and villager lines change', S.tips >= 3 && S.lines >= 20);

  await ev(() => { T.fast(); game.ui3.learn = async () => -1; dbg.freeze(); dbg.weather('clear');
    T.reload = async () => { game.noSave = false; game.save(); game.clearWorld(); game.resetState(); game.adv.enable(true); game.player.place(-8, 242); const ok = game.load(); await dbg.loadAll(game.party.map(m => m.id)); game.populate(); game.mode = 'play'; game.sendOut(true); game.noSave = true; return ok; };
    T.stepOf = (ch, f) => dbg.STORY.CHAPTERS[ch].steps.findIndex(f);
    // drive the player in a straight line for a while
    T.push = async (x, z, s = 6) => { game.bot = { apply: I => { const P = game.player.pos, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) || 1; I.world = true; I.x = dx / d; I.y = dz / d; I.sprint = true; } }; let inside = false; for (let i = 0; i < s * 10; i++) { await T.run(0.1); if (game.adv.locked(game.player.pos.x, game.player.pos.z) || game.adv.sealedArena(game.player.pos.x, game.player.pos.z)) inside = true; } game.bot = null; return inside; };
    T.border = (trail, reg) => { const pts = dbg.TER.trails.find(t => t.id === trail).pts; const i = pts.findIndex(p => dbg.ADV.regAt(p[0], p[1]) === reg); return [pts[Math.max(0, i - 5)], pts[Math.min(pts.length - 1, i + 12)]]; }; });

  // objective everywhere
  await ev(() => T.run(0.5));
  check('objective and tutorial tip on the HUD', await ev(() => game.ui.objTxt.textContent.includes('Professor Linden') && !game.ui3.tip.hidden && game.ui3.tip.querySelectorAll('kbd').length >= 3));
  await ev(() => game.openMenu('map')); check('objective on the map', await page.locator('.pk-poi[data-k=goal]').count() === 1 && (await page.locator('.pk-mapnow .o').textContent()).includes('Linden')); await shot('map', 500);
  await ev(() => game.ui._setTab('journal')); check('objective in the Journal', (await page.locator('.pk-story .now').textContent()).includes('Linden')); await shot('journal', 500); await ev(() => game.ui.closeMenu());

  // seals
  const seal = await ev(async () => { const A = game.adv, P = game.player; game.onKey('KeyV'); P.toggleMount(); const noMount = !P.mount;
    const [a, b] = T.border('coast', 'coast'); dbg.tp(a[0], a[1]); const walk = await T.push(b[0], b[1], 6); const near = Math.hypot(P.pos.x - a[0], P.pos.z - a[1]);
    A.s.mounts.corviknight = 1; await dbg.load('corviknight'); dbg.tp(a[0], a[1]); P.toggleMount('corviknight'); P.pos.y += 150; const fly = await T.push(b[0], b[1] + 100, 6); const flew = P.mountFly; P.clearMount();
    // swimming: find a water border
    A.s.mounts.lapras = 1; await dbg.load('lapras'); let w = null; const T_ = dbg.TER; for (let x = -700; x < 700 && !w; x += 10) for (let z = -500; z < 680; z += 10) if (T_.getHeight(x, z) < -3 && !A.locked(x, z) && T_.getHeight(x + 30, z) < -3 && A.locked(x + 30, z) && T_.getHeight(x + 15, z) < -2) { w = [x, z]; break; }
    let swim = null; if (w) { dbg.tp(w[0], w[1]); P.toggleMount('lapras'); swim = P.mountWater ? await T.push(w[0] + 60, w[1], 5) : 'nomount'; P.clearMount(); }
    dbg.tp(20, -360 + 75); const summit = await T.push(20, -360, 5);
    A.give({ open: 'coast' }); dbg.tp(a[0], a[1]); await T.push(b[0], b[1], 8); const opened = dbg.ADV.regAt(P.pos.x, P.pos.z);
    return { noMount, walk, near, fly, flew, swim, w, summit, opened }; });
  check('mounts are earned through the story', seal.noMount);
  check('seals stop walking, flying and swimming', !seal.walk && seal.near > 5 && seal.flew && !seal.fly && seal.swim === false && !seal.summit, seal);
  check('opening a region lets the player through', seal.opened === 'coast');
  await ev(async () => { await T.stage(1, 0); const [a, b] = T.border('shoreW', 'swamp'); dbg.tp(a[0], a[1], Math.atan2(a[0] - b[0], a[1] - b[1])); dbg.time(16); await T.run(1); dbg.advance(0.05); }); await shot('seal', 500);

  // rival
  const rv = await ev(async () => { await T.stage(0, T.stepOf(0, s => s.k === 'rival'), ['charmeleon', 'raichu'], 18); game.adv.s.starter = 'charmander'; const n = game.adv.rival; await dbg.load(n.key); dbg.tp(n.pos.x + 8, n.pos.z); dbg.clearNear(80);
    await T.until('game.ui3.open', 8); await T.talk(); await T.until('!!game.battle'); const team = game.battle.enemy.trainer.team.map(m => m.id), music = game.audio.track; const st = game.adv.s.st;
    // lose first: the rival waits for another try
    for (const m of game.party) m.hp = 0; game.defeat(); game.ui._end.at = 0; game.ui._endDone(); await T.until('game.mode==="play"', 10); const retry = game.adv.s.st === st && game.adv.s.losses === 1 && !n.off;
    await T.run(13); dbg.tp(n.pos.x + 6, n.pos.z); await T.until('game.ui3.open', 8); await T.talk(); await T.until('!!game.battle'); await T.win(); await T.run(0.3); await T.talk(); return { team, music, retry, adv: game.adv.s.st === st + 1 }; });
  check('rival ambushes with the counter starter and can be retried after a loss', rv.team.includes('squirtle') && rv.music === 'rival' && rv.retry && rv.adv, rv);

  // field objectives
  const fo = await ev(async () => { const A = game.adv, out = {}; await T.stage(2, 1, ['charizard', 'blastoise'], 30); A.noAggro = true;
    const clear = async () => { const t = A.step; let guard = 0; while (A.step === t && guard++ < 20) { const o = A.cores[0]; dbg.tp(o.x + 3, o.z); dbg.clearNear(0); if (o.guard && A.s.cores[o.id] !== 1) { await T.until(() => o.c, 10); if (!game.battle) game.startBattle(o.c); await T.win(); await T.run(0.5); } else { await T.run(0.3); await T.talk(); } game.growth.queue = []; } return A.step !== t; };
    out.scout = await clear();
    for (let i = 0; i < A.step.n; i++) A.count('wins', 'coast'); out.wrongRegion = A.s.n === 0; const n = A.step.n; for (let i = 0; i < n; i++) A.count('wins', 'swamp'); out.wins = A.step.k === 'cores';
    // save halfway through the cores
    const o = A.cores[0]; A.s.cores[o.id] = 2; A.s.cash = 4321; A.s.beaten.t11 = { ch: 2, t: 0 }; A.s.q.q_dodge = { base: 0 }; game.inv.core = 1; game.party[0].known = ['ember'];
    out.loaded = await T.reload(); out.mid = A.s.ch === 2 && A.s.st === 3 && A.cores.length === 2 && A.s.n === 1 && A.s.cash === 4321 && !!A.s.beaten.t11 && A.sideState('q_dodge') === 'active' && game.inv.core === 1 && game.x.mounts().includes('lapras') && A.isOpen('swamp') && !A.isOpen('canyon') && game.party[0].known[0] === 'ember';
    out.cores = await clear(); for (let i = 0; i < 3; i++) A.count('catch', 'swamp');
    out.rampage = A.step.mode === 'rampage' && await clear(); A.advance();
    const w = await T.near('sedge'); A.talkTo(w); await T.talk(); out.report = A.step.mode === 'rift'; out.rifts = await clear();
    await T.near('sedge'); A.talkTo(w); await T.talk(); await T.until('!!game.battle'); await T.win(); await T.run(0.3); await T.talk(); out.duel = A.step.k === 'talk';
    const Z = game.x.alphas.find(a => a.id === 'zygarde'); out.sealed = A.sealedArena(Z.x, Z.z) === 'zygarde';
    A.talkTo(w); await T.talk(); out.unsealed = !A.sealedArena(Z.x, Z.z) && A.bossReady('zygarde');
    await dbg.load('zygarde'); dbg.tp(Z.x + Math.sin(Z.entry) * 12, Z.z + Math.cos(Z.entry) * 12); await T.until('!!game.cine', 8); const amb = dbg.spawn('pikachu', 5, 10); game.startBattle(amb, true); out.noAmbush = !game.battle; game.removeCreature(amb); await T.until('!!game.battle', 15); out.lv = game.battle?.enemy.mon.level;
    game.battle.enemy.mon.hp = 300; for (const m of game.party) m.hp = 0; game.defeat(); game.ui._end.at = 0; game.ui._endDone(); await T.until('game.mode==="play"', 10); out.reset = Z.c.mon.hp === Z.c.mon.maxHp && Z.c.state === 'perch';
    Z.cool = 0; dbg.tp(Z.x + Math.sin(Z.entry) * 12, Z.z + Math.cos(Z.entry) * 12); await T.until('!!game.battle', 15); await T.win(); await T.run(3);
    out.boss = !!A.s.bosses.zygarde && game.dex.zygarde.caught && !A.isOpen('canyon');
    await T.near('sedge'); A.talkTo(w); await T.talk(); out.next = A.s.ch === 3 && A.isOpen('canyon') && game.x.mounts().includes('luxray');
    const m = A.byId.moss.def; const l1 = A.stageLine(m); A.s.ch = 0; out.lines = l1 !== A.stageLine(m); A.s.ch = 3; return out; });
  check('saving and loading mid-story restores progress', fo.loaded && fo.mid, fo);
  check('clues, hunts, cores, rampages, rifts and trials all complete', fo.scout && fo.wrongRegion && fo.wins && fo.cores && fo.rampage && fo.report && fo.rifts && fo.duel);
  check('boss arena opens with the story and victory unlocks the next region', fo.sealed && fo.unsealed && fo.noAmbush && fo.boss && fo.next && fo.lv > 20);
  check('a boss recovers fully after the player loses', fo.reset);
  check('villager dialogue follows story progress', fo.lines);

  // old saves
  const old = await ev(async OLD => { const A = game.adv, res = {};
    for (const k in OLD) { game.clearWorld(); game.resetState(); A.enable(true); localStorage.setItem('skyreach-save-v1', JSON.stringify(OLD[k])); game.player.place(-8, 242); const ok = game.load(); await dbg.loadAll(game.party.map(m => m.id)); game.populate(); game.mode = 'play'; await T.run(1);
      res[k] = { ok, ch: A.s.ch, party: game.party.length === OLD[k].party.length && game.box.length === OLD[k].box.length, mounts: game.x.mounts(), open: Object.keys(A.s.open), here: !A.locked(game.player.pos.x, game.player.pos.z), alphas: Object.keys(game.x.s.alphas), obj: game.objective(), shiny: game.party.some(m => m.shiny), boss: game.bossDone }; }
    return res; }, OLD);
  const base = ['arcanine', 'luxray', 'corviknight', 'lapras'];
  check('a fresh old save starts the story with its mounts', old.fresh.ok && old.fresh.ch === 0 && base.every(m => old.fresh.mounts.includes(m)), old.fresh);
  check('a veteran old save keeps party, mounts, bosses and visited regions', old.vet.ok && old.vet.party && old.vet.shiny && [...base, 'salamence'].every(m => old.vet.mounts.includes(m)) && old.vet.alphas.includes('groudon') && ['volcano', 'swamp', 'coast', 'canyon'].every(r => old.vet.open.includes(r)) && old.vet.here && old.vet.ch === 3, old.vet);
  check('an old save that beat Rayquaza keeps that victory', old.champ.ok && old.champ.boss && old.champ.open.includes('summit') && old.champ.party, old.champ);

  // finale, watched in full
  await ev(async () => { await T.stage(8, 0, ['garchomp', 'tyranitar', 'gardevoir'], 52); await dbg.load('eternatus'); const S = dbg.L.summit; dbg.tp(S.x + 20, S.z + 20); game.adv.watch = true; await T.until('!!game.cine', 10); await T.run(4.6); dbg.advance(0.05); }); await shot('awaken', 600);
  await ev(async () => { await T.run(3.2); await T.talk(); await T.until('!!game.adv.finalA?.c', 10); });
  check('Eternatus awakens on the summit', await ev(() => game.adv.step.id === 'eternatus'));
  await ev(async () => { game.x.startAlpha(game.adv.finalA); await T.until('!!game.battle', 10); await T.win(); await T.until('!!game.cine', 15); await dbg.loadAll(['zygarde', 'mewtwo', 'giratina', 'articuno', 'groudon', 'rayquaza']); await T.run(2); dbg.advance(0.05); }); await shot('finale1', 600);
  await ev(async () => { await T.run(5); dbg.advance(0.05); }); await shot('finale2', 600);
  await ev(async () => { await T.run(5); dbg.advance(0.05); }); await shot('finale3', 600);
  await ev(async () => { await T.run(4.5); await T.talk(); await T.until('game.ui3.modal?.kind==="credits"', 5); game.ui3.modal.anim.currentTime = 50; });
  check('credits roll after the finale', await ev(() => game.ui3.modal?.kind === 'credits' && document.querySelectorAll('.m-credits figure').length === game.party.length)); await ev(() => dbg.advance(0.05)); await shot('credits', 400);
  await page.keyboard.press('Escape'); await ev(() => T.until('!game.adv.busy', 20));
  const post = await ev(async () => { const A = game.adv; const r = { done: A.s.done, free: game.mode === 'play' && !game.cine && !game.cam.override, open: dbg.STORY.REGION_ORDER.every(x => A.isOpen(x)), master: game.inv.master > 0, caught: !!game.dex.eternatus?.caught };
    await T.reload(); const Z = game.x.alphas.find(a => a.id === 'zygarde'); r.n = game.x.alphas.length; dbg.tp(Z.x + 8, Z.z); await T.until(() => Z.c, 10); await T.run(1); r.waits = !game.battle && !game.cine; r.label = A.interactable()?.label;
    const before = game.party.length + game.box.length; game.dex.zygarde = { seen: true, caught: true, count: 1 }; const c0 = A.s.cash; game.onKey('KeyE'); await T.until('!!game.battle', 10); await T.win(); await T.run(3); r.paid = A.s.cash > c0 && game.party.length + game.box.length === before;
    const F = A.finalA; dbg.tp(F.x + 10, F.z); await T.until(() => F.c, 10); game.onKey('KeyE'); await T.until('game.ui3.open', 3); game.ui3.nav('ok'); await T.until('!!game.battle', 15); r.ray = game.battle?.enemy.id; game.endBattle('flee'); return r; });
  check('free roam continues after the ending', post.done && post.free && post.open && post.master && post.caught, post);
  check('bosses can be rematched in the postgame', post.n === 6 && post.waits && post.label?.includes('Rematch') && post.paid && post.ray === 'rayquaza');
  done();
};
