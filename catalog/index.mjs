import {readFileSync} from 'node:fs';
const load = name => JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'));
export const items=load('items'), natures=load('natures'), evolutions=load('evolutions'),
  encounters=load('encounters'), local=load('skyreach-evolutions'), sources=load('sources');
const rules=new Map(evolutions.map(e=>[e.id,e]));
export function lookup(id) {
  const row=Object.hasOwn(items,id)?items[id]:null;
  if(!row)return null;
  return {...row,rules:row.evolutions.map(n=>rules.get(n)),
    wild:row.holders.map(h=>({...h,areas:encounters[h.key]||[]}))};
}
export function evolutionsFor(species){
  return evolutions.filter(e=>e.from===species||e.to===species);
}
