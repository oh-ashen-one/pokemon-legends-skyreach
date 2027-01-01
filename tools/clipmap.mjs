// Maps source animation clips to the game's roles.
const ZA = { idle: ['0000'], battle: ['0001', '0000'], fidget: ['0010', '0012', '0320'], walk: ['0030'], run: ['0100', '0030'], sleep: ['0281', '0271'], wake: ['0282', '0272'], eat: ['0294', '0291'], roar: ['0300', '0310'], attack: ['0400'], attack2: ['0410', '0400'], ranged: ['0450', '0400'], beamStart: ['0460', '0420'], beam: ['0461', '0421', '0490'], beamEnd: ['0462', '0422'], hit: ['0500'], hit2: ['0501', '0500'], faint: ['0520'], down: ['0521'], cheer: ['0550'], notice: ['0560'] };
const LG = { idle: ['fi01_wait01'], battle: ['ba10_waitA01'], fidget: ['kw34_lonely01', 'kw30_hate01', 'kw01_wait01'], walk: ['fi20_walk01'], run: ['fi21_run01', 'fi20_walk01'], sleep: ['kw21_sleepB01', 'kw20_drowseB01', 'fi01_wait01'], wake: ['kw20_drowseC01', 'kw30_hate01'], eat: ['kw50_eatB01'], roar: ['kw36_mad01', 'ba21_tokusyu01'], attack: ['ba20_buturi01'], attack2: ['ba20_buturi01'], ranged: ['ba21_tokusyu01'], beamStart: ['ba21_tokusyu01'], beam: ['ba10_waitA01'], beamEnd: ['ba10_waitA01'], hit: ['ba30_damageS01'], hit2: ['ba30_damageS01'], faint: ['ba41_down01'], cheer: ['kw32_happyB01'], notice: ['kw30_hate01'] };
const CH = { idle: ['Idle'], battle: ['Battle Idle', 'Idle'], fidget: ['Idle Variation', 'Refresh'], walk: ['Idle'], run: ['Idle'], sleep: ['Idle'], wake: ['Refresh'], eat: ['Idle'], roar: ['Roar'], attack: ['Attack 1'], attack2: ['Attack 2', 'Attack 1'], ranged: ['Ranged Attack 1'], beamStart: ['Ranged Attack 2'], beam: ['Ranged Attack 2 (Loop', 'Battle Idle', 'Idle'], beamEnd: ['Battle Idle', 'Idle'], hit: ['Damage 1'], hit2: ['Damage 2', 'Damage 1'], faint: ['Down'], cheer: ['Happy'], notice: ['Roar'] };
const pick = (names, map, match) => { const o = {}; for (const [k, vs] of Object.entries(map)) for (const v of vs) { const i = names.findIndex(n => match(n, v)); if (i >= 0) { o[k] = i; break; } } return o; };

export function zaMap(names) {
  const code = n => (n.match(/(\d)(\d{4})_/) || []);
  const has = p => names.some(n => code(n)[1] === p && code(n)[2] === '0400');
  const pre = ['0', '1', '2', '3'].find(has);
  const m = pick(names, ZA, (n, v) => code(n)[1] === pre && code(n)[2] === v);
  const alt = ['2', '1', '3'].find(p => p !== pre && names.some(n => code(n)[1] === p && code(n)[2] === '0030'));
  if (alt) Object.assign(m, pick(names, { hover: ['0000'], hoverBattle: ['0001', '0000'], fly: ['0030'], flyFast: ['0100', '0030'], flyRoar: ['0300'], flyAttack: ['0400'], flyBeam: ['0461'], flyHit: ['0500'] }, (n, v) => code(n)[1] === alt && code(n)[2] === v));
  return m;
}
export const lgMap = names => pick(names, LG, (n, v) => n.includes(v));
export const chMap = names => pick(names, CH, (n, v) => n === v || n.startsWith(v));

const near = (a, b, e = 0.06) => Math.abs(a - b) <= e;
const inR = (a, lo, hi) => a >= lo - 0.04 && a <= hi + 0.04;
const isB = n => /battle|combat|fight|ready|guard|stance/i.test(n);
const isFace = (n, d) => d < 0.45 || /blink|^\d{5} |eye0|mouth0|loop0|face only|reference pose|source only/i.test(n);

// SV clips follow a fixed template with characteristic durations.
function findTurns(names, dur) {
  const out = [];
  for (let i = 1; i < names.length - 4; i++) {
    const nm = /right/i.test(names[i]) && /left/i.test(names[i + 1]);
    const eq = near(dur[i], dur[i + 1], 0.03) && inR(dur[i], 0.5, 1.6);
    if (nm || (eq && near(dur[i], 1, 0.03) && dur[i + 4] < 0.2 && /turn|bank|pivot|rotat/i.test(names[i] + names[i + 1]))) { out.push(i); i += 10; }
  }
  return out;
}
function findBlock(names, d, from, to) {
  let best = -1, bs = -1e9;
  for (let s = from + 10; s + 5 < to; s++) {
    let sc = 0;
    if (near(d[s + 2], 1, 0.04)) sc += 3; if (near(d[s + 5], 1, 0.04)) sc += 3;
    if (inR(d[s - 5], 0.65, 0.85)) sc += 2; if (inR(d[s - 4], 0.45, 0.85)) sc += 2; if (inR(d[s - 3], 0.75, 1.25)) sc += 2;
    if (inR(d[s - 2], 0.6, 1.05)) sc += 1.5; if (inR(d[s - 1], 1.1, 1.6)) sc += 1.5; if (inR(d[s], 0.25, 0.75)) sc += 2;
    if (d[s + 1] >= 1.1) sc += 1; if (d[s + 3] >= 1.2) sc += 1; if (d[s - 6] >= 1.4) sc += 1.5;
    for (let k = 0; k < 3; k++) if (/stun|daze|dizz|stagger/i.test(names[s + k])) sc += 1;
    for (let k = 3; k < 5; k++) if (/faint|collaps|down|knock/i.test(names[s + k])) sc += 1;
    if (sc > bs) { bs = sc; best = s; }
  }
  return [best, bs];
}
function head(names, dur, start, t) {
  let idle = start, battle = start, f = start + 1;
  if (t - start >= 2) { if (isB(names[start]) && !isB(names[start + 1])) { idle = start + 1; f = start + 2; } else if (isB(names[start + 1])) { battle = start + 1; f = start + 2; } }
  return { idle, battle, fidget: f < t ? f : idle, walk: t + 2, run: t + 3 };
}
const ROAR = /roar|\bcry\b|howl|\bcall|bellow|shout|screech|shriek|scream|yell|growl|bark|caw|squawk|chirp|sing|hiss|snarl|wail|cackle|neigh|hoot|croak|bugle|squeal|trumpet/i;

export function svMap(names, dur, over = {}) {
  const warn = []; const turns = findTurns(names, dur);
  if (!turns.length) return { m: {}, warn: ['FATAL noturn'] };
  const t = turns[0], t2 = turns[1] ?? names.length;
  const m = head(names, dur, 0, t);
  let [s, sc] = findBlock(names, dur, t, t2);
  let air = false, a0 = -1;
  const second = () => { let h = t2 - 1; while (h > 0 && t2 - h < 4) { const p = h - 1; if (isFace(names[p], dur[p])) break; if (!air && p <= s + 8) break; if (air && t2 - h >= 2 && !isB(names[p]) && !/idle|hover/i.test(names[p])) break; h--; } return h; };
  if (sc < 14 && turns[1]) { const [s2, sc2] = findBlock(names, dur, t2, turns[2] ?? names.length); if (sc2 >= 14) { air = true; s = s2; sc = sc2; a0 = second(); } }
  if (sc < 14) return { m: {}, warn: ['FATAL noblock ' + sc] };
  if (sc < 18) warn.push('block' + sc);
  const a = s - 8;
  Object.assign(m, { attack: a, attack2: a + 1, ranged: a + 2, beamStart: a + 3, beam: a + 4, beamEnd: a + 5, hit: s - 2, hit2: s - 1, faint: s + 3, down: s + 4 });
  // landing clip ends the jump group
  let land = -1; for (let i = t + 4; i < t + 14; i++) if (dur[i] < 0.2 && near(dur[i + 2], 0.4, 0.08)) { land = i + 4; break; }
  if (land < 0) { land = t + 11; warn.push('noland'); }
  let end = air ? a0 : a; // exclusive end of the ground-side field clips
  // sleep triplet: symmetric in/out durations
  let sl = -1, ss = -1;
  for (let i = land + 1; i + 2 < end - 3; i++) {
    let q = 0; const txt = names[i] + ' ' + names[i + 1] + ' ' + names[i + 2];
    if (/sleep|doz|\bnap|snooz|slumber|yawn|drows|nod off/i.test(txt)) q += 4; if (/wake|waking|awake/i.test(names[i + 2])) q += 3; if (/wake|waking|awake/i.test(names[i]) && !/sleep/i.test(names[i])) q -= 5;
    if (near(dur[i], dur[i + 2], 0.05)) q += 3; if ([1.33, 1.67, 2.5].some(v => near(dur[i], v, 0.04))) q += 2;
    if (/rest/i.test(txt) && !/sleep/i.test(txt)) q -= 3; if (/eat|chew/i.test(txt)) q -= 4;
    if (q > ss) { ss = q; sl = i; }
  }
  const hasSleep = sl >= 0 && ss >= 5;
  if (hasSleep) { m.sleep = sl + 1; m.wake = sl + 2; } else { m.sleep = m.idle; m.wake = m.fidget; warn.push('nosleep'); }
  const e0 = hasSleep ? sl + 3 : land + 1;
  let eatEnd = -1; // index after the last eat triplet
  if (hasSleep && e0 + 2 < end && (dur[e0] <= 1.0 || /eat|chew|food|feed/i.test(names.slice(e0, e0 + 3).join(' ')))) {
    m.eat = e0 + 1; eatEnd = e0 + 3;
    if (eatEnd + 2 < end && (/eat|chew|food|feed|graz|mouth|bite|nibble|snack|meal|berry|peck|nibble/i.test(names.slice(eatEnd, eatEnd + 3).join(' ')) || (!air && a - eatEnd >= 5 && dur[eatEnd] < 1.0 && !ROAR.test(names[eatEnd])))) eatEnd += 3;
  } else m.eat = m.idle;
  if (air) {
    const tail = eatEnd > 0 ? eatEnd : e0; const n = a0 - tail;
    if (n !== 5) warn.push('airtail' + n);
    const g = head(names, dur, a0, t2);
    m.cheer = n >= 5 ? a0 - 3 : m.fidget; m.notice = n >= 5 ? a0 - 2 : s + 6;
    m.battle = g.battle; m.roar = a - 1;
    Object.assign(m, { hover: g.idle, hoverBattle: g.battle, fly: g.walk, flyFast: g.run, flyRoar: a - 1, flyAttack: a, flyBeam: a + 4, flyHit: s - 2, air: 1 });
  } else {
    let r = a - 2;
    if (eatEnd > 0 && a - eatEnd >= 1 && a - eatEnd <= 5) { r = eatEnd; if (r !== a - 2) warn.push('roar' + (r - a)); }
    else if (!hasSleep) r = a - 1;
    else if (eatEnd > 0) { warn.push('gap' + (a - eatEnd)); const c = [a - 2, a - 3, a - 4, a - 1].find(i => ROAR.test(names[i])); if (c) r = c; }
    m.roar = r;
    const ok = i => i < names.length && !isFace(names[i], dur[i]);
    m.cheer = ok(s + 6) ? s + 6 : r; m.notice = ok(s + 7) ? s + 7 : (m.fidget !== m.idle ? m.fidget : r);
    if (m.fidget === m.idle) m.fidget = m.notice;
    if (turns[1]) {
      const h = second(); const g = head(names, dur, h, t2); const txt = names.slice(h, t2 + 4).join(' ');
      if (/swim|water|tread|paddle|sand/i.test(txt)) { m.swimIdle = h; m.swim = g.walk; }
      else { Object.assign(m, { hover: g.idle, hoverBattle: g.battle, fly: g.walk, flyFast: g.run });
        const [s2, sc2] = findBlock(names, dur, t2, turns[2] ?? names.length);
        if (sc2 >= 14) { m.flyHit = s2 - 2; m.flyBeam = s2 - 4; const rr = t2 + 12; if (rr < s2 - 5) { m.flyRoar = rr; m.flyAttack = rr + 1; } } }
    }
  }
  Object.assign(m, over);
  return { m, warn, s };
}
