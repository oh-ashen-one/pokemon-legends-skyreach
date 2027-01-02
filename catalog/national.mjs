// Build-time data only. The browser receives just the playable roster.
import { readFileSync } from 'node:fs';
export const read = file => JSON.parse(readFileSync(new URL(file+'.json', import.meta.url), 'utf8'));
export const national = read('national'), dexMoves = read('dex-moves'), moves = read('moves');
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^vicegrip$/,'visegrip');
const indexed = new Map();
for (const [id, s] of Object.entries(dexMoves)) {
  if (!s.level?.length) continue;
  if (!indexed.has(s.num)) indexed.set(s.num,[]);
  indexed.get(s.num).push(id);
}
const byName = new Map(Object.values(national.species).map(s=>[norm(s.id),s]));
export function speciesData(key, formId) {
  const s = national.species[key] ?? byName.get(norm(String(key)));
  if (!s) throw Error('Unknown species '+key);
  const form = national.forms[formId ?? s.default];
  if (!form || form.dex !== s.dex) throw Error('Unknown form '+formId+' for '+s.id);
  const keys = indexed.get(s.dex);
  const learnId = [norm(form.id),norm(s.id),keys?.find(k=>!dexMoves[k].baseSpecies)].find(k=>keys?.includes(k));
  if (!learnId) throw Error('Missing learnset '+s.id);
  return { species:s, form, learnId, learn:dexMoves[learnId], curve:national.curves[s.growth] };
}
export function project(spec, runtimeMoves) {
  const s = national.species[spec.dex];
  if (!s) throw Error('No National Dex entry for '+spec.dex);
  const matches = s.forms.filter(id=>!spec.stats || (spec.stats.length===6 && national.forms[id].stats.every((n,i)=>n===spec.stats[i])));
  const chosen = spec.form ?? (matches.includes(s.default) ? s.default : matches.length===1 ? matches[0] : null);
  if (!chosen || !matches.includes(chosen)) throw Error('Set explicit form or correct stats for '+spec.id);
  const {form,learn,species} = speciesData(spec.dex,chosen);
  if (form.xp == null) throw Error('Unknown base EXP for '+form.id);
  const keys=Object.fromEntries(Object.entries(runtimeMoves).map(([id,m])=>[norm(m.name),id]));
  const level = learn.level.filter(([,m])=>keys[m]).map(([l,m])=>[l,keys[m]]);
  const available = a => a.filter(m=>keys[m]).map(m=>keys[m]);
  return {stats:form.stats,types:form.types,level, source:{gen:learn.gen, machine:available(learn.machine), egg:available(learn.egg)},
    xp:{group:species.growth,base:form.xp}, evs:form.evs, form:form.id, capture:species.capture, friendship:species.friendship};
}
export function projectMoves(runtimeMoves) {
  const special=[], odds={};
  const status={brn:'burn',par:'para',frz:'freeze',psn:'poison'};
  for(const [k,m] of Object.entries(runtimeMoves)){
    const ref=moves[norm(m.name)];
    if (!ref || ref.type.toLowerCase()!==m.type) throw Error('Missing or conflicting move '+k);
    if(ref.category==='Special') special.push(k);
    const o={};
    if(ref.baseCritDenominator && ref.baseCritDenominator!==24) o.crit=1/ref.baseCritDenominator;
    if(ref.priority>0) o.priority=ref.priority;
    const effect=ref.secondaries?.find(x=>status[x.status]);
    if(effect && m.power) o.st=[status[effect.status],effect.chance/100];
    if(ref.drain) o.drain=ref.drain[0]/ref.drain[1];
    if(Object.keys(o).length) odds[k]=o;
  }
  return {special,odds};
}
