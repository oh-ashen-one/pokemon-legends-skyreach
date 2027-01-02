import { national, project, projectMoves } from '../catalog/national.mjs';
import { buildSync } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const code = buildSync({entryPoints:['src/data.js'],define:{ROSTER_SCAN:'true'},bundle:true,write:false,format:'cjs'}).outputFiles[0].text;
const d = new Function('module',code+';return module.exports')({});
const {special,odds}=projectMoves(d.MOVES);
const defaults={},learn={},sources={},yields={},friendship={},species={},forms=[];
for(const [id,s] of Object.entries(d.SPECIES)){
  const r=project(s,d.MOVES);
  if (s.rate!=null && r.capture!==s.rate) throw Error('Wrong capture rate '+id);
  if (!r.level.some(([n])=>n<=1)) throw Error('No supported opening move for '+id+'. Add a move implementation before activating.');
  if (r.form!==national.species[s.dex].default) forms.push(r.form);
  if (s.types && s.types.join()!==r.types.join()) throw Error('Wrong types for '+id);
  if (!s.stats || !s.types || s.rate==null) defaults[id]={stats:r.stats, rate:r.capture,types:r.types};
  learn[id]=r.level; sources[id]=r.source; yields[id]=r.evs; friendship[id]=r.friendship; species[id]=r.xp;
}
sources.pikachu.relearnOnly=['nuzzle'];
const tables={'training-data':{yields,friendship,special,defaults},'experience-data':{species,curves:national.curves},'move-odds':odds,'move-sources':sources,learnsets:learn};
for(const [name,obj] of Object.entries(tables)){
  const file='src/'+name+'.json', text=JSON.stringify(obj)+'\n';
  if(readFileSync(file,'utf8').replace(/\r\n/g,'\n')===text)continue;
  if(process.argv.includes('--check')) throw Error('Outdated table '+name);
  writeFileSync(file,text);
}
console.log('Roster compiled',Object.keys(species).length,'forms',forms,'moves',Object.keys(d.MOVES).length);
