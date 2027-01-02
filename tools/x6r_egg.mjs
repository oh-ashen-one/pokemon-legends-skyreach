// Converts a Sword/Shield model exported as Panda3D .egg files into an intermediate GLB for tools/x6r_build.mjs.
// node tools/x6r_egg.mjs <dir> [out.glb] [id]
import { Document, NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';
import fs from 'node:fs'; import path from 'node:path';
import { Matrix4, Vector3, Quaternion, Euler } from 'three';
import { readJSON } from './x6r_lib.mjs';

const U = 0.01; // centimetres -> metres
const nums = s => s.trim().split(/\s+/).map(Number);

// ---------- parsing ----------
function parseModel(text) {
  const mats = new Map(), texs = new Map(), joints = [], pools = new Map(), polys = new Map();
  const head = text.slice(0, text.indexOf('<Group>'));
  for (const m of head.matchAll(/<Material>\s*(\S+)\s*\{([\s\S]*?)\n\}/g)) {
    const o = {}; for (const s of m[2].matchAll(/<Scalar>\s*([\w-]+)\s*\{\s*([^}]*?)\s*\}/g)) o[s[1]] = s[2]; mats.set(m[1], o);
  }
  for (const m of head.matchAll(/<Texture>\s*(\S+)\s*\{\s*"([^"]+)"([\s\S]*?)\n\}/g)) {
    const o = { file: m[2] }; for (const s of m[3].matchAll(/<Scalar>\s*([\w-]+)\s*\{\s*([^}]*?)\s*\}/g)) o[s[1]] = s[2]; texs.set(m[1], o);
  }
  // Walk the body line by line, tracking brace depth.
  const lines = text.slice(head.length).split('\n');
  const stack = []; let pool = null, v = null, poly = null, cur = null;
  const top = k => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i].k === k) return stack[i]; return null; };
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i].trim(); if (!L) continue; let m;
    if ((m = L.match(/^<Joint>\s*(\S+)\s*\{/))) { const j = { name: m[1], parent: top('j')?.j ?? null, w: [], i: joints.length }; joints.push(j); stack.push({ k: 'j', j }); continue; }
    if (L.startsWith('<Transform>')) { stack.push({ k: 't' }); continue; }
    if (L.startsWith('<Matrix4>')) { let s = ''; while (!lines[++i].includes('}')) s += ' ' + lines[i]; top('j').j.m = nums(s); continue; }
    if ((m = L.match(/^<Group>\s*(\S*)\s*\{/))) { stack.push({ k: 'g', name: m[1] }); continue; }
    if ((m = L.match(/^<VertexPool>\s*(\S+)\s*\{/))) { pool = { name: m[1], v: new Map() }; pools.set(m[1], pool); stack.push({ k: 'p' }); continue; }
    if ((m = L.match(/^<Vertex>\s*(\d+)\s*\{/))) { v = { p: nums(lines[++i]), n: [0, 1, 0], uv: [0, 0] }; pool.v.set(+m[1], v); stack.push({ k: 'v' }); continue; }
    if ((m = L.match(/^<Normal>\s*\{([^}]*)\}/))) { if (v) v.n = nums(m[1]); continue; }
    if ((m = L.match(/^<UV>\s*(\S*)\s*\{([^}]*)\}/))) { if (v) { if (m[1]) v.uv1 = nums(m[2]); else v.uv = nums(m[2]); } continue; }
    if ((m = L.match(/^<RGBA>\s*\{([^}]*)\}/))) { if (v) v.c = nums(m[1]); continue; }
    if (L.startsWith('<Polygon>')) { poly = { t: [] }; stack.push({ k: 'f' }); continue; }
    if ((m = L.match(/^<MRef>\s*\{\s*(\S+)\s*\}/))) { poly.m = m[1]; continue; }
    if ((m = L.match(/^<TRef>\s*\{\s*(\S+)\s*\}/))) { poly.t.push(m[1]); continue; }
    if (L.startsWith('<VertexRef>')) {
      let s = L; while (!/<Ref>\s*\{[^}]*\}\s*\}/.test(s) && i < lines.length - 1) s += ' ' + lines[++i].trim();
      const ref = s.match(/<Ref>\s*\{\s*(\S+)\s*\}/)[1]; const idx = nums(s.slice(s.indexOf('{') + 1, s.indexOf('<', 1)));
      if (poly) {
        const g = top('g')?.name || ''; const key = `${ref}|${poly.m}`;
        if (!polys.has(key)) polys.set(key, { pool: ref, mat: poly.m, t: poly.t, group: g, idx: [] });
        const o = polys.get(key).idx; for (let k = 1; k + 1 < idx.length; k++) o.push(idx[0], idx[k], idx[k + 1]);
      } else { const w = +(s.match(/membership\s*\{\s*([^}]*?)\s*\}/)?.[1] ?? 1); cur = top('j')?.j; if (cur) cur.w.push({ ref, idx, w }); }
      continue;
    }
    if (L === '}') { const e = stack.pop(); if (e?.k === 'v') v = null; if (e?.k === 'f') poly = null; continue; }
  }
  return { mats, texs, joints, pools, polys: [...polys.values()] };
}

function parseAnim(text) {
  const tracks = new Map(); let fps = 30, frames = 0;
  const re = /<Table>\s*("?[^"\s{]+"?)\s*\{\s*<Xfm\$Anim>\s*\S*\s*\{([\s\S]*?)<V>\s*\{([^}]*)\}/g;
  for (const m of text.matchAll(re)) {
    const f = +(m[2].match(/fps\s*\{\s*([\d.]+)/)?.[1] || 30); fps = f;
    const c = m[2].match(/contents\s*\{\s*(\w+)/)?.[1]; if (c !== 'ijkhprxyz') throw new Error('unexpected anim layout ' + c);
    const a = Float64Array.from(nums(m[3])); tracks.set(m[1].replace(/"/g, ''), a); frames = Math.max(frames, a.length / 9);
  }
  return { tracks, fps, frames };
}
const D2R = Math.PI / 180;
// Panda's Y-up hpr with order "srpht": roll, then pitch, then heading.
const hpr = (h, p, r, q) => q.setFromEuler(new Euler(p * D2R, h * D2R, -r * D2R, 'YXZ'));

// ---------- textures ----------
const imgCache = new Map();
async function img(file) {
  if (!imgCache.has(file)) { const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); imgCache.set(file, { d: data, w: info.width, h: info.height }); }
  return imgCache.get(file);
}
const wrap = (x, mode) => { if (mode === 'clamp') return Math.min(1, Math.max(0, x)); if (mode === 'mirror') { const t = ((x % 2) + 2) % 2; return t > 1 ? 2 - t : t; } return x - Math.floor(x); };
function samp(I, u, v, wu, wv, out) { // u,v in egg space (v up), bilinear
  const x = wrap(u, wu) * I.w - 0.5, y = (1 - wrap(v, wv)) * I.h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const cl = (a, n) => a < 0 ? 0 : a >= n ? n - 1 : a;
  const a = (cl(y0, I.h) * I.w + cl(x0, I.w)) * 4, b = (cl(y0, I.h) * I.w + cl(x0 + 1, I.w)) * 4, c = (cl(y0 + 1, I.h) * I.w + cl(x0, I.w)) * 4, d = (cl(y0 + 1, I.h) * I.w + cl(x0 + 1, I.w)) * 4;
  for (let k = 0; k < 4; k++) out[k] = (I.d[a + k] * (1 - fx) + I.d[b + k] * fx) * (1 - fy) + (I.d[c + k] * (1 - fx) + I.d[d + k] * fx) * fy;
  return out;
}
const png = (d, w, h) => sharp(Buffer.from(d.buffer, d.byteOffset, d.byteLength), { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();

// How the texture's alpha behaves over the triangles that use it.
function alphaUse(T, verts, idx) {
  let lo = 0, mid = 0, n = 0, sum = 0; const A = [0, 0, 0, 0];
  for (let t = 0; t < idx.length; t += 3) {
    const a = verts[idx[t]].uv, b = verts[idx[t + 1]].uv, c = verts[idx[t + 2]].uv;
    for (const [x, y, z] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) {
      const w = x + y + z; samp(T.I, (a[0] * x + b[0] * y + c[0] * z) / w, (a[1] * x + b[1] * y + c[1] * z) / w, T.wu, T.wv, A);
      n++; sum += A[3]; if (A[3] < 40) lo++; else if (A[3] < 225) mid++;
    }
  }
  return { lo: lo / n, mid: mid / n, mean: sum / n / 255 };
}

// Rasterise a two-layer material into one texture covering the used UV range.
async function bakeLayers(verts, idx, base, layer, emi, o) {
  let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9;
  for (const i of idx) { const [u, v] = verts[i].uv; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const du = Math.max(u1 - u0, 1e-4), dv = Math.max(v1 - v0, 1e-4);
  const pw = du * base.I.w, ph = dv * base.I.h; const k = Math.min(4, 512 / Math.max(pw, ph));
  const W = Math.max(16, Math.round(pw * k)), H = Math.max(16, Math.round(ph * k));
  const out = new Uint8Array(W * H * 4), em = emi ? new Uint8Array(W * H * 4) : null, done = new Uint8Array(W * H);
  const A = [0, 0, 0, 0], B = [0, 0, 0, 0], E = [0, 0, 0, 0];
  const P = i => [(verts[i].uv[0] - u0) / du * W, (1 - (verts[i].uv[1] - v0) / dv) * H];
  const put = (x, y, u, v, lu, lv) => {
    samp(base.I, u, v, base.wu, base.wv, A); samp(layer.I, lu, lv, layer.wu, layer.wv, B);
    const p = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) {
      const a = A[c] * o.tint[c], b = B[c] * o.ltint[c] + o.ladd[c] * 255;
      let r;
      if (o.under) r = b + (a - b) * (A[3] / 255);
      else if (o.keepA) r = a + (b - a) * (B[3] / 255) * o.over;
      else r = a + (b - a) * (B[3] / 255) * o.over + o.ladd[c] * 255 * (B[3] / 255) * (1 - o.over);
      out[p + c] = Math.min(255, r);
    }
    out[p + 3] = o.keepA ? A[3] : 255;
    if (em) { samp(emi.I, u, v, emi.wu, emi.wv, E); for (let c = 0; c < 3; c++) em[p + c] = Math.min(255, out[p + c] * E[c] / 255 * o.emi); em[p + 3] = 255; }
    done[y * W + x] = 1;
  };
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, l] = [idx[t], idx[t + 1], idx[t + 2]]; const a = P(i), b = P(j), c = P(l);
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(den) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 2)), x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + 2));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 2)), y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + 2));
    const eps = -2.5 / Math.max(4, Math.sqrt(Math.abs(den)));
    const vi = verts[i], vj = verts[j], vl = verts[l];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den, w1 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den, w2 = 1 - w0 - w1;
      const inside = w0 >= 0 && w1 >= 0 && w2 >= 0;
      if (!inside && (done[y * W + x] || w0 < eps || w1 < eps || w2 < eps)) continue;
      const L = (key, n) => (vi[key] || vi.uv)[n] * w0 + (vj[key] || vj.uv)[n] * w1 + (vl[key] || vl.uv)[n] * w2;
      put(x, y, L('uv', 0), L('uv', 1), L('uv1', 0), L('uv1', 1));
      if (!inside) done[y * W + x] = 2;
    }
  }
  // fill the background with the mean colour so mips stay clean
  let m = [0, 0, 0], n = 0; for (let i = 0; i < W * H; i++) if (done[i] && out[i * 4 + 3] > 100) { n++; for (let c = 0; c < 3; c++) m[c] += out[i * 4 + c]; }
  for (let i = 0; i < W * H; i++) {
    if (!done[i] || (o.keepA && out[i * 4 + 3] < 20)) { for (let c = 0; c < 3; c++) out[i * 4 + c] = m[c] / (n || 1); if (!done[i]) out[i * 4 + 3] = o.keepA ? 0 : 255; }
    if (em) em[i * 4 + 3] = 255;
  }
  return { png: await png(out, W, H), em: em && await png(em, W, H), map: ([u, v]) => [(u - u0) / du, 1 - (v - v0) / dv] };
}

// Some exports leave the iris outside the eye opening. Slide it to the centre of the opening.
function centreIris(verts, idx, base, layer, force) {
  const A = [0, 0, 0, 0], B = [0, 0, 0, 0]; const pts = [];
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => verts[idx[t + k]]); if (!a.uv1) return null;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) {
      const x = i / 6, y = j / 6, z = 1 - x - y; const L = (k, n) => a[k][n] * x + b[k][n] * y + c[k][n] * z;
      if (samp(base.I, L('uv', 0), L('uv', 1), base.wu, base.wv, A)[3] < 100) pts.push([L('uv1', 0), L('uv1', 1)]);
    }
  }
  if (pts.length < 10) return null;
  const I = layer.I, bg = [I.d[0], I.d[1], I.d[2]]; const diff = (r, g, b) => Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) > 120;
  let hit = 0; for (const [u, v] of pts) { samp(I, u, v, layer.wu, layer.wv, B); if (diff(B[0], B[1], B[2])) hit++; }
  if (hit > pts.length * 0.04 && !force) return null;
  let sx = 0, sy = 0, n = 0; for (let y = 0; y < I.h; y++) for (let x = 0; x < I.w; x++) { const p = (y * I.w + x) * 4; if (diff(I.d[p], I.d[p + 1], I.d[p + 2])) { sx += x; sy += y; n++; } }
  if (!n || n > I.w * I.h * 0.5) return null;
  const cu = pts.reduce((s, p) => s + p[0], 0) / pts.length, cv = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return { from: [cu, cv], to: [sx / n / I.w, 1 - sy / n / I.h] };
}

const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const WRAP = { repeat: 10497, mirror: 33648, clamp: 33071 };
const match = (table, key) => { for (const [re, v] of Object.entries(table || {})) if (new RegExp(re).test(key)) return v; };

export async function convertEgg(dir, outFile, fix = {}) {
  const d = path.basename(dir);
  const M = parseModel(fs.readFileSync(`${dir}/${d}.egg`, 'utf8'));
  const meta = readJSON(`${dir}/${d}_meta.json`, { materials: [] });
  const MM = new Map(meta.materials.map(x => [x.name, { shader: x.shader_group, val: Object.fromEntries(x.values.map(v => [v.name, v.value])), col: Object.fromEntries(x.colors.map(c => [c.name, [c.r, c.g, c.b]])), sw: Object.fromEntries(x.switches.map(s => [s.name, s.value])), tex: Object.fromEntries(x.texture_maps.map(t => [t.sampler, t.texture])) }]));
  const clipNames = readJSON(`${dir}/done`);
  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene(d); doc.getRoot().setDefaultScene(scene);
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const notes = [];

  // skeleton
  const byName = new Map(); const T = new Vector3(), Q = new Quaternion(), S = new Vector3();
  for (const j of M.joints) {
    const L = new Matrix4().fromArray(j.m); L.elements[12] *= U; L.elements[13] *= U; L.elements[14] *= U;
    j.world = j.parent ? new Matrix4().multiplyMatrices(j.parent.world, L) : L.clone();
    L.decompose(T, Q, S); j.rest = Q.clone(); j.node = doc.createNode(j.name).setTranslation(T.toArray()).setRotation(Q.toArray()).setScale(S.toArray());
    (j.parent ? j.parent.node : scene).addChild(j.node); byName.set(j.name, j);
  }
  const ibm = new Float32Array(M.joints.length * 16); M.joints.forEach((j, i) => ibm.set(j.world.clone().invert().elements, i * 16));
  const skin = doc.createSkin('skin').setInverseBindMatrices(acc('MAT4', ibm)); for (const j of M.joints) skin.addJoint(j.node);
  for (const j of M.joints) for (const w of j.w) { const P = M.pools.get(w.ref); for (const i of w.idx) { const v = P.v.get(i); if (v) (v.w ||= []).push([j.i, w.w]); } }

  // mesh names: the *Skin joints follow the same order as the vertex pools
  const skinJ = M.joints.filter(j => /Skin\d*$/.test(j.name) && !j.w.length); const skins = skinJ.map(j => j.name.replace(/^pm[\d_]+_/, ''));
  const poolNames = [...M.pools.keys()];
  const meshName = p => (skins.length === poolNames.length ? skins[poolNames.indexOf(p)] : p);
  const traGroup = p => skins.length === poolNames.length && /Tra/i.test(skinJ[poolNames.indexOf(p)].parent?.name || '');

  // idle UV offsets
  let uvanim = {}; for (const c of clipNames.slice(0, 2)) { const f = `${dir}/anims/${d}_${c}.uvanim`; if (fs.existsSync(f)) { for (const [k, v] of Object.entries(readJSON(f).tracks || {})) uvanim[k] ||= v; } }

  const texCache = new Map(); const texture = (key, data) => { if (!texCache.has(key)) texCache.set(key, doc.createTexture(key).setImage(data).setMimeType('image/png')); return texCache.get(key); };
  const matCache = new Map(); const meshes = new Map(); const info = [];
  const hasMask = M.polys.some(p => /Mask/.test(MM.get(p.mat)?.shader || ''));
  const hasCore = M.polys.some(p => /FireCore/.test(MM.get(p.mat)?.shader || '') && /fire/i.test(p.mat));
  const has = f => f && fs.existsSync(`${dir}/${f}`);

  for (const P of M.polys) {
    const pool = M.pools.get(P.pool); const mm = MM.get(P.mat) || { shader: '', val: {}, col: {}, sw: {}, tex: {} }; const name = meshName(P.pool); const key0 = `${name}|${P.mat}`;
    const o = match(fix.egg, key0) || {};
    const hide = fix.eggHide && new RegExp(fix.eggHide).test(key0); const show = fix.eggShow && new RegExp(fix.eggShow).test(key0);
    const auto = /hidden|outline/.test(P.group) || /IncNon/.test(P.mat) || (/OpenMouth/i.test(name) && skins.some(s => /CloseMouth/i.test(s))) || /Eyelash[B-Z]/.test(name);
    const fx = /Fire|Smoke/.test(mm.shader);
    let drop = auto || hide;
    if (fx && /Mask/.test(mm.shader) && /Fire/.test(mm.shader) && hasCore) drop = true;
    if (fx && /FireCore/.test(mm.shader) && !/fire/i.test(P.mat) && hasMask) drop = true;
    if (drop && !show) { notes.push(`hide ${name}/${P.mat}`); continue; }
    const stages = P.t.map(t => M.texs.get(t)).filter(t => t && t.envtype !== 'normal' && has(t.file));
    let emiS = stages.find(t => t.envtype === 'add'), layS = stages.find(t => t['uv-name']), baseS = stages.find(t => t !== emiS && t !== layS);
    // The exporter's pre-tinted copies lose their alpha; the original texture is better.
    if (baseS && /_tinted\.png$/.test(baseS.file) && has(mm.tex.Col0Tex) && !o.tinted) baseS = { ...baseS, file: mm.tex.Col0Tex };
    if (o.tex) baseS = { ...baseS, file: o.tex.replace('$', d) };
    const load = async t => t && { I: await img(`${dir}/${t.file}`), wu: t.wrapu || 'repeat', wv: t.wrapv || 'repeat', t };
    const val = (k, dflt) => mm.val[k] ?? dflt; const col = k => mm.col[k] || [1, 1, 1];
    const lerp = val('ColorLerpValue', 0); const mix = (a, b) => a.map((x, i) => x + (b[i] - x) * lerp);
    const tint = mix(col('ConstantColor0'), col('ConstantColor1'));
    const emiK = o.emi ?? 0.55 * Math.min(1.2, val('EmissionMaskVal', 1)); if (emiK < 0.05) emiS = null;
    const over = o.over ?? val('Layer1OverLerpValue', 1);
    if (layS && !mm.sw.SwitchPriority && over < 0.05 && val('L1AddColor0Val', 0) < 0.05) layS = null;
    if (o.noLayer) layS = null;
    // per-primitive vertex list
    const remap = new Map(), verts = []; const idx = P.idx.map(i => { if (!remap.has(i)) { remap.set(i, verts.length); verts.push({ ...pool.v.get(i) }); } return remap.get(i); });
    const ua = uvanim[P.mat];
    if (ua && !fix.noUvAnim) {
      const du = ((ua.ColorUVTranslateU?.[0] ?? val('ColorUVTranslateU', 0)) - val('ColorUVTranslateU', 0)) * val('ColorUVScaleU', 1), dv = ((ua.ColorUVTranslateV?.[0] ?? val('ColorUVTranslateV', 0)) - val('ColorUVTranslateV', 0)) * val('ColorUVScaleV', 1);
      if (du || dv) for (const v of verts) v.uv = [v.uv[0] + du, v.uv[1] + dv];
    }
    if (o.uv) for (const v of verts) v.uv = [v.uv[0] + o.uv[0], v.uv[1] + o.uv[1]];
    if (o.pin1) for (const v of verts) v.uv1 = o.pin1;
    if (o.uv1) for (const v of verts) if (v.uv1) v.uv1 = [v.uv1[0] + o.uv1[0], v.uv1[1] + o.uv1[1]];
    let mat, uvOf = v => [v.uv[0], 1 - v.uv[1]];
    const alpha = val('ConstantAlpha', 1);
    if (alpha < 0.05 && !show && !/eye/i.test(P.mat)) { notes.push(`hide ${name}/${P.mat}`); continue; }
    const B = await load(baseS);
    const none = /None$/.test(mm.shader), under = !!mm.sw.SwitchPriority;
    // alpha handling
    let mode = 'OPAQUE', op = 1;
    if (B && !fx) {
      const u = alphaUse(B, verts, idx);
      if (o.mode) { mode = o.mode; op = o.op ?? 1; }
      else if (!(layS && under)) {
        if (u.lo > 0.97 && u.mean < 0.1) { if (!show) { notes.push(`clear ${name}/${P.mat}`); continue; } }
        else if (u.lo > 0.08 || (none && u.lo + u.mid > 0.05)) mode = 'MASK';
        else if (u.mid > 0.5 && (traGroup(P.pool) || /Uniran|Rediba|Trans|Tra|Cell|Wing|Glass|Non/i.test(P.mat) || /Glass|Trans|Tra|Jelly|Shell/i.test(name))) { mode = 'BLEND'; op = Math.max(0.35, Math.min(0.85, u.mean)); }
      }
      if (!o.mode && alpha < 0.95 && alpha > 0.05) { mode = 'BLEND'; op = alpha; }
    }
    const setMode = m => { if (mode === 'MASK') m.setAlphaMode('MASK').setAlphaCutoff(o.cut ?? 0.4).setDoubleSided(true); if (mode === 'BLEND') m.setBaseColorFactor([...m.getBaseColorFactor().slice(0, 3), op]).setAlphaMode('BLEND'); if (o.double) m.setDoubleSided(true); };
    if (fx) {
      const key = 'fx' + P.mat;
      if (!(mat = matCache.get(key))) {
        mat = doc.createMaterial(P.mat).setDoubleSided(true); matCache.set(key, mat);
        if (/fire/i.test(P.mat) && /Core/.test(mm.shader)) {
          const c = col('BaseColor0'); mat.setBaseColorFactor([...c.map(toLin), 1]); if (baseS) mat.setBaseColorTexture(texture(baseS.file, fs.readFileSync(`${dir}/${baseS.file}`)));
          if (c[2] > c[0]) mat.setName('eff_flame_' + P.mat.replace(/fire/i, ''));
        } else {
          mat.setName('fx_' + P.mat.replace(/fire/i, 'flame'));
          if (baseS) mat.setBaseColorTexture(texture(baseS.file, fs.readFileSync(`${dir}/${baseS.file}`)));
          mat.setAlphaMode('MASK').setAlphaCutoff(0.4);
        }
      }
    } else if (layS && B) {
      const L = await load(layS);
      if (under && /iris/i.test(layS.file) && !o.uv1) { const sh = centreIris(verts, idx, B, L, o.iris); if (sh) { const k = o.iris || 1; notes.push(`iris ${P.mat}`); for (const v of verts) v.uv1 = [0, 1].map(c => sh.to[c] + (v.uv1[c] - sh.from[c]) / k); } }
      const lo = { tint, ltint: mix(col('L1ConstantColor0'), col('L1ConstantColor1')), ladd: mix(col('L1AddColor0').map(x => x * val('L1AddColor0Val', 0)), col('L1AddColor1').map(x => x * val('L1AddColor1Val', 0))), under, over, emi: emiK, keepA: mode === 'MASK' };
      const r = await bakeLayers(verts, idx, B, L, await load(emiS), lo);
      mat = doc.createMaterial(o.name || P.mat).setBaseColorTexture(texture(`${P.pool}_${P.mat}`, r.png)); if (r.em) mat.setEmissiveTexture(texture(`${P.pool}_${P.mat}_em`, r.em)).setEmissiveFactor([1, 1, 1]);
      setMode(mat); uvOf = v => r.map(v.uv);
    } else {
      const key = JSON.stringify([baseS?.file, baseS?.wrapu, baseS?.wrapv, mode, op, emiS?.file, emiS && emiK, tint, /eye/i.test(P.mat), o, fix.eggSplit ? P.mat : '']);
      if (!(mat = matCache.get(key))) {
        mat = doc.createMaterial(o.name || P.mat.replace(/fire/i, 'flame')); matCache.set(key, mat);
        mat.setBaseColorFactor([...tint.map(x => toLin(Math.min(1, x))), 1]);
        if (B) {
          const useA = mode === 'MASK';
          let data = fs.readFileSync(`${dir}/${baseS.file}`);
          if (!useA) data = await sharp(data).removeAlpha().png().toBuffer();
          mat.setBaseColorTexture(texture(baseS.file + useA, data)); mat.getBaseColorTextureInfo().setWrapS(WRAP[B.wu] || 10497).setWrapT(WRAP[B.wv] || 10497);
          if (emiS) {
            const E = await load(emiS); const { w, h } = B.I; const em = new Uint8Array(w * h * 4); const s = [0, 0, 0, 0];
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { samp(E.I, (x + 0.5) / w, 1 - (y + 0.5) / h, 'clamp', 'clamp', s); const p = (y * w + x) * 4; for (let c = 0; c < 3; c++) em[p + c] = Math.min(255, B.I.d[p + c] * s[c] / 255 * emiK); em[p + 3] = 255; }
            mat.setEmissiveTexture(texture(baseS.file + emiS.file + emiK, await png(em, w, h))).setEmissiveFactor([1, 1, 1]);
          }
        }
        setMode(mat);
      }
    }
    info.push({ mesh: name, mat: P.mat, sh: mm.shader, mode, tex: baseS?.file, lay: layS?.file, emi: emiS?.file, n: verts.length });
    const n = verts.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), J = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
    verts.forEach((v, i) => {
      for (let c = 0; c < 3; c++) { pos[i * 3 + c] = v.p[c] * U; nor[i * 3 + c] = v.n[c]; }
      uv.set(uvOf(v), i * 2);
      const w = (v.w || [[0, 1]]).slice().sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, b) => a + b[1], 0) || 1;
      w.forEach(([j, x], c) => { J[i * 4 + c] = j; Wt[i * 4 + c] = x / s; });
    });
    const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', nor)).setAttribute('TEXCOORD_0', acc('VEC2', uv))
      .setAttribute('JOINTS_0', acc('VEC4', J)).setAttribute('WEIGHTS_0', acc('VEC4', Wt)).setIndices(acc('SCALAR', Uint32Array.from(idx)));
    if (!meshes.has(name)) { const mesh = doc.createMesh(name); meshes.set(name, mesh); scene.addChild(doc.createNode(name).setMesh(mesh).setSkin(skin)); }
    meshes.get(name).addPrimitive(prim);
  }

  // animations
  const anims = clipNames.map(c => [c, parseAnim(fs.readFileSync(`${dir}/anims/${d}_${c}.egg`, 'utf8'))]).filter(([, A]) => A.frames >= 2);
  // Chains the game drives with physics sit in bind pose in some clips; borrow their motion from the battle idle.
  if (fix.borrow) {
    const re = new RegExp(fix.borrow[0]), src = anims.find(([c]) => c === (fix.borrow[1] || 'ba10_waitA01'))?.[1];
    for (const [c, A] of anims) {
      if (A === src || (fix.borrow[2] && !new RegExp(fix.borrow[2]).test(c))) continue;
      for (const [bn, a] of src.tracks) if (re.test(bn)) {
        const cnt = a.length / 9, out = new Float64Array(A.frames * 9);
        for (let f = 0; f < A.frames; f++) { const g = Math.min(cnt - 1, Math.floor(f / A.frames * cnt)); out.set(a.subarray(g * 9, g * 9 + 9), f * 9); }
        A.tracks.set(bn, out);
      }
    }
  }
  for (const [c, A] of anims) {
    const step = A.fps > 45 ? 2 : 1; const fr = []; for (let f = 0; f < A.frames; f += step) fr.push(f); if (fr[fr.length - 1] !== A.frames - 1) fr.push(A.frames - 1);
    const times = acc('SCALAR', Float32Array.from(fr, f => f / A.fps)), t0 = acc('SCALAR', new Float32Array([0]));
    const anim = doc.createAnimation(c);
    // per-clip mesh visibility: { meshRegex: clipRegex }
    if (fix.vis) anim.setExtras({ visibilityTracks: [...meshes.keys()].filter(m => match(fix.vis, m) !== undefined).map(m => ({ mesh: m, visible: new RegExp(match(fix.vis, m)).test(c) })) });
    const add = (node, p, type, arr, n) => {
      let same = true; for (let i = n; i < arr.length && same; i++) if (Math.abs(arr[i] - arr[i % n]) > 1e-5) same = false;
      const s = doc.createAnimationSampler().setInput(same ? t0 : times).setOutput(acc(type, same ? arr.slice(0, n) : arr));
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(p).setSampler(s));
    };
    for (const [name, a] of A.tracks) {
      const j = byName.get(name); if (!j || /^Eff/.test(name) || /Skin\d*$/.test(name)) continue;
      const cnt = a.length / 9, F = cnt === 1 ? [0] : fr.map(f => Math.min(f, cnt - 1));
      const t = new Float32Array(F.length * 3), r = new Float32Array(F.length * 4), s = new Float32Array(F.length * 3); const prev = new Quaternion();
      const flat = fix.unscale && new RegExp(fix.unscale).test(name);
      F.forEach((f, i) => { const o = f * 9; s.set(flat ? [1, 1, 1] : [a[o], a[o + 1], a[o + 2]], i * 3); hpr(a[o + 3], a[o + 4], a[o + 5], Q); if (i && Q.dot(prev) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w); prev.copy(Q); Q.toArray(r, i * 4);
        t.set(flat ? j.node.getTranslation() : [a[o + 6] * U, a[o + 7] * U, a[o + 8] * U], i * 3); });
      add(j.node, 'translation', 'VEC3', t, 3); add(j.node, 'rotation', 'VEC4', r, 4); add(j.node, 'scale', 'VEC3', s, 3);
    }
  }
  doc.getRoot().getAsset().generator = 'x6r_egg';
  await new NodeIO().write(outFile, doc);
  fs.writeFileSync(outFile.replace(/\.glb$/, '.json'), JSON.stringify({ info, notes, skins }));
  return outFile;
}
export { parseModel, parseAnim, hpr };

if (process.argv[1] && path.resolve(process.argv[1]).endsWith('x6r_egg.mjs')) {
  const [dir, out, id] = process.argv.slice(2);
  console.log(await convertEgg(dir, out || `${dir}.glb`, readJSON('tools/x6r_fixes.json', {})[id] || {}));
}
