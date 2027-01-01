// Nuzlocke mode: permadeath, one catch per named area, a memorial, and an end-of-run summary.
import { SPECIES, evoRoot, DEX_ORDER, itemName } from './data.js';
import { biomeAt, MAP_SIZE, MAP_C, BOUNDS } from './terrain.js';
import { loadModel } from './models.js';
import { esc } from './ui4.js';

export const NUZ_ROWS = [
  { k: 'nuz', t: 'Nuzlocke Mode', sub: 'Fainted Pokémon are gone for good. Catch only the first Pokémon in each area.', def: false },
  { k: 'dupes', need: 'nuz', t: 'Skip duplicates', sub: 'Families you have already caught don’t use up an area.', def: true },
  { k: 'shiny', need: 'nuz', t: 'Bonus shiny encounters', sub: 'Shiny Pokémon can always be caught, even in a used area.', def: true },
  { k: 'nick', need: 'nuz', t: 'Nicknames', sub: 'Give every Pokémon that joins you a name.', def: false },
];

// [id, name, x, z] per region. Every point belongs to the nearest seed in its own region.
const SEEDS = {
  valley: [['camp', 'Camp Meadow', 0, 215], ['plains', 'Sunmeadow Heart', 10, 110], ['clover', 'Clover Fields', -190, 300], ['moon', 'Moonstone Rise', 110, 320], ['shore', 'Mirror Shore', 150, 110], ['deep', 'Mirror Depths', 290, 120], ['wood', 'Whisperwood Edge', -230, 130], ['grove', 'Elder Thicket', -340, 200], ['ruins', 'Old Ruins', -300, -30], ['ember', 'Ember Slopes', 90, -70], ['shrine', 'Shrine Pass', -170, -150], ['ascent', 'Skyreach Ascent', 150, -280]],
  coast: [['westbay', 'Driftwood Strand', -150, 500], ['harbor', 'Harbor Dunes', 60, 490], ['delta', 'River Mouth', 250, 500], ['light', 'Lighthouse Point', 380, 550], ['tide', 'Tidepool Flats', 570, 510]],
  swamp: [['stilt', 'Stiltwater Shallows', -400, 480], ['witch', 'Witch’s Fen', -620, 580], ['heart', 'Mire Heart', -560, 400], ['reed', 'Reedbank', -640, 330]],
  canyon: [['gate', 'Gorge Gate', 510, 40], ['oasis', 'Oasis Cut', 640, -20], ['mine', 'Mineshaft Gulch', 540, 180], ['ribs', 'Titan’s Ribs', 600, 340], ['dust', 'Dustwind Pass', 420, 320]],
  grave: [['belfry', 'Belfry Hill', -540, -70], ['crypt', 'Crypt Road', -560, 50], ['cata', 'Catacomb Row', -650, 170], ['barrow', 'Weeping Barrows', -520, 210]],
  snow: [['pass', 'Frostpine Pass', -480, -230], ['glacier', 'Glacier Hollow', -610, -240], ['ridge', 'Rime Ridge', -560, -330], ['crown', 'Crown Approach', -610, -420]],
  volcano: [['ash', 'Ashfall Road', 400, -220], ['forge', 'Forge Scar', 520, -160], ['flow', 'Emberflow', 620, -230], ['slag', 'Slag Fields', 450, -360]],
};
export const AREAS = Object.entries(SEEDS).flatMap(([reg, l]) => l.map(([id, name, x, z]) => ({ id, name, x, z, reg })));
const BY_REG = {}; for (const a of AREAS) (BY_REG[a.reg] ||= []).push(a);
export const AREA = Object.fromEntries(AREAS.map(a => [a.id, a]));
export function areaAt(x, z) {
  const l = BY_REG[biomeAt(x, z, 0.5) || 'valley']; let b = l[0], bd = 1e9;
  for (const a of l) { const d = (a.x - x) ** 2 + (a.z - z) ** 2; if (d < bd) { bd = d; b = a; } } return b;
}

const NAMES = { fire: ['Blaze', 'Cinder', 'Flint', 'Scorch', 'Kindle', 'Torch'], water: ['Splash', 'Ripple', 'Marina', 'Bubbles', 'Finn', 'Brook'], grass: ['Sprout', 'Fern', 'Moss', 'Basil', 'Clover', 'Thistle'], electric: ['Volt', 'Sparky', 'Zap', 'Jolt', 'Amp', 'Static'],
  ice: ['Flurry', 'Frost', 'Glacier', 'Sleet', 'Crystal'], fighting: ['Rocky', 'Champ', 'Brawn', 'Kicks', 'Dojo'], poison: ['Venom', 'Nox', 'Toxin', 'Miasma'], ground: ['Digger', 'Dune', 'Quake', 'Sandy', 'Clay'], flying: ['Zephyr', 'Gale', 'Skye', 'Talon', 'Wisp'],
  psychic: ['Nova', 'Luna', 'Oracle', 'Mystic', 'Echo'], bug: ['Buzzy', 'Nibbles', 'Chitin', 'Hopper', 'Silk'], rock: ['Boulder', 'Pebble', 'Granite', 'Onyx', 'Flint'], ghost: ['Spooky', 'Wraith', 'Shade', 'Boo', 'Haunt'], dragon: ['Draco', 'Fang', 'Wyrm', 'Scales', 'Rex'],
  dark: ['Midnight', 'Rogue', 'Raven', 'Dusk', 'Bandit'], steel: ['Anvil', 'Rivet', 'Chrome', 'Bolt', 'Sterling'], fairy: ['Pixie', 'Glimmer', 'Twinkle', 'Belle', 'Charm'], normal: ['Buddy', 'Mochi', 'Biscuit', 'Scout', 'Maple', 'Pip'] };
export const nickIdeas = (m, seed = 0) => { const l = [...(NAMES[m.types[0]] || []), ...NAMES.normal, 'Ace', 'Comet', 'Atlas', 'Juno', 'Koda', 'Miso']; return [0, 1, 2, 3].map(i => l[(seed * 4 + i) % l.length]); };

// Objectives that would need more catches than a run allows.
const ALT = new WeakMap();
export function nuzStep(t) {
  if (!t || t.k !== 'catch') return t; let o = ALT.get(t);
  if (!o) { o = { ...t, k: 'wins', alt: true, text: t.text.replace('Catch wild Pokémon', 'Train against wild Pokémon').replace('Catch Pokémon', 'Train against wild Pokémon'), tip: t.tip ? 'Only your first encounter in each area can be caught. Press [Q] to battle.' : undefined }; ALT.set(t, o); }
  return o;
}
const seen = g => DEX_ORDER.filter(id => g.dex[id]?.seen).length;
const ev = (g, k) => g.flags.adv?.ev?.[k] || 0;
export const NUZ_QUESTS = {
  dex15: { desc: 'Spot 15 different species.', val: seen }, dex40: { desc: 'Spot 40 different species.', val: seen }, dex80: { desc: 'Spot 80 different species.', val: seen },
  night: { desc: 'Defeat 5 wild Pokémon after dark.', val: g => ev(g, 'win_night') }, storm: { desc: 'Defeat 3 wild Pokémon in rain or a storm.', val: g => ev(g, 'win_wet') },
  types: { desc: 'Spot Pokémon covering 12 different types.', val: g => new Set(DEX_ORDER.filter(id => g.dex[id]?.seen).flatMap(id => SPECIES[id].types)).size },
  shiny: { desc: 'Encounter a shiny Pokémon.', val: g => ev(g, 'shiny') },
};
export const NUZ_SIDES = { q_research: { desc: 'Spot 12 different species', kind: 'seen', ask: ['I’m cataloguing Skyreach’s Pokémon, but I can’t leave my post.', 'Could you spot 12 different species for the survey?'] } };
export const nuzItem = k => k === 'revive' ? 'hyper' : k;
export const nuzItems = o => { if (!o?.revive) return o; const r = { ...o }; r.hyper = (r.hyper || 0) + r.revive; delete r.revive; return r; };

export class Nuzlocke {
  constructor(A) { this.A = A; this.g = A.g; this.queue = []; }
  static make(o) { return { dupes: !!o.dupes, shiny: !!o.shiny, nick: !!o.nick, areas: {}, dead: [], caught: 0 }; }
  get s() { return this.A.on ? this.A.s?.nuz || null : null; }
  get on() { return !!this.s; }
  setup() {
    this.queue = []; this.cur = null; this.over = false; this.here = null; if (!this.on) return; const g = this.g;
    if (g.inv.revive) { g.inv.potion = (g.inv.potion || 0) + g.inv.revive; } delete g.inv.revive;
    for (const p of g.pickups || []) p.kind = nuzItem(p.kind);
    for (const m of g.party) if (m.starter && !m.met) { m.met = 'Base Camp'; this.joined(m); }
  }
  dupe(id) { const r = evoRoot(id); for (const k in this.g.dex) if (this.g.dex[k].caught && SPECIES[k] && evoRoot(k) === r) return true; return false; }
  // Why a wild Pokémon may or may not be caught: 'new' | 'mine' | 'shiny' | 'gift' | 'dupe' | 'used' | 'guard'
  rule(c) {
    if (c.sp.boss || c.alpha) return 'gift';
    if (c.nuzOk) return 'mine';
    if (c.guard || c.scripted) return 'guard';
    if (c.mon.shiny && this.s.shiny) return 'shiny';
    const a = areaAt(c.home.x, c.home.z); if (this.s.areas[a.id]) return 'used';
    if (this.s.dupes && this.dupe(c.id)) return 'dupe';
    return 'new';
  }
  can(c) { return !this.on || ['new', 'mine', 'shiny', 'gift'].includes(this.rule(c)); }
  why(c) { const r = this.rule(c), a = areaAt(c.home.x, c.home.z); return r === 'used' ? `You’ve already used your encounter in ${a.name}.` : r === 'dupe' ? `${SPECIES[c.id].name} is a duplicate. Find a new family in ${a.name}.` : r === 'guard' ? 'Story encounters can’t be caught in Nuzlocke mode.' : ''; }
  // Claim the area's encounter. Returns false when this Pokémon can't be caught.
  meet(c, quiet) {
    if (!this.on || c.trainer || c.noCatch) return true; const g = this.g, r = this.rule(c), a = areaAt(c.home.x, c.home.z);
    if (c.mon.shiny && !c.nuzSeen) { c.nuzSeen = 1; this.A.event('shiny'); }
    if (r === 'new') { c.nuzOk = a.id; this.s.areas[a.id] = { id: c.id, got: 0 }; this.cur = c; g.ui.toast(`${SPECIES[c.id].name} is your one encounter in ${a.name}!`, { kind: 'level', label: 'Nuzlocke', icon: SPECIES[c.id].icon }); g.save(); return true; }
    if (r === 'shiny') { c.nuzOk = 'shiny'; g.ui.toast(`Bonus encounter! You can catch this shiny ${SPECIES[c.id].name}.`, { kind: 'level', label: 'Nuzlocke', icon: SPECIES[c.id].icon }); return true; }
    if (r === 'mine' || r === 'gift') return true;
    if (!quiet && (r === 'dupe' || !c.nuzTold)) { c.nuzTold = 1; if (r === 'dupe' || quiet === false) g.ui.toast(this.why(c), { kind: 'warn', label: 'Nuzlocke' }); }
    return false;
  }
  caught(c, mon) {
    if (!this.on) return; const a = AREA[c.nuzOk]; mon.met = a ? a.name : areaAt(c.home.x, c.home.z).name; this.s.caught++;
    if (a && this.s.areas[a.id]) this.s.areas[a.id].got = 1; if (this.cur === c) this.cur = null;
  }
  joined(m) { if (!this.on) return; m.met ||= areaAt(this.g.player.pos.x, this.g.player.pos.z).name; m.metLv ||= m.level; if (this.s.nick && !m.nick) this.queue.push(m); }
  rename(m, n) { n = String(n || '').trim().slice(0, 12); if (!n) return; m.nick = n; m.name = n; }
  async askName(m) { const g = this.g; const n = await g.ui3.naming({ title: `Name your ${SPECIES[m.id].name}`, icon: SPECIES[m.id].art || SPECIES[m.id].icon, ideas: seed => nickIdeas(m, seed) }); this.rename(m, n || nickIdeas(m)[0]); g.save(); }
  fell(m, b) {
    if (!this.on || m.dead) return; const g = this.g, e = b?.enemy; m.dead = 1; m.hp = 0;
    const by = !e ? 'the wilds' : e.trainer ? `${e.trainer.name}’s ${SPECIES[e.id].name}` : SPECIES[e.id].name;
    this.s.dead.push({ id: m.id, name: m.name, lv: m.level, by, at: areaAt(g.player.pos.x, g.player.pos.z).name, met: m.met || 'Skyreach', from: m.metLv || m.level, ch: this.A.s.done ? 'Postgame' : `Ch. ${this.A.s.ch + 1}`, t: Math.round(g.playTime) });
    g.ui.toast(`${m.name} has fallen. Rest in peace.`, { kind: 'warn', label: 'Farewell', icon: SPECIES[m.id].icon });
    this.bury();
  }
  // Move the fallen out of the party.
  bury() {
    if (!this.on) return; const g = this.g; for (const m of [...g.party, ...g.box]) if (m.hp <= 0 && !m.dead) { this.fell(m, g.battle); return; }
    const lead = g.party[g.lead]; if (!g.party.some(m => m.dead) && !g.box.some(m => m.dead)) return;
    if (g.ally?.mon.dead) g.recall(true);
    g.party = g.party.filter(m => !m.dead); g.box = g.box.filter(m => !m.dead); g.growth.queue = g.growth.queue.filter(q => !q.mon.dead);
    g.lead = Math.max(0, g.party.indexOf(lead));
  }
  // After a wipe, survivors in the Box step in. Returns true when the run is over.
  wiped() {
    const g = this.g; this.bury(); if (this.over) return true;
    if (g.party.length) return false;
    if (g.box.length) { g.box.sort((a, b) => b.level - a.level); while (g.party.length < 6 && g.box.length) { const m = g.box.shift(); g.party.push(m); loadModel(m.id); } g.lead = 0; this.rescued = true; g.after(3, () => g.ui.toast('Your reserves from the Box have stepped in.', { kind: 'info', label: 'Nuzlocke' })); return false; }
    this.end(); return true;
  }
  async end() {
    const g = this.g, A = this.A, s = A.s, N = this.s; this.over = true; N.over = 1;
    g.mode = 'dead'; g.recall(true); document.exitPointerLock?.(); g.audio.music(null); g.resetHud(); g.ui.showHud(false);
    if (!g.noSave) try { localStorage.removeItem('skyreach-save-v1'); } catch {}
    const mins = Math.round(g.playTime / 60), best = N.dead.slice().sort((a, b) => b.lv - a.lv)[0];
    const html = `<div class="fallen">${N.dead.slice(-12).map(d => `<figure><img src="${SPECIES[d.id].icon}" alt=""><b>${esc(d.name)}</b><small>Lv. ${d.lv} · ${esc(d.by)}</small></figure>`).join('')}</div>`;
    const v = await g.ui3.summary({ kick: `Nuzlocke · ${A.diff.name}`, title: 'Run Over', text: `Your last Pokémon has fallen. ${best ? `${best.name} carried the team furthest, reaching Lv. ${best.lv}.` : ''} Skyreach will remember them.`,
      stats: [['Reached', s.done ? 'Postgame' : `Chapter ${s.ch + 1}`], ['Guardians', String(Object.keys(s.bosses).length)], ['Caught', String(N.caught)], ['Fallen', String(N.dead.length)], ['Trainers', String(Object.keys(s.beaten).length)], ['Time', `${Math.floor(mins / 60)}h ${mins % 60}m`]],
      html, buttons: [{ t: 'New Run', v: 'new' }, { t: 'Title Screen', v: 'title' }] });
    this.result = v; const o = { diff: s.diff, nuz: true, dupes: N.dupes, shiny: N.shiny, nick: N.nick };
    if (v === 'new') { g.opts = o; await g.start('new'); } else { const ns = g.noSave; g.noSave = true; await g.quit(); g.noSave = ns; }
  }
  update(idle) {
    if (!this.on) return; const g = this.g;
    if (this.cur && !this.cur.alive) this.cur = null;
    if (idle && this.queue.length) { const m = this.queue.shift(); if (!m.dead && !m.nick) this.A.run(() => this.askName(m)); }
    if (g.inv.revive) { g.inv.hyper = (g.inv.hyper || 0) + g.inv.revive; delete g.inv.revive; }
  }
  status(a) { const r = this.s.areas[a.id]; return !r ? 'open' : r.got ? 'caught' : this.cur?.nuzOk === a.id ? 'live' : 'lost'; }
  chip() {
    const P = this.g.player.pos, a = areaAt(P.x, P.z), st = this.status(a), r = this.s.areas[a.id];
    const txt = st === 'open' ? '<span class="ok">Encounter available</span>' : st === 'live' ? `<span class="gold">Catch ${esc(SPECIES[r.id].name)}!</span>` : `<span class="no">${st === 'caught' ? 'Caught' : 'Missed'} ${esc(SPECIES[r.id].name)}</span>`;
    return `<div>${esc(a.name)} · ${txt}${this.s.dead.length ? ` · ✝ ${this.s.dead.length}` : ''}</div>`;
  }
  fightTag(c) { if (!this.on || c.trainer || c.noCatch) return ''; const r = this.rule(c); return r === 'mine' ? (c.nuzOk === 'shiny' ? 'Bonus shiny: catch it!' : 'Your one catch here!') : r === 'gift' ? '' : 'Can’t be caught'; }
  overlay(base) {
    const sig = Object.keys(this.s.areas).length + ':' + (this.A.ovSig || '') + !!base; if (this.ovSig === sig) return this.ov;
    const N = 192, c = this.ov ||= Object.assign(document.createElement('canvas'), { width: N, height: N }); const x = c.getContext('2d'), im = x.createImageData(N, N), cells = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const wx = MAP_C.x + ((i + 0.5) / N - 0.5) * MAP_SIZE, wz = MAP_C.z + ((j + 0.5) / N - 0.5) * MAP_SIZE; cells.push(wx < BOUNDS.x0 || wx > BOUNDS.x1 || wz < BOUNDS.z0 || wz > BOUNDS.z1 ? null : areaAt(wx, wz)); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = cells[k]; if (!a) continue; const o = k * 4, edge = (i < N - 1 && cells[k + 1] && cells[k + 1] !== a) || (j < N - 1 && cells[k + N] && cells[k + N] !== a);
      const col = edge ? [255, 255, 255, 170] : this.s.areas[a.id] ? [30, 30, 40, 130] : [60, 220, 120, 45]; im.data.set(col, o); }
    x.putImageData(im, 0, 0); if (base) x.drawImage(base, 0, 0); this.ovSig = sig; return c;
  }
  journal() {
    const N = this.s, A = this.A;
    const mem = `<h3 class="pk-h3">✝ Memorial <em>${N.dead.length}</em><small>Nuzlocke · ${esc(A.diff.name)}</small></h3>` + (N.dead.length ? `<div class="pk-mem">${N.dead.slice().reverse().map((d, i) => `<div class="grave" data-nav="n4:m${i}"><img src="${SPECIES[d.id].icon}" alt=""><div><b>${esc(d.name)} <span>Lv. ${d.from} → ${d.lv}</span></b><small>${d.name !== SPECIES[d.id].name ? esc(SPECIES[d.id].name) + ' · ' : ''}Met in ${esc(d.met)}</small><small>Fell to ${esc(d.by)} in ${esc(d.at)} · ${d.ch}</small></div></div>`).join('')}</div>` : '<div class="pk-empty">No one has fallen. Keep it that way.</div>');
    const used = Object.keys(N.areas).length;
    const areas = `<h3 class="pk-h3">Encounters <em>${used}/${AREAS.length}</em><small>${[N.dupes && 'Dupes skipped', N.shiny && 'Shiny bonus', N.nick && 'Nicknames'].filter(Boolean).join(' · ')}</small></h3><div class="pk-areas">${AREAS.map(a => { const r = N.areas[a.id], st = this.status(a); return `<div class="${st}${A.isOpen(a.reg) ? '' : ' lock'}" data-nav="n4:${a.id}">${r ? `<img src="${SPECIES[r.id].icon}" alt="">` : '<i></i>'}<b>${esc(a.name)}</b><small>${st === 'open' ? (A.isOpen(a.reg) ? 'Open' : 'Sealed') : st === 'caught' ? 'Caught' : st === 'live' ? 'Active' : 'Missed'}</small></div>`; }).join('')}</div>`;
    return { top: mem, bottom: areas };
  }
}
