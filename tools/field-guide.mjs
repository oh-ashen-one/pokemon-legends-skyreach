import {readFileSync,writeFileSync} from 'node:fs';
import {speciesData,moves} from '../catalog/national.mjs';
import {speciesItems} from '../catalog/species-items.mjs';
const {rows}=JSON.parse(readFileSync(process.argv[2],'utf8'));
const data=rows.map(r=>{
  const {species:s,form:f,learn:l}=speciesData(r.dex,r.form);
  const items=speciesItems(r.id);
  const names=ids=>ids.map(k=>moves[k]?.name||k);
  return {...r,stats:f.stats,ev:f.evs,types:f.types,abilities:f.abilities,xp:f.xp,
    rate:s.capture,bond:s.friendship,group:s.growth,
    level:l.level.map(([n,k])=>[n,moves[k]?.name||k]),machine:names(l.machine),egg:names(l.egg),
    wild:items.wild.map(h=>[h.form,h.version,h.item,h.percent]),
    next:items.outgoing.map(e=>[e.to,e.trigger,e.group,e.use,e.hold,e.minimum_level,e.minimum_happiness,e.time_of_day])};
});
writeFileSync(process.argv[3],String.raw`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Skyreach · National field guide</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f0f3f8;color:#182843;font:15px/1.5 system-ui}header{background:#132949;color:white;padding:22px 5%;border-bottom:4px solid #ffcc3f}h1{margin:0;font-size:23px}header small{color:#cad6e7}main{max-width:1170px;display:grid;grid-template-columns:285px 1fr;gap:24px;margin:24px auto;padding:0 18px}aside,article{background:white;border:1px solid #d9e0ec;border-radius:14px;padding:20px;min-width:0}aside{position:sticky;top:14px;align-self:start}input,select,button{color:inherit;font:inherit;width:100%;background:white;border:1px solid #d2daea;padding:8px;border-radius:8px;margin-bottom:8px}button{cursor:pointer;text-align:left;border:0;margin:0;font-weight:600}button:hover{background:#ecf3ff}button.on{background:#ffdc74}#list{margin-top:10px;overflow:auto;height:calc(100vh - 320px);min-height:150px}small,em{color:#526785;font-style:normal}button small{margin-right:12px;font-variant-numeric:tabular-nums}h2{font-size:32px;margin:0}h3{font-size:16px;margin:22px 0 9px}p{margin:6px 0}b.badge{color:#125351;background:#d7f4ea;border-radius:8px;float:right;padding:5px 10px}.gap{padding:10px 14px;background:#fff1c5;border-radius:6px}table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums}td,th{border-bottom:1px solid #e8edf4;padding:7px 5px}th{font-size:13px;color:#466080}i{display:inline-block;border-radius:8px;background:#167a85;height:8px}details{padding:14px 0;border-bottom:1px solid #dce4ef}summary{cursor:pointer;font-weight:700}span{display:inline-block;padding:5px 9px;margin:3px 4px 2px 0;background:#eaf0f8;border-radius:6px}a{color:#1d5e90}article{padding:26px}footer{margin-top:18px;font-size:13px;color:#526785}@media(max-width:740px){main{grid-template-columns:1fr}aside{position:static}#list{height:145px}article{padding:13px}h2{font-size:24px}b.badge{float:none;display:inline-block}}
</style>
<header><h1>Skyreach &nbsp; / &nbsp; National field guide</h1><small>1,025 species &nbsp; · &nbsp; 405 in the local game &nbsp; · &nbsp; Offline reference</small></header>
<main><aside><input type=search id=q placeholder="Name, number or type" aria-label="Search species"><select id=filter aria-label="Roster status"><option value="">All species</option><option>Playable</option><option>Reference</option><option>Needs a move</option></select><small id=count></small><div id=list></div></aside><article id=detail></article></main>
<script>
const rows=${JSON.stringify(data).replaceAll('<','\\u003c')};
const el=k=>document.getElementById(k), nice=s=>s.replaceAll('-',' ').replace(/\b\w/g,x=>x.toUpperCase()), tags=a=>a.map(x=>'<span>'+x+'</span>').join('')||'<em>None recorded</em>';
let chosen=25;
function show(r){
const groups=['','Slow','Medium Fast','Fast','Medium Slow','Erratic','Fluctuating'];
const stats=['HP','Attack','Defense','Sp. Attack','Sp. Defense','Speed'];
el('detail').innerHTML='<b class=badge>'+r.state+'</b><small>NO. '+String(r.dex).padStart(4,'0')+' &nbsp; / &nbsp; '+nice(r.form)+'</small><h2>'+r.name+'</h2>'+tags(r.types.map(nice))+
(r.state==='Needs a move'?'<p class=gap>No supported opening move. Review '+r.level.filter(([n])=>n<=1).map(([,k])=>k).join(', ')+' before enabling this species.</p>':r.state==='Reference'?'<p>At least one opening move is supported. World placement and assets still need review.</p>':'<p>Available in the expanded local roster.</p>')+
'<h3>Base stats and training</h3><table><tr><th>Stat</th><th>Base</th><th style="width:42%"></th><th>EV yield</th></tr>'+r.stats.map((n,i)=>'<tr><td>'+stats[i]+'</td><td>'+n+'</td><td><i style="width:'+n/2.55+'%"></i></td><td>'+(r.ev[i]?'+'+r.ev[i]:'—')+'</td></tr>').join('')+'</table>'+
'<p>Base EXP <b>'+r.xp+'</b> · '+groups[r.group]+' growth · Catch rate <b>'+r.rate+'/255</b> · Friendship <b>'+r.bond+'</b></p><small>The catch rate is a formula input. HP, ball and status change the actual odds.</small>'+
'<p>Abilities · '+r.abilities.map(a=>nice(a.id)+(a.hidden?' (hidden)':'')).join(', ')+'</p>'+
'<h3>Generation '+r.learnGen+' move sources</h3><small>Latest recorded level-up generation. The game supports a subset of these moves and effects.</small><p>'+tags(r.level.map(([n,k])=>'<b>'+(n?'Lv. '+n:'Evo')+'</b> &nbsp;'+k))+'</p>'+
'<details><summary>Machines ('+r.machine.length+') and egg moves ('+r.egg.length+')</summary><h3>Machine</h3>'+tags(r.machine)+'<h3>Egg</h3>'+tags(r.egg)+'</details>'+
'<details><summary>Evolution triggers ('+r.next.length+')</summary>'+r.next.map(([to,t,v,u,h,l,b,d])=>'<p><b>'+nice(to)+'</b> · '+[nice(t),u&&nice(u),h&&'Hold '+nice(h),l&&'Lv. '+l,b&&'Friendship '+b,d].filter(Boolean).join(' · ')+' <small>'+nice(v)+'</small></p>').join('')+'<small>Selected conditions shown. Full version and form requirements are in the catalogue.</small></details>'+
'<details><summary>Wild held items ('+r.wild.length+')</summary>'+r.wild.map(([f,v,i,p])=>'<p>'+nice(v)+' · '+nice(f)+' · <b>'+nice(i)+' '+p+'%</b></p>').join('')+'<small>Conditional on encountering that form. Missing records are unknown.</small></details>'+
'<footer>Reference data from <a href="https://github.com/PokeAPI/pokeapi">PokéAPI</a> and <a href="https://github.com/smogon/pokemon-showdown">Pokémon Showdown</a>. Abilities, held items and evolution rules shown here may differ from Skyreach.</footer>';
}
function update(){
const q=el('q').value.toLowerCase().trim(),f=el('filter').value;
const a=rows.filter(r=>(!f||r.state===f)&&(!q||r.name.toLowerCase().includes(q)||r.id.includes(q)||r.types.includes(q)||+q===r.dex));
el('count').textContent=a.length.toLocaleString('en')+' results';
if(!a.some(r=>r.dex===chosen))chosen=a[0]?.dex;
el('list').innerHTML=a.map(r=>'<button data-id="'+r.dex+'" class="'+(r.dex===chosen?'on':'')+'"><small>'+String(r.dex).padStart(4,'0')+'</small>'+r.name+'</button>').join('');
if(a.length)show(a.find(r=>r.dex===chosen));else el('detail').textContent='No matches. Try another name or clear the filter.';
}
el('list').onclick=e=>{const b=e.target.closest('button');if(b){chosen=+b.dataset.id;update()}};
el('q').oninput=el('filter').onchange=()=>{chosen=null;update();el('list').scrollTop=0};update();el('list').querySelector('.on').scrollIntoView({block:'nearest'});
</script></html>`);
