import {readFileSync,writeFileSync} from 'node:fs';
import {items,local,evolutions,encounters,sources} from '../catalog/index.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const licenses = ['https://github.com/PokeAPI/pokeapi/tree/'+sources.pokeapi,read('../catalog/pokeapi-license.txt'),'https://github.com/smogon/pokemon-showdown/tree/'+sources.showdown,read('../catalog/showdown-license.txt')].join('\n\n');
const data=JSON.stringify({items,local,evolutions,encounters,licenses}).replaceAll('<','\\u003c');
writeFileSync(process.argv[2]||'item-guide.html',read('./guide.html').replace('__DATA__',()=>data));
