import { SPECIES, MOVES } from './data.js';
import { profiles } from './training.js';

const format = 'skyreach-lab-1';
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
const vec = (v, n) => Array.isArray(v) && v.length === 6 && v.every(x => Number.isInteger(x) && x >= 0 && x <= n);
function parseFile(text) {
  const file = JSON.parse(text, (k,v) => {
    if (['__proto__','prototype','constructor'].includes(k) || /[<>"]/.test(k) ||
        (typeof v === 'string' && /[<>"]/.test(v))) throw Error();
    return v;
  });
  const s = file.data;
  if (file.format !== format || !Object.hasOwn(profiles, s.training.mode) || !Object.hasOwn(profiles, s.training.slot ?? s.training.mode) || !record(s.training.music) ||
      !Array.isArray(s.party) || !s.party.length || s.party.length > 6 || !Array.isArray(s.box) ||
      !Number.isInteger(s.lead) || !s.party[s.lead] || !record(s.inv) || !record(s.dex) || !record(s.flags?.adv) ||
      !Number.isFinite(s.playTime) || !Number.isInteger(s.flags.adv.ch) || s.flags.adv.ch < 0 || s.flags.adv.ch > 8 ||
      !Array.isArray(s.pos) || s.pos.length !== 2 || !s.pos.every(Number.isFinite)) throw Error();
  for (const m of [...s.party,...s.box]) {
    if (!Object.hasOwn(SPECIES,m.id) || !Number.isInteger(m.level) || m.level < 1 || m.level > 100 ||
        !Array.isArray(m.moves) || m.moves.length < 1 || m.moves.length > 4 || !m.moves.every(id => Object.hasOwn(MOVES,id)) || !Number.isFinite(m.hp) ||
        !vec(m.ivs,31) || !vec(m.evs,252) || m.evs.reduce((a,b)=>a+b,0)>510) throw Error();
  }
  return s;
}
export function downloadSave(data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({format,data})], {type:'application/json'}));
  a.download = 'Skyreach-' + (data.training.slot ?? data.training.mode) + '-' + new Date().toISOString().slice(0,19).replaceAll(':','-') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function saveFiles(g, read, slotKey) {
  const d = document.createElement('dialog');
  d.className = 'pk-files';
  d.innerHTML = '<header>Save files<button aria-label="Close" class="close">×</button></header><p>These campaigns live in this browser. Export a file to keep a copy or move to another browser.</p><section></section><input type="file" accept=".json" hidden><button class="import">Import a Lab save</button><p role="status"></p>';
  document.body.append(d);
  const status = d.querySelector('[role=status]'), input = d.querySelector('input');
  const describe = s => 'Lv. ' + s.party[s.lead].level + ' · Chapter ' + (s.flags.adv.ch+1) + ' · ' + Math.floor(s.playTime/60) + ' min';
  for (const [mode,p] of Object.entries(profiles)) {
    const {data,invalid} = read(mode);
    const item = document.createElement('div');
    const ready = data?.training && data.flags?.adv;
    item.innerHTML = '<span><strong>' + p.label + '</strong><small></small></span><button>Export</button>';
    item.querySelector('small').textContent = ready ? describe(data) : invalid ? 'Unreadable save' : data ? 'Continue first to upgrade' : 'Empty slot';
    item.querySelector('button').disabled = !ready;
    item.querySelector('button').onclick = () => downloadSave(data);
    d.querySelector('section').append(item);
  }
  d.querySelector('.close').onclick = () => d.close();
  d.onclose = () => d.remove();
  d.querySelector('.import').onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    let s;
    try {
      if (file.size > 4000000) throw Error();
      s = parseFile(await file.text());
    } catch { status.textContent = 'Invalid Lab save. No changes made.'; return; }
    if (!d.open || g.mode !== 'title') return;
    const mode = s.training.slot ?? s.training.mode, key = slotKey(mode), old = read(mode);
    const preview = profiles[mode].label + ' · ' + describe(s);
    status.textContent = preview + (old.data || old.invalid ? ' · This replaces your current slot. Export it first to keep a copy. ' : ' ');
    const apply = document.createElement('button');
    apply.textContent = old.data || old.invalid ? 'Replace ' + profiles[mode].label : 'Restore ' + profiles[mode].label;
    status.append(apply);
    apply.onclick = () => {
      try {
        if (read(mode).raw !== old.raw) { status.textContent = 'Slot changed in another tab. Reopen Save files.'; return; }
        if (old.raw) localStorage.setItem(key+'-backup',old.raw);
        localStorage.setItem(key,JSON.stringify(s));
      } catch { status.textContent = 'Could not restore. Check browser storage.'; return; }
      d.close();
      g.ui.showTitle({slots:g.campaignSlots()});
      g.ui._setStage('menu');
    };
  };
  d.showModal();
}
