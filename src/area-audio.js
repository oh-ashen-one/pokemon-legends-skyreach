import { L } from './terrain.js';
export const themes = { auto: 'Regional', explore: 'Day', night: 'Night',
  snow: 'Snow', volcano: 'Volcano', swamp: 'Marsh', canyon: 'Canyon',
  coast: 'Coast', grave: 'Ruins', village: 'Village', off: 'Quiet' };
const valley = { 'Western plains': 'swamp', 'Eastern plains': 'coast', 'Northern plains': 'canyon', 'Mirror Lake': 'coast', 'Whisperwood': 'swamp', 'Whisperwood Ruins': 'grave',
  'Ember Foothills': 'volcano', 'Skyreach Ascent': 'snow', 'Skyreach Summit': 'canyon', 'Base Camp': 'village' };
export function regionTrack(zone, fallback, prefs) {
  const chosen = prefs?.[zone];
  if (chosen === 'off') return null;
  if (chosen && chosen !== 'auto' && Object.hasOwn(themes, chosen)) return chosen;
  if (zone === 'Base Camp') return 'village';
  if (fallback !== 'explore' && fallback !== 'night') return fallback;
  if (zone === 'Camp trail') return fallback;
  return valley[zone] || 'canyon';
}

export function musicArea(g) {
  if (g.zone !== 'Sunmeadow Plains') return g.zone;
  const p = g.player.pos, d = Math.hypot(p.x-L.camp.x,p.z-L.camp.z);
  const previous = g.plainsMusic;
  if (d < (previous === 'Camp trail' ? 116 : 104)) return g.plainsMusic = 'Camp trail';
  if (p.z < (previous === 'Northern plains' ? 10 : -10)) return g.plainsMusic = 'Northern plains';
  return g.plainsMusic = p.x < L.camp.x + (previous === 'Western plains' ? 10 : -10) ? 'Western plains' : 'Eastern plains';
}

// Browser-local recordings are kept apart from the portable save.
function store(key, file) {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open('skyreach-area-audio',1);
    req.onupgradeneeded = () => req.result.createObjectStore('recordings');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('recordings', file ? 'readwrite' : 'readonly');
      const table = tx.objectStore('recordings');
      const result = file ? table.put(file,key) : table.get(key);
      tx.oncomplete = () => { db.close(); resolve(result.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
const id = (mode,zone) => mode + '-' + zone;

export function loadRecordings(g) {
  const current = g.soundPrefs;
  g.localTracks = Object.create(null);
  for (const zone of Object.keys(current.music)) {
    if (current.music[zone] !== 'local') continue;
    store(id('area',zone)).then(file => {
      if (file && g.soundPrefs === current && !g.localTracks[zone]) {
        g.localTracks[zone] = g.audio.registerFile(id('area',zone),file);
      }
    }).catch(() => {});
  }
}
export function chooseRecording(g,zone) {
  const current = g.soundPrefs;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'audio/*';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 24000000) throw Error();
      const buffer = await g.audio.ctx.decodeAudioData(await file.arrayBuffer());
      if (current !== g.soundPrefs || g.mode !== 'play') return;
      const key = id('area',zone);
      await store(key,file);
      if (g.soundPrefs !== current) return;
      g.localTracks ??= Object.create(null);
      g.localTracks[zone] = g.audio.registerFile(key,file,buffer);
      current.music[zone] = 'local';
      if (current !== g.soundPrefs) return;
      g.ui.updateMenu(g.menuState());
      g.persistMusic();
    } catch {
      g.ui.toast('Choose a playable audio file under 24 MB. Check browser storage.', {kind:'warn'});
    }
  };
  input.click();
}
