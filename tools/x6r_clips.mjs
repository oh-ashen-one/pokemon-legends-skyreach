// Clip-role mapping for the sixth expansion. Extends tools/clipmap.mjs with exact source codes and fallbacks.
import { svMap, zaMap, lgMap } from './clipmap.mjs';

const CODES = { idle: ['0000', '0001'], battle: ['0001', '0000'], fidget: ['0010', '0011', '0012', '0320'], walk: ['0030', '0100'], run: ['0100', '0030'], sleep: ['0281', '0271'], wake: ['0282', '0272'], eat: ['0294', '0291'], roar: ['0300', '0310'], attack: ['0400', '0410', '0450'], attack2: ['0410', '0400'], ranged: ['0450', '0400'], beamStart: ['0460', '0420'], beam: ['0461', '0421', '0490'], hit: ['0500', '0501'], hit2: ['0501', '0500'], faint: ['0520'], down: ['0521'], cheer: ['0550'], notice: ['0560'] };
const FIELD = ['sleep', 'wake', 'eat', 'cheer'];
const code = n => { const m = (n || '').match(/(?:^|_)(\d)(\d{4})[_ ]/); return m ? [m[1], m[2]] : null; };

// names: clip names; src: optional source codes (Scarlet/Violet extras.sourceClip); dur: durations.
const SW = { idle: ['fi01_wait01', 'kw01_wait01', 'ba10_waitA01', 'ba10_waitB01'], battle: ['ba10_waitA01', 'ba10_waitB01'], fidget: ['kw34_lonely01', 'kw35_playA01', 'ba10_waitB01'], walk: ['fi20_walk01', 'fi21_run01'], run: ['fi21_run01', 'fi20_walk01'],
  sleep: ['kw21_sleepB01', 'kw20_drowseB01'], eat: ['kw50_eatB01'], roar: ['ba02_roar01', 'kw36_mad01'], attack: ['ba20_buturi01', 'ba21_tokusyu01'], attack2: ['ba20_buturi02'], ranged: ['ba21_tokusyu01'],
  hit: ['ba30_damageS01'], faint: ['ba41_down01'], cheer: ['kw32_happyB01'], notice: ['kw30_hate01', 'kw31_question01'] };
export function mapClips(game, names, src, dur, over = {}) {
  if (game === 'sword-shield') {
    const m = {}; for (const [k, l] of Object.entries(SW)) for (const c of l) { const i = names.indexOf(c); if (i >= 0) { m[k] = i; break; } }
    return apply(m, names, over);
  }
  if (game === 'lets-go-eevee') {
    const m = lgMap(names); const f = re => { const i = names.findIndex(n => re.test(n)); return i < 0 ? undefined : i; };
    const fill = (k, ...res) => { if (m[k] === undefined) for (const re of res) { const i = f(re); if (i !== undefined) { m[k] = i; break; } } };
    fill('idle', /fi01_wait/, /kw01_wait/, /ba10_wait/); fill('walk', /fi20_walk/, /fi21_run/); fill('run', /fi21_run/, /fi20_walk/);
    fill('attack', /ba20_buturi/, /ba21_tokusyu/); fill('hit', /ba30_damage/); fill('faint', /ba41_down/, /ba4\d_down/);
    fill('sleep', /kw21_sleepB/, /kw20_drowseB/); fill('ranged', /ba21_tokusyu/); fill('cheer', /kw32_happy/);
    const a2 = f(/ba20_buturi02/); if (a2 !== undefined) m.attack2 = a2;
    return apply(m, names, over);
  }
  const codes = names.map((n, i) => code(src[i]) || code(n));
  let heur = {}, warn = [];
  if (game === 'scarlet-violet') { const r = svMap(names, dur); heur = r.m; warn = r.warn; }
  // Scarlet/Violet exports omit the code on the first idle and walk clips; infer them from their neighbours.
  const coded = codes.filter(Boolean).length;
  if (coded < names.length * 0.5) { const m = { ...heur }; delete m.air; if (!heur.air) { delete m.fly; delete m.flyFast; } return { ...apply(m, names, over), air: !!heur.air, warn, how: 'heuristic' }; }
  for (let i = 0; i < names.length; i++) {
    if (codes[i]) continue;
    const nx = codes[i + 1], pv = codes[i - 1];
    if (nx && nx[1] === '0100') codes[i] = [nx[0], '0030'];
    else if (nx && /^00(01|1\d|2\d)$/.test(nx[1])) codes[i] = [nx[0], '0000'];
    else if (pv && /^002\d$/.test(pv[1])) codes[i] = [pv[0], '0030'];
  }
  const sets = {}; codes.forEach((c, i) => { if (c && c[1][0] < '5') (sets[c[0]] ||= {})[c[1]] ??= i; });
  const fights = p => sets[p] && (sets[p]['0400'] !== undefined || sets[p]['0450'] !== undefined) && sets[p]['0520'] !== undefined;
  const order = ['0', '2', '1', '3', '4'];
  let pre = over.pre || order.find(fights);
  if (pre === undefined) { const m = game === 'scarlet-violet' ? { ...heur } : zaMap(names); const air = !!m.air; delete m.air; return { ...apply(m, names, over), air, warn, how: 'fallback' }; }
  const pick = (p, k) => { for (const c of CODES[k]) if (sets[p]?.[c] !== undefined) return sets[p][c]; };
  const m = {}; for (const k in CODES) { const i = pick(pre, k); if (i !== undefined) m[k] = i; }
  const ground = pre !== '0' && sets['0'] && (sets['0']['0000'] !== undefined) && (sets['0']['0030'] !== undefined || sets['0']['0100'] !== undefined);
  let air = false;
  if (ground && over.ground !== false) {
    // Ground locomotion with airborne combat, as the earlier pipeline did for birds.
    m.fly = m.walk; m.flyFast = m.run ?? m.walk;
    m.idle = pick('0', 'idle'); m.walk = pick('0', 'walk'); m.run = pick('0', 'run');
    for (const k of ['fidget', 'notice', ...FIELD]) { const i = pick('0', k); if (i !== undefined) m[k] = i; }
    air = pre === '2';
    if (!air) { delete m.fly; delete m.flyFast; }
  } else if (ground) { for (const k of FIELD) { const i = pick('0', k); if (i !== undefined && m[k] === undefined && over.field) m[k] = i; } }
  return { ...apply(m, names, over), air, warn: [], how: 'codes' + pre };
}
function apply(m, names, over) {
  for (const [k, v] of Object.entries(over.clips || {})) { if (v === null) { delete m[k]; continue; } const i = names.findIndex(n => new RegExp(v).test(n)); if (i >= 0) m[k] = i; }
  return { m, air: false, warn: [], how: 'names' };
}
