// Builds src/roster.json and copies models, art and icons for the expansion roster.
import fs from 'node:fs'; import sharp from 'sharp';
fs.copyFileSync('src/moves2.js', 'work/x2/moves2.mjs'); const { MOVES2 } = await import('../work/x2/moves2.mjs');
const kebab = s => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const base = fs.readFileSync('src/data.js', 'utf8');
const M = {};
for (const m of base.matchAll(/(\w+): M\('([^']+)', '(\w+)', (\d+), [\d.]+, '(\w+)'/g)) M[m[1]] = { id: m[1], type: m[3], power: +m[4], kind: m[5], cat: m[5] === 'dash' || ['earthquake', 'stoneEdge'].includes(m[1]) ? 'p' : 's' };
for (const [id, , type, power, , kind, , x = {}] of MOVES2) M[id] = { id, type, power, kind, cat: x.cat };
const BANNED = new Set('splash flail bounce babyDollEyes tackle quickAttack vineWhip waterGun ember confusion dragonAscent bite mistyExplosion swift gigaImpact hyperBeam doubleEdge breakingSwipe bulldoze nightShade gunkShot'.split(' '));
const SIG = new Set('judgment bitterBlade armorCannon pyroBall torchSong fieryDance magmaStorm waterShuriken snipeShot originPulse aquaStep electroDrift overdrive flowerTrick drumBeating glaiveRush collisionCourse direClaw precipiceBlades oblivionWing psystrike accelerock stoneAxe diamondStorm shadowForce spiritShackle astralBarrage rageFist dragonDarts roarOfTime spacialRend nightDaze wickedBlow kowtowCleave gigatonHammer behemothBlade makeItRain meteorMash'.split(' '));
const dims = JSON.parse(fs.readFileSync('work/x2/pv.json'));
const SIZE = { gyarados: 1.4, kyogre: 1.7, dondozo: 0.75, 'roaring-moon': 1.1, aerodactyl: 1.2, yveltal: 1.5, steelix: 0.95, dialga: 0.95, palkia: 1.2, giratina: 1.05, groudon: 1.2, xerneas: 1.05, koraidon: 1.0, miraidon: 0.95, zacian: 1.2, zygarde: 1.1, metagross: 1.5, chandelure: 1.0, tinkaton: 1.0, flareon: 1.25, 'great-tusk': 1.05, 'chien-pao': 1.4, aurorus: 1.1, tyrantrum: 1.15, skeledirge: 1.5, sharpedo: 1.9, mew: 2.6, mimikyu: 2.3, excadrill: 1.9, moltres: 1.3, articuno: 1.5, zapdos: 1.6, 'flutter-mane': 1.3, arceus: 1.3, abomasnow: 1.3 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

async function hue(file) { // dominant hue of an artwork
  const { data } = await sharp(file).resize(64, 64).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let x = 0, y = 0, w = 0, l = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 200) continue; const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; l += mx; n++; if (d < 0.12) continue;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= Math.PI / 3; x += Math.cos(h) * d; y += Math.sin(h) * d; w += d; }
  return Math.atan2(y, x);
}
export async function shinyHue(a, b) { if (!fs.existsSync(b)) return 2.2; let d = await hue(b) - await hue(a); d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 0.9) d = (d < 0 ? -1 : 1) * 1.9; return +d.toFixed(2); }

const out = {};
for (const line of fs.readFileSync('tools/roster.txt', 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [l, r = ''] = line.split('|'); const [id, biome, rarity, behavior, temper, time, ...flags] = l.trim().split(/\s+/);
  const D = JSON.parse(fs.readFileSync(`work/x2/dex/${id}.json`)); const dim = dims[id];
  const moves = r.trim().split(/\s+/).filter(Boolean); for (const m of moves) if (!M[m]) throw new Error(id + ' bad move ' + m);
  const phys = D.stats[1] >= D.stats[3];
  const learn = Object.values(M).filter(m => D.learn[kebab(m.id)] !== undefined && !BANNED.has(m.id) && !SIG.has(m.id));
  const score = m => { const stab = D.types.includes(m.type); const same = moves.filter(k => M[k].type === m.type).length; const kinds = moves.filter(k => M[k].kind === m.kind).length;
    const hasFast = moves.some(k => M[k].power <= 75), hasBig = moves.some(k => M[k].power >= 105);
    return (stab ? (same === 0 ? 7 : same === 1 ? 4 : same === 2 ? 0.5 : -3) : (same ? -4 : (moves.some(k => !D.types.includes(M[k].type)) ? -2 : 2))) + (m.kind === 'dash' && kinds >= 3 ? -3 : 0) + ((m.cat === 'p') === phys ? 2.5 : -1.5) - kinds * 1.2 + (D.learn[kebab(m.id)] >= 0 ? 1.2 : 0) + (!hasFast && m.power <= 75 ? 2 : 0) + (!hasBig && m.power >= 105 ? 2 : 0) + (hasBig && m.power >= 115 ? -1 : 0) + (m.kind === 'nova' ? -0.8 : 0) + rnd() * 2; };
  while (moves.length < 4) { const c = learn.filter(m => !moves.includes(m.id)).map(m => [m.id, score(m)]).sort((a, b) => b[1] - a[1]); if (!c.length) { moves.push(['swift', 'doubleEdge', 'hyperBeam', 'bodySlam'].find(k => !moves.includes(k))); console.log('fallback', id); continue; } moves.push(c[0][0]); }
  moves.sort((a, b) => M[a].power - M[b].power);
  const [sx, sy, sz] = dim.size; const h = Math.max(sy, Math.max(sx, sz) * 0.55);
  const target = clamp(1.1 + h * 0.8, 1.4, 5.2); const scale = SIZE[id] || +clamp(target / h, 0.7, 2.4).toFixed(2);
  const core = dim.core; const radius = +clamp(Math.max(Math.min(core[0], sy * 1.2), core[2] * 0.7, sy * 0.4) * scale * 0.55, 0.55, 3.2).toFixed(2);
  const e = { name: D.name, dex: D.dex, types: D.types, stats: D.stats, height: D.height, weight: D.weight, genus: D.genus, flavor: D.flavor, rate: D.rate, biome, rarity, behavior, temper, time, moves, scale, radius, speed: +clamp(3.5 + D.stats[5] / 16, 4, 12).toFixed(1) };
  for (const f of flags) { const [k, v] = f.split('='); if (k === 'w') e.water = true; else if (k === 'roam') e.roam = true; else if (k === 'boss' || k === 'lair') e[k] = v; else e.weather = k; }
  if (dim.air) e.air = true;
  e.hue = await shinyHue(`work/x2/dex/${id}.png`, `work/x2/dex/${id}_shiny.png`);
  out[id] = e;
  fs.copyFileSync(`work/x2/out/${id}.glb`, `assets/models/${id}.glb`);
  await sharp(`work/x2/dex/${id}.png`).resize(400, 400).webp({ quality: 85 }).toFile(`assets/img/art/${id}.webp`);
  await sharp(`work/x2/dex/${id}_icon.png`).trim().resize(160, 160, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 85 }).toFile(`assets/img/icon/${id}.webp`);
}
fs.writeFileSync('src/roster.json', JSON.stringify(out).replace(/\},"/g, '},\n"'));
const used = new Set(Object.values(out).flatMap(e => e.moves)); console.log(Object.keys(out).length, 'species,', used.size, 'moves used; unused:', MOVES2.map(m => m[0]).filter(m => !used.has(m)).join(' '));
for (const id in out) console.log(id.padEnd(13), out[id].scale, out[id].radius, out[id].moves.join(' '));
