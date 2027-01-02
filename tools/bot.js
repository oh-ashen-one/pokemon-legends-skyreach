// Playtest bot. Plays the campaign from a new save through the ending using only the inputs and
// menu actions a player has. Injected into the page by tools/x3_playthrough.mjs.
(() => {
  const g = window.game, D = window.dbg, T = D.TER, { SPECIES, MOVES, EVOS, GOODS, BALLS, effectiveness, evoRoot } = D.DATA, { matchup } = D.CX, S = D.STORY;
  const A = g.adv, P = g.player;
  const d2 = (a, x, z) => Math.hypot(a.x - x, a.z - z);

  // ------------------------------------------------------------ navigation grid
  const C = 4, B = T.BOUNDS, W = Math.ceil((B.x1 - B.x0) / C), H = Math.ceil((B.z1 - B.z0) / C), N = W * H;
  const hgt = new Float32Array(N), kind = new Uint8Array(N), cost = new Float32Array(N), reg = new Uint8Array(N), pen = new Float32Array(N);
  const REGS = ['valley', ...T.BIOME_IDS, 'summit'];
  const cx = i => B.x0 + (i % W + 0.5) * C, cz = i => B.z0 + (Math.floor(i / W) + 0.5) * C;
  const cell = (x, z) => Math.max(0, Math.min(H - 1, Math.floor((z - B.z0) / C))) * W + Math.max(0, Math.min(W - 1, Math.floor((x - B.x0) / C)));
  const nrm = P.pos.clone();
  for (let i = 0; i < N; i++) {
    const x = cx(i), z = cz(i), h = g.groundAt(x, z); hgt[i] = h; cost[i] = 1.6;
    reg[i] = d2(T.L.summit, x, z) < 66 ? 7 : REGS.indexOf(T.biomeAt(x, z, 0.5) || 'valley');
    if (!T.inBounds(x, z, 6) || T.lavaAt(x, z) > 0.3) kind[i] = 0;
    else if (h < -0.9) kind[i] = T.biomeAt(x, z, 0.2) === 'swamp' ? 0 : 2;
    else { kind[i] = 1; if (D.nearCollider(x, z, 0.8)) cost[i] += 4; if (T.getNormal(x, z, nrm).y < 0.75) cost[i] += 3; if (h < -0.3) cost[i] += 1.5; }
  }
  const mark = pts => { for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2) || 1; for (let s = 0; s <= n; s++) { const i = cell(ax + (bx - ax) * s / n, az + (bz - az) * s / n); if (kind[i] === 1) cost[i] = 1; } } };
  T.trails.forEach(t => mark(t.pts)); T.PATHS.forEach(mark); mark(T.ascentPath);
  const gs = new Float32Array(N), from = new Int32Array(N), stamp = new Int32Array(N); let gen = 0;
  function astar(sx, sz, tx, tz, surf, limit = 120000) {
    const s = cell(sx, sz); let t = cell(tx, tz); gen++;
    const open = REGS.map(r => A.isOpen(r)); const arenas = Object.keys(D.X.ALPHAS).map(id => T.SITES[SPECIES[id].alpha]).filter(a => A.sealedArena(a.x, a.z));
    const pass = i => kind[i] && (kind[i] === 1 || surf) && open[reg[i]] && !(arenas.length && arenas.some(a => Math.hypot(a.x - cx(i), a.z - cz(i)) < 28));
    if (!pass(t)) { let best = -1, bd = 1e9; for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) { const i = t + dz * W + dx; if (i >= 0 && i < N && pass(i) && dx * dx + dz * dz < bd) { bd = dx * dx + dz * dz; best = i; } } if (best < 0) return null; t = best; }
    const heap = [], push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const tx_ = t % W, tz_ = Math.floor(t / W); const hfn = i => Math.hypot(i % W - tx_, Math.floor(i / W) - tz_) * 1.15;
    gs[s] = 0; stamp[s] = gen; from[s] = -1; push(hfn(s), s); let n = 0, found = false;
    while (heap.length && n++ < limit) {
      const [, i] = pop(); if (i === t) { found = true; break; }
      const ix = i % W;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || ix + dx < 0 || ix + dx >= W) continue; const j = i + dz * W + dx; if (j < 0 || j >= N || !pass(j)) continue;
        const L = dx && dz ? 1.414 : 1; let c = (kind[j] === 2 ? 1.3 : cost[j]) * L + pen[j];
        if (kind[i] === 1 && kind[j] === 1) { const dh = hgt[j] - hgt[i]; if (dh > C * L * 0.95) continue; if (dh < -C * L * 1.3) c += 6; c += Math.max(0, dh) * 0.15; }
        if (kind[i] !== kind[j]) c += 4;
        const v = gs[i] + c; if (stamp[j] !== gen || v < gs[j]) { stamp[j] = gen; gs[j] = v; from[j] = i; push(v + hfn(j), j); }
      }
    }
    if (!found) return null; const out = []; for (let i = t; i !== -1 && i !== s; i = from[i]) out.push([cx(i), cz(i)]); return out.reverse();
  }

  // ------------------------------------------------------------ bot
  const bot = window.bot = {
    cfg: {}, mx: 0, mz: 0, sprint: false, path: null, pi: 0, goal: null, stuckT: 0, last: [0, 0], stucks: 0, think: 0, log: { fights: [], events: [], stuck: [], evos: [] }, extra: 0, wait: 0, ignore: new Map(), fails: {},
    apply(I) { I.world = true; I.x = this.mx; I.y = this.mz; I.sprint = this.sprint; I.up = 0; },
    stop() { this.mx = this.mz = 0; this.sprint = false; },
    dir(x, z, sprint) { const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz) || 1; this.mx = dx / d; this.mz = dz / d; this.sprint = !!sprint; g.cam.yaw = Math.atan2(-dx, -dz); },
    note(m) { this.log.events.push(`${Math.round(g.playTime / 60)}m ${m}`); },
    // Walk toward a point. Returns true on arrival.
    go(x, z, r = 2.5, dt = 0.05) {
      const d = d2(P.pos, x, z); if (d < r) { this.stop(); this.path = null; return true; }
      if (this.travel(x, z, d)) return false;
      // Sun Mesa is only reachable by its spiral ramp.
      const M = T.SITES.mesaTop; if (M && Math.hypot(x - M.x, z - M.z) < 30 && P.pos.y < M.y - 5 && d < 260) {
        const R = this.ramp ||= (() => { const o = [], p = T.trails.find(t => t.id === 'mesa').pts; for (let k = 0; k < p.length - 1; k++) { const n = Math.ceil(Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]) / 6); for (let s = 0; s < n; s++) { const f = s / n, a = p[k][0] + (p[k + 1][0] - p[k][0]) * f, b = p[k][1] + (p[k + 1][1] - p[k][1]) * f; o.push([a, b, g.groundAt(a, b)]); } } return o; })();
        let bi = 0, bd = 1e9; R.forEach((q, i) => { const e = d2(P.pos, q[0], q[1]) + Math.abs(q[2] - P.pos.y) * 2; if (e < bd) { bd = e; bi = i; } });
        if (bd < 14 || (this.onRamp && bd < 30)) { this.onRamp = true; const q = R[Math.min(R.length - 1, bi + 2)]; this.path = null; this.dir(q[0], q[1], true); return false; }
        this.onRamp = false; if (this.go(R[0][0], R[0][1], 4, dt)) this.onRamp = true; return false; }
      this.onRamp = false;
      if (!this.goal || Math.hypot(this.goal[0] - x, this.goal[1] - z) > 10 || !this.path) { this.goal = [x, z]; this.path = d < 14 ? [] : astar(P.pos.x, P.pos.z, x, z, !!g.x.mountFor('water')) || []; this.pi = 0; this.stuckT = 0; this.last = [P.pos.x, P.pos.z]; if (!this.path.length && d >= 14) this.nopath = (this.nopath || 0) + 1; }
      while (this.pi < this.path.length && d2(P.pos, ...this.path[this.pi]) < (P.mount ? 5 : 3)) this.pi++;
      const w = this.pi < this.path.length - 1 ? this.path[Math.min(this.path.length - 1, this.pi + 1)] : [x, z];
      if (this.jig > 0) { this.jig -= dt; this.mx = this.jx; this.mz = this.jz; return false; }
      if (d > 90 && !P.mount && g.x.mountFor('land') && !this.noMount && g.time > (this.mountAt || 0) && !this.hunting) { this.mountAt = g.time + 5; P.toggleMount(); }
      if (d < 25 && P.mount && !P.mountWater) P.dismount();
      this.dir(w[0], w[1], d > 20 && (P.mount || P.stamina > 0.3 || this.sprint && P.stamina > 0.05));
      this.stuckT += dt;
      if (this.stuckT > 2.5) { const moved = d2(P.pos, ...this.last); this.stuckT = 0; this.last = [P.pos.x, P.pos.z];
        if (moved < 3) { this.stucks++; const i = cell(w[0], w[1]); pen[i] += 30; for (const o of [1, -1, W, -W]) pen[i + o] += 10; const a = Math.random() * 6.28; this.jx = Math.cos(a); this.jz = Math.sin(a); this.jig = 0.8; P.jump(); if (P.mount && !P.mountWater) { P.dismount(); this.mountAt = g.time + 10; } this.path = null;
          if (this.stucks > 8) { this.log.stuck.push({ at: [P.pos.x | 0, P.pos.z | 0], to: [x | 0, z | 0], step: A.objective() }); this.stucks = 0; this.gaveUp = true;
            // Wedged in the same pocket again: do what a player would and fast travel out.
            if (this.wedge && d2(P.pos, ...this.wedge) < 25 && !A.saga.piece) { this.wedge = null; const l = [['base', T.L.camp.x, T.L.camp.z], ...g.x.camps.filter(c => g.x.s.found[c.id]).map(c => [c.id, c.pos.x, c.pos.z])].sort((p, q) => Math.hypot(p[1] - x, p[2] - z) - Math.hypot(q[1] - x, q[2] - z)); this.wedges = (this.wedges || 0) + 1; const o = l[Math.floor(this.wedges / 3) % Math.min(l.length, 3)]; this.note('unstuck via ' + o[0]); this.pending = g.x.travel(o[0]).then(() => { this.pending = null; this.path = null; }); } else this.wedge = [P.pos.x, P.pos.z]; } }
        else if (moved > 8) this.stucks = Math.max(0, this.stucks - 1); }
      return false;
    },
    travel(x, z, d) {
      if (d < 450 || g.time < (this.travelAt || 0) || P.mountWater || A.saga.piece) return false; this.travelAt = g.time + 20;
      const opts = [['base', T.L.camp.x, T.L.camp.z], ...g.x.camps.filter(c => g.x.s.found[c.id]).map(c => [c.id, c.pos.x, c.pos.z])];
      if (A.x4) for (const w of D.WORLD4.TOWNS) if (A.saga.s.towns[w.id]) opts.push([w.id, w.x, w.z]);
      const best = opts.map(o => [Math.hypot(o[1] - x, o[2] - z), o[0]]).sort((a, b) => a[0] - b[0])[0];
      if (best[0] > d - 300) return false; this.pending = g.x.travel(best[1]).then(() => { this.pending = null; this.path = null; }); this.stop(); return true;
    },

    // ------------------------------------------------------------ team management
    score(m) { const s = SPECIES[m.id]; let f = m.id; while (EVOS[f]) f = EVOS[f][0].to; const bst = SPECIES[f].stats.reduce((a, b) => a + b, 0); return m.level * 3 + bst / 25 + (m.starter ? 25 : 0) + (s.rarity === 'l' ? (this.cfg.legends || g.nuz ? 30 : -200) : 0) + ((this.cfg.likes || []).includes(m.types[0]) ? 20 : 0) + (m.id === 'magikarp' ? -40 : 0); },
    manage() {
      if (g.training?.mode === 'veteran') {
        const reserve = g.party.filter((m, i) => i !== g.lead && m.hp > 0).sort((a,b) => a.level - b.level)[0];
        if (reserve) g.training.holder = reserve.uid;
      }
      // keep the strongest, most varied six
      for (let k = 0; k < 6; k++) {
        const val = (m, team) => this.score(m) - team.filter(o => o !== m && o.types[0] === m.types[0]).length * 15;
        let bi = -1, bv = -1e9; g.box.forEach((m, i) => { const v = val(m, g.party); if (v > bv) { bv = v; bi = i; } }); if (bi < 0) break;
        if (g.party.length < 6) { g.withdraw(bi); continue; }
        let wi = 0, wv = 1e9; g.party.forEach((m, i) => { const v = val(m, g.party); if (v < wv) { wv = v; wi = i; } });
        if (bv > wv + 8) g.swapBox(wi, bi); else break;
      }
      g.party.forEach((m, i) => { for (const e of EVOS[m.id] || []) if (e.stone && g.inv['st_' + e.stone] > 0 && m.hp > 0 && !g.growth.queue.length) { g.x.useItem('st_' + e.stone, i); return; } });
      while (g.inv.candy > 0) { let wi = 0; g.party.forEach((m, i) => { if (m.level < g.party[wi].level) wi = i; }); if (!g.x.useItem('candy', wi)) break; }
      g.party.forEach(m => { if (!g.growth.queue.length && g.growth.ready(m) && m.hp > 0) g.growth.request(m); });
    },
    pick(foe) { let bi = -1, bv = -1e9; g.party.forEach((m, i) => { if (m.hp <= 0) return; const v = (foe ? matchup(m, foe) * 10 : 0) + m.level * 1.2 + (m.hp / m.maxHp) * 6 + (this.cfg.lead === 'starter' && m.starter && m.id !== 'pikachu' && m.id !== 'raichu' ? 12 : 0); if (v > bv) { bv = v; bi = i; } }); return bi; },
    lead(foe) { const i = this.pick(foe); if (i >= 0 && i !== g.lead) g.setLead(i); },
    health() { let a = 0, b = 0; for (const m of g.party) { a += m.hp; b += m.maxHp; } return a / b; },
    balls() { return Object.keys(BALLS).reduce((a, k) => a + (k === 'master' ? 0 : g.inv[k] || 0), 0); },
    heals() { return (g.inv.potion || 0) + (g.inv.hyper || 0); },
    nearestNpc(role) { let b = null, bd = 1e9; for (const n of A.npcs) if (n.def.role === role && A.isOpen(S.PLACES[n.def.at].reg)) { const d = d2(P.pos, n.pos.x, n.pos.z) - (g.x.s.found[n.def.at] || n.def.at === 'base' ? 250 : 0); if (d < bd) { bd = d; b = n; } } return b; },
    shop() {
      for (const k in g.inv) if (GOODS[k]?.sell && !GOODS[k].heal) while (g.inv[k] > 0) A.sell(k);
      const has = k => A.stock().some(s => s.k === k && !s.lock); const buy = (k, n, keep = 0) => { if (!has(k)) return; const p = S.STOCK.find(s => s[0] === k)[1]; while ((g.inv[k] || 0) < n && A.s.cash - p >= keep) if (!A.buy(k).ok) break; };
      if (A.diff.items && A.x4) buy(has('hyper') ? 'hyper' : 'potion', 12); buy(has('hyper') ? 'hyper' : 'potion', has('hyper') ? 6 : 8); buy('revive', 3, 500);
      const ball = has('ultra') ? 'ultra' : has('great') ? 'great' : 'poke'; buy(ball, 10, 300); if (this.balls() < 6) buy('poke', 10);
      for (const m of g.party) for (const e of EVOS[m.id] || []) if (e.stone && !g.inv['st_' + e.stone] && (!this.cfg.stone || m.id !== 'eevee' || e.stone === this.cfg.stone)) { buy('st_' + e.stone, 1, 1500); break; }
      buy('hyper', 10, 3000); if (A.diff.items) buy(has('hyper') ? 'hyper' : 'potion', 10); buy('revive', 5, 3000); buy('candy', 3, 8000);
      this.shopped = A.s.ch;
    },

    // ------------------------------------------------------------ dialogue
    modal() {
      const u = g.ui3, m = u.modal; if (!m) return;
      if (m.kind === 'talk') { m.finish(); if (m.choices) { let i = m.choices.findIndex(c => c.v === this.cfg.starter); if (i < 0 && m.choices.some(c => c.v === 'more')) i = m.choices.findIndex(c => c.v === 'more'); if (i < 0 && m.line?.x4choice) i = this.cfg.lean === 'might' ? 1 : this.cfg.lean === 'mixed' ? (m.line.x4choice === 'fate' ? 0 : 1) : 0; if (i < 0) i = this.answer ?? 0; m.i = i; } u.nav('ok'); this.talkT = (this.talkT || 0) + (m.text?.length || 0) / 18 + 0.8; return; }
      if (m.kind === 'credits') return u.nav('back');
      if (m.kind === 'starter') { m.i = Math.max(0, m.items.findIndex(it => it.v === this.cfg.starter)); return u.nav('ok'); }
      if (m.kind === 'naming') { u.nav('ok'); return u.nav('next'); }
      if (m.kind === 'summary' && g.nuz?.over) return;
      u.nav('ok');
    },
    learn(mon, id) {
      const v = k => { const m = MOVES[k]; return (m.power || 0) * (mon.types.includes(m.type) ? 1.3 : 1) / (1 + m.cd * 0.08); };
      let wi = 0, wv = 1e9; mon.moves.forEach((k, i) => { const dup = mon.moves.filter(o => MOVES[o].type === MOVES[k].type).length > 1 ? 0.8 : 1; const s = v(k) * dup; if (s < wv) { wv = s; wi = i; } });
      return v(id) > wv ? wi : -1;
    },

    // ------------------------------------------------------------ combat
    fight(dt) {
      const b = g.battle, e = b.enemy, a = b.ally;
      if (this.fb !== b) { this.fb = b; this.stop(); this.path = null; this.rec = { foe: e.trainer ? e.trainer.name : e.id, kind: b.big ? 'boss' : e.trainer ? (e.trainer.rival ? 'rival' : e.trainer.x4 ? (e.trainer.boss ? 'cmd' : 'grunt') : 'trainer') : e.guard ? 'guard' : 'wild', lv: e.mon.level, my: A.topLevel(), ch: A.s.done && A.x4 ? 10 + A.saga.s.post.c : A.s.ch + 1, t0: g.playTime, mech: 0 }; this.log.fights.push(this.rec); this.swAt = 0; this.tries = 0; this.wantCatch = !b.big && !e.trainer && !e.guard && this.wants(e); this.dead0 = g.nuz ? g.nuz.s.dead.length : 0; }
      this.rec.t = Math.round(b.t); this.rec.faints = Math.max(this.rec.faints || 0, g.nuz ? g.nuz.s.dead.length - this.dead0 : g.party.filter(m => m.hp <= 0).length); if (b.cx?.mech) { this.rec.mech = b.cx.mech.count; this.rec.mechDone = b.cx.mech.done; }
      if (b.over) { this.stop(); return; }
      if (!a) return this.stop();
      const M = b.cx?.mech; let moved = false;
      if (M) { const goal = M.goal(); if (goal && d2(P.pos, goal.x, goal.z) > 1.2) { this.dir(goal.x, goal.z, true); moved = true; }
        else if (M.danger(P.pos.x, P.pos.z)) { for (let k = 0; k < 12; k++) { const an = k * 0.5236, x = P.pos.x + Math.cos(an) * 6, z = P.pos.z + Math.sin(an) * 6; if (!M.danger(x, z) && d2(M.A, x, z) < M.A.r - 1) { this.dir(x, z, true); moved = true; break; } } } }
      if (!moved) { const d = d2(P.pos, e.pos.x, e.pos.z); const th = b.cx?.threats.find(t => t.at && t.t > b.t && d2(P.pos, t.at.x, t.at.z) < t.r + 0.5);
        if (th && this.cfg.skill > 0.3) this.dir(P.pos.x * 2 - th.at.x + 0.5, P.pos.z * 2 - th.at.z, true);
        else if (d > (b.big ? 26 : 16)) this.dir(e.pos.x, e.pos.z); else if (!b.big && d < 6) this.dir(P.pos.x * 2 - e.pos.x, P.pos.z * 2 - e.pos.z); else this.stop(); }
      this.think -= dt; if (this.think > 0) return; this.think = 0.2;
      if (e.state === 'caught' || g.captures.length || g.throwing || g.balls.length) return;
      if (b.cx?.incoming(0.35) && a.dodgeCd <= 0 && Math.random() < this.cfg.skill) { g.doDodge(); return; }
      const f = a.mon.hp / a.mon.maxHp, ef = e.mon.hp / e.mon.maxHp;
      const canHeal = g.itemsLeft() > 0;
      if (g.nuz && canHeal && f < 0.5 && (this.heals() > 0 || g.inv.oran > 0 || g.inv.sitrus > 0)) { const h0 = a.mon.hp; g.onKey('KeyH'); if (a.mon.hp > h0) this.rec.pots = (this.rec.pots || 0) + 1; }
      if (g.nuz && f < 0.3 && (!canHeal || this.heals() === 0 || g.time < g.potionAt)) { const i = this.pick(e.mon); if (i >= 0 && g.party[i] !== a.mon && g.party[i].hp > g.party[i].maxHp * 0.6 && g.time > (this.nzAt || 0)) { this.nzAt = g.time + 6; g.setLead(i); return; } }
      if (canHeal && f < 0.4 && (this.heals() > 0 || g.inv.oran > 0 || g.inv.sitrus > 0)) { const h0 = a.mon.hp; g.onKey('KeyH'); if (a.mon.hp > h0) this.rec.pots = (this.rec.pots || 0) + 1; }
      if (f < 0.25 && (this.heals() === 0 || !canHeal) && b.t > this.swAt) { const i = g.party.findIndex(m => m !== a.mon && m.hp > m.maxHp * 0.6); if (i >= 0) { this.swAt = b.t + 10; g.setLead(i); return; } }
      if (b.t > this.swAt && b.t > 1) { this.swAt = b.t + 12; const i = this.pick(e.mon); if (i >= 0 && g.party[i] !== a.mon && matchup(g.party[i], e.mon) > matchup(a.mon, e.mon) + 1.5) { g.setLead(i); return; } }
      if (g.nuz && this.wantCatch && this.balls() > 0 && this.tries < 14) { this.bestBall(e); const c = g.catchChance(e); if (c > 0.45 || ef < 0.6 || this.tries > 0) { this.tries++; g.tryThrow(e); return; } }
      if (this.wantCatch && this.balls() > 0 && this.tries < 8) { this.bestBall(e); const c = g.catchChance(e); if (c > 0.5 || ef < 0.45 || (c > 0.3 && ef < 0.7)) { this.tries++; g.tryThrow(e); return; } }
      if (g.bond >= 1 && !this.wantCatch) g.onKey('KeyK');
      let bi = -1, bv = 0; a.mon.moves.forEach((k, i) => { const m = MOVES[k]; if (a.cds[i] > 0 || !m.power) return; let v = m.power * effectiveness(m.type, e.mon.types) * (a.mon.types.includes(m.type) ? 1.2 : 1); if (this.wantCatch && v > 0) v = 400 - v; if (v > bv) { bv = v; bi = i; } });
      if (bi >= 0 && !b.queue) b.command(bi);
      if (b.t > 150 && !b.big && !e.trainer) { this.ignore.set(e, g.time + 300); g.onKey('KeyQ'); }
    },
    bestBall(e) { let bk = null, bv = -1; const keep = g.ballSel; for (const k in BALLS) { if (k === 'master' || !(g.inv[k] > 0)) continue; g.ballSel = k; const v = g.ballMul(e); if (v > bv) { bv = v; bk = k; } } g.ballSel = keep; if (bk && bk !== keep) g.setBall(bk); },
    wants(e) { if (g.nuz) return !!e.nuzOk; const t = A.step; if (t?.k === 'catch' && (A.ch.reg === 'valley' || D.ADV.regAt(e.home.x, e.home.z) === A.ch.reg)) return true; if (this.balls() < 4) return false;
      if (g.party.length < 6) return !g.party.some(m => evoRoot(m.id) === evoRoot(e.id)); return !g.dex[e.id]?.caught && (this.cfg.likes || []).includes(e.mon.types[0]) && Math.random() < 0.5; },

    // ------------------------------------------------------------ overworld
    hunt(dt, mode) {
      const reg = A.ch.reg, surf = !!g.x.mountFor('water'), ok = (x, z) => (surf || z < 580) && (reg === 'valley' || D.ADV.regAt(x, z) === reg) && !A.locked(x, z) && !A.sealedArena(x, z);
      let c = this.prey;
      if (c && (!c.alive || c.mon.hp <= 0 || g.time > this.preyT)) { if (c.alive && g.time > this.preyT) this.ignore.set(c, g.time + 200); c = this.prey = null; }
      if (!c) { let bd = 1e9; for (const o of g.creatures) { if (o.sp.boss || o.alpha || o.legend || o.guard || o.flying || o.sp.water || o.trainer || o.mon.hp <= 0 || (this.ignore.get(o) || 0) > g.time || !ok(o.home.x, o.home.z) || o.mon.level > A.topLevel() + 4) continue;
          if (g.groundAt(o.pos.x, o.pos.z) < -0.5 || !g.x.reach(o.pos.x, o.pos.z)) continue; let d = o.distTo(P.pos); if (g.nuz && g.nuz.can(o)) d -= 150; if (mode === 'catch') d += (g.dex[o.id]?.caught ? 60 : 0) - ((this.cfg.likes || []).includes(o.mon.types[0]) ? 80 : 0); if (d < bd) { bd = d; c = o; } }
        if (c) { this.prey = c; this.preyT = g.time + 60; this.tries = 0; } }
      if (!c) { // head for a spawn point
        if (!this.roamTo || d2(P.pos, this.roamTo.x, this.roamTo.z) < 40 || this.gaveUp) { this.gaveUp = false; const l = [...g.x.slots, ...g.slots].filter(s => (!this.seek || D.NUZ.areaAt(s.x, s.z).id === this.seek) && ok(s.x, s.z) && !SPECIES[s.id].water && s.t <= 0 && d2(P.pos, s.x, s.z) > 60 && g.groundAt(s.x, s.z) > 0).sort((p, q) => d2(P.pos, p.x, p.z) - d2(P.pos, q.x, q.z)); this.roamTo = l[Math.floor(Math.random() * Math.min(5, l.length))]; }
        if (this.roamTo) this.go(this.roamTo.x, this.roamTo.z, 20, dt); return; }
      this.hunting = true; const d = c.distTo(P.pos);
      if (this.gaveUp) { this.gaveUp = false; this.ignore.set(c, g.time + 300); this.prey = null; return; }
      if (d > 18) { this.hunting = d < 60; this.go(c.pos.x, c.pos.z, 15, dt); return; }
      if (P.mount) P.dismount(); this.stop();
      if (g.captures.length || g.throwing || g.balls.length || c.state === 'held' || c.state === 'caught') return;
      if ((mode === 'catch' || (g.nuz && g.nuz.can(c))) && this.tries < 3) { this.bestBall(c); if (g.catchChance(c) > 0.3) { this.tries++; g.tryThrow(c); return; } }
      this.lead(c.mon); g.startBattle(c);
    },
    talk(n, dt) { if (this.go(n.pos.x, n.pos.z, 2.6, dt)) { if (P.mount) P.dismount(); if (g.time > (this.talkAt || 0)) { this.talkAt = g.time + 1; A.talkTo(n); } } },
    world(dt) {
      this.hunting = false; const pc = A.saga.piece;
      if (pc) { const f = (pc.foes || []).find(c => c.alive && c.mon.hp > 0); if (f) { if (P.mount) P.dismount(); if (f.distTo(P.pos) < 16) { this.stop(); this.lead(f.mon); g.startBattle(f); } else this.dir(f.pos.x, f.pos.z, true); return; }
        const q = pc.botGoal ? pc.botGoal() : pc.goal(); if (!q) return this.stop(); if (pc.R0 && pc.s !== undefined && !pc.noMount) { const w = pc.R0.at(pc.R0.near(P.pos, pc.s) + 14); const far = d2(P.pos, q.x, q.z) > 20; const tg = far ? w : q; return this.dir(tg.x, tg.z, true); }
        if (pc.gates) return this.dir(q.x, q.z, true); if (pc.noMount && P.mount) P.dismount(); return this.dir(q.x, q.z, !pc.noMount); }
      const t = (this.cfg.side && A.x4 && A.saga.tracked()) || A.step; if (!t) return this.stop();
      if (this.cur !== t) { this.cur = t; this.stepT = g.playTime; this.prey = null; this.roamTo = null; this.path = null; this.gaveUp = false; this.stucks = 0; this.errand = null; }
      if (g.captures.length || g.throwing || g.balls.length || (g.growth.queue.length && !P.mountWater && !P.mountFly)) return this.stop();
      if (g.time > (this.manAt || 0)) { this.manAt = g.time + 5; this.manage(); }
      if (t.k === 'scene' || t.k === 'call' || t.k === 'end4' || (t.k === 'choose' && !t.who)) return this.stop();
      // errands: heal, shop
      const hard = ['fight', 'raid', 'boss4', 'hunt'].includes(t.k) || (t.k === 'piece' && t.lv) || t.k === 'boss' || t.k === 'rival' || t.k === 'trainers' || t.k === 'duel' || t.mode === 'rampage';
      if (!this.errand) {
        const fainted = g.party.filter(m => m.hp <= 0).length;
        if (this.health() < (g.nuz ? (hard ? 0.9 : 0.7) : hard ? 0.75 : 0.45) || fainted >= 2 || (t.k === 'catch' && this.balls() < 3)) this.errand = { k: 'heal', n: this.nearestNpc('nurse') };
        else if (A.s.ch > 0 && (this.shopped !== A.s.ch || ((t.k === 'boss' || t.k === 'boss4') && this.heals() < 4 && A.s.cash > 1500 && this.shoppedB !== t))) { this.shoppedB = t.k === 'boss' || t.k === 'boss4' ? t : this.shoppedB; this.shopped = A.s.ch; this.errand = { k: 'shop', n: this.nearestNpc('shop') }; }
        else if (A.diff.items && hard && this.heals() < 4 && A.s.cash > 1500 && this.shoppedL !== A.s.losses) { this.shoppedL = A.s.losses; this.errand = { k: 'shop', n: this.nearestNpc('shop') }; }
      }
      if (this.errand) { const E = this.errand; E.t = (E.t || 0) + dt; if (E.t > 400) { this.note('errand timeout ' + E.k); this.errand = null; return; }
        if (this.go(E.n.pos.x, E.n.pos.z, 2.6, dt)) { if (P.mount) P.dismount(); if (E.k === 'heal') { A.talkTo(E.n); this.errand = A.s.cash > 1500 && this.heals() < 5 ? { k: 'shop', n: this.nearestNpc('shop') } : null; } else { this.shop(); this.errand = null; this.manAt = 0; } } return; }
      // forage on the way
      if (!P.mount && this.cfg.forage !== false) { const f = A.items.find(f => f.mesh && A.ripe(f) && d2(P.pos, f.x, f.z) < 2.8); if (f) A.gather(f); }
      if (g.nuz && (hard || t.k === 'wins') && this.balls() > 2) { // claim open encounters in this region first
        const reg = A.ch.reg; if (!this.seek || g.nuz.s.areas[this.seek] || g.time > this.seekT) { if (this.seek) (this.sought ||= {})[this.seek] = 1; this.seek = null;
          const open = D.NUZ.AREAS.filter(a => a.reg === reg && !g.nuz.s.areas[a.id] && !this.sought?.[a.id] && a.id !== 'deep' && (a.id !== 'ascent' || A.s.ch >= 7) && (A.s.ch < 7 || a.reg !== 'valley' || a.id === 'ascent')).sort((p, q) => d2(P.pos, p.x, p.z) - d2(P.pos, q.x, q.z));
          if (open[0]) { this.seek = open[0].id; this.seekT = g.time + 100; this.roamTo = null; this.prey = null; } }
        if (this.seek) { const here = D.NUZ.areaAt(P.pos.x, P.pos.z).id === this.seek; if (!here && !this.prey) { const a = D.NUZ.AREA[this.seek]; if (this.gaveUp) { this.gaveUp = false; this.seekT = 0; } return void this.go(a.x, a.z, 20, dt); } return this.hunt(dt, 'catch'); } }
      if (g.nuz) this.seek = null;
      if (hard && A.topLevel() < Math.min(A.levelCap(), (t.k === 'boss' ? S.BOSS_LV[t.id] - 3 : t.x4 ? (t.lv || t.cmd?.lv || A.ch.lv) - 4 : A.ch.lv - 1) + this.extra) && (this.grindT || 0) < 900) { this.grindT = (this.grindT || 0) + dt; return this.hunt(dt, 'wins'); }
      if (this.gaveUp) { this.gaveUp = false; this.travelAt = 0; }
      if (t.x4) { const X = A.saga, R = X.runs.get(t.key); if (!R) return this.stop(); if (t.k === 'count') return this.hunt(dt, 'wins');
        const p = X.target(t); if (!p) return this.stop();
        const n = R.n || R.npcs.find(n => n.pos === p); if (n) { if (t.team && this.led !== t) { this.led = t; this.lead(D.DATA.makeMon(X.form(t.team[0], t.lv), t.lv)); } return this.talk(n, dt); }
        const c = [R.c, ...R.list.map(o => o.c)].find(c => c?.alive && c.mon.hp > 0 && c.distTo(P.pos) < 22); if (c) { if (P.mount) P.dismount(); this.stop(); this.lead(c.mon); g.startBattle(c); return; }
        if (t.k === 'boss4' && this.led !== t) { this.led = t; this.lead(D.DATA.makeMon(t.id, t.lv)); }
        if (this.go(p.x, p.z, t.k === 'piece' ? 6 : 2.5, dt)) { if (P.mount) P.dismount(); R.cool = Math.min(R.cool, g.time + 1); }
        return; }
      switch (t.k) {
        case 'talk': case 'duel': return this.talk(A.byId[t.who], dt);
        case 'catch': case 'wins': return this.hunt(dt, t.k);
        case 'trainers': { const p = A.target(); const n = A.npcs.find(n => n.pos === p); if (d2(P.pos, p.x, p.z) < 30 && !this.prepped) { this.prepped = t; } if (this.prepped === t && this.led !== n) { this.led = n; this.lead(D.DATA.makeMon(D.DATA.formAt(n.def.team[0], n.def.lv), n.def.lv)); } return this.talk(n, dt); }
        case 'rival': if (this.led !== t) { this.led = t; this.lead(A.rivalTeam(t.id)[0]); } return this.talk(A.rival, dt);
        case 'goto': return void this.go(t.at[0], t.at[1], 5, dt);
        case 'cores': { const o = A.cores.slice().sort((p, q) => d2(P.pos, p.x, p.z) - d2(P.pos, q.x, q.z))[0]; if (!o) return; if (o.c && o.c.alive && o.c.mon.hp > 0 && d2(P.pos, o.c.pos.x, o.c.pos.z) < 20) { if (P.mount) P.dismount(); this.stop(); this.lead(o.c.mon); g.startBattle(o.c); return; } if (A.s.cores[o.id] !== 1 && d2(P.pos, o.x, o.z) < 16 && !o.c) return this.stop(); return void this.go(o.x, o.z, 2, dt); }
        case 'boss': { const p = A.target(); if (this.led !== t) { this.led = t; this.lead(D.DATA.makeMon(t.id, S.BOSS_LV[t.id])); } return void this.go(p.x, p.z, 3, dt); }
      }
    },
    tick(dt) {
      if (this.pending) return;
      if (g.ui3.open) { this.stop(); this.modal(); return; }
      if (g.ui.isOpen) { const i = this.pick(g.battle?.enemy.mon); g.ui.closeMenu(); if (i >= 0) g.setLead(i); return; }
      if (g.mode === 'dead') { if (g.ui._end) { g.ui._end.at = 0; g.ui._endDone(); this.path = null; this.prey = null; this.led = null; this.errand = null; if (this.rec) { this.rec.lost = 1; if (this.rec.kind !== 'wild') { this.extra = Math.min(6, this.extra + 2); this.grindT = 0; } } } return; }
      if (g.cine) return this.stop();
      if (g.battle) return this.fight(dt);
      if (this.fb) { if (this.rec && !this.rec.lost && this.rec.kind !== 'wild' && this.fb.enemy.mon.hp <= 0) { this.extra = 0; this.grindT = 0; } this.fb = null; this.prey = null; this.path = null; }
      if (A.busy || g.growth.busy) return this.stop();
      this.world(dt);
    },
    async run(secs, dt = 1 / 20) {
      const ch = new MessageChannel(); let res; ch.port1.onmessage = () => res(); const yieldNow = () => new Promise(r => { res = r; ch.port2.postMessage(0); });
      const n = Math.round(secs / dt);
      for (let i = 0; i < n; i++) {
        this.tick(dt);
        if (this.pending) { await this.pending; continue; }
        if (A.busy || g.growth.busy || g.mode === 'dead' || g.ui3.open) { await yieldNow(); if ((A.busy || g.growth.busy) && !g.cine && !g.ui3.open && !g.battle) { this.idleN = (this.idleN || 0) + 1; if (this.idleN % 20 === 0) await new Promise(r => setTimeout(r, 5)); } }
        if (g.mode === 'dead') await new Promise(r => setTimeout(r, 20));
        if (!g.ui.isOpen && !g.ui3.blocking) g.step(dt, dt);
        if (i % 10 === 0 && A.x4) { await yieldNow(); if (g.x.loading.size || [...A.saga.runs.values()].some(R => R.boss && !R.boss.c && d2(P.pos, R.boss.x, R.boss.z) < 300)) await new Promise(r => setTimeout(r, 2)); }
        if (this.finished() && !A.busy && g.mode === 'play') break;
        if (g.nuz?.over) break;
      }
      ch.port1.close();
      return { t: Math.round(g.playTime), ch: A.s.done && A.x4 ? 10 + A.saga.s.post.c : A.s.ch + 1, st: A.step?.key || A.s.st, obj: A.objective(), lv: A.topLevel(), losses: A.s.losses, done: this.finished() && !A.busy, over: !!g.nuz?.over, dead: g.nuz?.s.dead.length, pos: [P.pos.x | 0, P.pos.z | 0], party: g.party.map(m => m.id + m.level).join(' '), cash: A.s.cash, stepT: Math.round(g.playTime - (this.stepT || 0)), errand: this.errand?.k, dbg: { y: P.pos.y | 0, mount: P.mountKind, busy: A.busy, gb: g.growth.busy, q: g.growth.queue.length, cap: g.captures.length, th: g.throwing, balls: g.balls.length, mode: g.mode, cine: !!g.cine, ui: g.ui.isOpen, m: g.ui3.modal?.kind, battle: g.battle && [g.battle.enemy.id, g.battle.over, g.battle.enemy.state, g.battle.enemy.mon.hp, !!g.ally, g.battle.t | 0], alphas: g.x.alphas.map(a => a.id + ':' + (a.c?.state || '-') + ':' + Math.round((a.cool || 0) - g.time)), loading: [...g.x.loading], timers: g.timers.length } };
    },
    finished() { if (this.cfg.until && A.s.ch >= this.cfg.until) return true; return A.s.done && (!this.cfg.post || !A.x4 || !A.saga.postCh); },
    init(cfg) {
      this.cfg = { skill: 0.4, ...cfg }; g.bot = this; g.manual = true; g.ui3.fast = true; g.growth.instant = true; A.log = [];
      g.ui3.learn = async (mon, id) => this.learn(mon, id);
      const fade = g.ui.fade.bind(g.ui); g.ui.fade = o => fade(o, 0);
      for (const k of ['toast', 'say', 'popup', 'catchBanner', 'zoneBanner', 'encounterFlash', 'bossIntro', 'damageFlash', 'setBattle', 'setPlayer', 'setParty', 'setTarget', 'setBalls', 'setBoss', 'setPrompt', 'setStealth', 'setReticle', 'setLowHp']) g.ui[k] = () => {};
      for (const k of ['setMarks', 'setFight', 'setWallet', 'setTip', 'setSub', 'setHead', 'chapterCard', 'comboBanner', 'evoShow', 'setEvent', 'setChip']) g.ui3[k] = () => {};
      g.ui.openMenu = (tab, st) => { g.ui._open = true; }; g.ui.closeMenu = () => { g.ui._open = false; }; g.ui.updateMenu = () => {};
      const W = g.world, upd = W.update.bind(W); let k = 0; W.update = dt => { if (++k % 10 === 0) upd(dt * 10); };
      A.onEvolve = m => this.log.evos.push({ to: m.id, lv: m.level, ch: A.s.ch + 1, starter: !!m.starter });
      if (cfg.seed) D.UTIL.reseed(cfg.seed);
    },
    astar,
  };
})();
