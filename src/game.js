import * as THREE from 'three';
import { World } from './world.js';
import { Props, reserveClearings } from './props.js';
import { Ambient } from './ambient.js';
import { nearCollider } from './foliage.js';
import { loadModels, loadModel, modelReady } from './models.js';
import { Expansion, rollShiny } from './expansion.js';
import { Adventure } from './adventure.js';
import { Growth } from './growth.js';
import { UI3 } from './ui3.js';
import { installUI4 } from './ui4.js';
import { fixSave } from './save.js';
import { frameError } from './recover.js';
import { CHAPTERS } from './story.js';
import { INPUT, fill, mapKey } from './input.js';
import { Pad } from './pad.js';
import { comboOf } from './combat.js';
import { VFX, SPR, pal } from './vfx.js';
import { sendOutFx, absorbFx, caughtFx, levelUpFx, healFx, splashFx } from './movefx.js';
import { Creature, groundY } from './creature.js';
import { Player } from './player.js';
import { Battle, clampArena } from './battle.js';
import { makeBall } from './ball.js';
import { UI, UIH } from './ui.js';
import { GameAudio } from './audio.js';
import { saveFiles, downloadSave } from './save-files.js';
import { restoreProgress, XP_VERSION } from './experience.js';
import { profiles, campaignXP, train } from './training.js';
import { captureProbability } from './balance.js';
import { refreshStats, SPECIES, DEX_ORDER, BASE_IDS, MOVES, BALLS, makeMon, expToNext, levelUp, itemName, itemIcon, setX4 } from './data.js';
import { L, ARENA_R, getHeight, zoneAt, makeMapCanvas, MAP_SIZE, MAP_C, lakeDist, foothillMask, tallGrass, ascentPath } from './terrain.js';
import { U, reseed, clamp, lerp, damp, dampAngle, smooth, rr, rand, easeOut, easeInOut, easeBack, wrapAngle } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(), _b = V(), _c = V();
const SAVE = 'skyreach-save-v1';
const slotKey = mode => mode === 'casual' ? SAVE : SAVE + '-' + mode;
function readSlot(mode) {
  const key = slotKey(mode);
  let exists = false;
  for (const name of [key, key + '-backup']) {
    try {
      const raw = localStorage.getItem(name);
      if (!raw) continue;
      exists = true;
      const data = JSON.parse(raw);
      if (data?.party?.length && Array.isArray(data.party) && data.inv && data.dex &&
          [...data.party, ...(data.box || [])].every(m => m && SPECIES[m.id] && m.level > 0 && Array.isArray(m.moves)))
        return { data, raw, recovered: name !== key };
    } catch {}
  }
  return { invalid: exists };
}
const START_IDS = ['pikachu', 'eevee', 'bulbasaur', 'charmander', 'squirtle'];
const START_NPCS = ['professor', 'nurse', 'shop', 'scientist', 'kid', 'elder-m', 'elder-f'];

// [species, x, z, count, spread]
const SPAWNS = [
  ['eevee', -22, 196, 1, 4], ['pikachu', 28, 190, 2, 8], ['bulbasaur', -38, 158, 2, 8], ['eevee', 38, 122, 2, 10], ['pikachu', -4, 88, 2, 10], ['bulbasaur', -68, 100, 2, 10],
  ['pikachu', 75, 225, 2, 10], ['eevee', -115, 235, 1, 8], ['bulbasaur', 55, 62, 1, 8], ['pikachu', -60, 20, 1, 8],
  ['squirtle', 122, 160, 2, 6], ['psyduck', 124, 70, 2, 6], ['squirtle', 150, 215, 1, 8], ['psyduck', 170, -30, 1, 8], ['squirtle', 140, 20, 1, 6],
  ['magikarp', 165, 110, 3, 14], ['magikarp', 175, 160, 2, 12], ['magikarp', 180, 50, 2, 12], ['magikarp', 230, 180, 2, 14], ['magikarp', 320, 130, 2, 14],
  ['lapras', 215, 120, 1, 10], ['lapras', 300, 170, 1, 10],
  ['snorlax', L.snorlax.x, L.snorlax.z, 1, 0], ['snorlax', -200, -60, 1, 0],
  ['bulbasaur', -200, 140, 2, 10], ['eevee', -240, 75, 1, 8], ['lucario', -300, -20, 1, 6], ['lucario', -330, 90, 1, 8], ['pikachu', -250, 180, 1, 8],
  ['gengar', -215, 115, 1, 8], ['gengar', -260, 40, 1, 8], ['gengar', -180, 60, 1, 8], ['gengar', -120, 120, 1, 8], ['gengar', -280, -60, 1, 8], ['gengar', 40, 150, 1, 8],
  ['charmander', 45, -25, 2, 10], ['charmander', 110, -85, 2, 10], ['arcanine', 60, -105, 1, 10], ['arcanine', 190, -110, 1, 10], ['charmander', -40, -80, 1, 8], ['arcanine', -110, -110, 1, 10],
  ['charizard', 90, -60, 1, 0], ['charizard', -120, -40, 1, 0],
  ['garchomp', 200, -235, 1, 4], ['garchomp', 150, -318, 1, 4],
];

export class Game {
  constructor(canvas, uiRoot) {
    this.params = new URLSearchParams(location.search);
    this.world = new World(canvas); this.canvas = canvas;
    this.audio = new GameAudio();
    this.time = 0; this.timers = []; this.mode = 'loading'; this.creatures = []; this.balls = []; this.captures = [];
    this.cam = { yaw: 0, pitch: 0.13, dist: 6, cur: V(), look: V(), shake: 0, fov: 55, lock: false, override: null, side: 0 };
    this.keys = {}; this.mouse = { l: false, r: false, dx: 0, dy: 0 }; this.timeScale = 1; this.stopT = 0; this.slowT = 0;
    this.settings = { muted: false, quality: this.params.get('quality') || 'high', sensitivity: 1, weather: 'auto' };
    this.bond = 0;
    this.ui = new UI(uiRoot, {
      onFiles: () => saveFiles(this,readSlot,slotKey),
      onManualSave: () => {
        if (this.battle || this.cine) return this.ui.toast('Finish the encounter before saving.', {kind:'warn'});
        if (this.save()) this.ui.updateMenu(this.menuState());
        else if (this.story) downloadSave(this.snapshot());
      },
      onStart: (m, slot) => this.begin(m, slot), onShare: uid => { this.training.holder = uid; this.ui.updateMenu(this.menuState()); }, onClose: () => this.onMenuClosed(), onSetLead: i => this.setLead(i), onSwap: (i, j) => this.swap(i, j), onSwapBox: (i, j) => this.swapBox(i, j),
      onHeal: i => this.usePotion(i), onSfx: n => { this.audio.unlock(); this.audio.sfx(n); }, onCry: id => this.audio.cry(id), onSetting: (k, v) => this.setting(k, v), onQuit: () => this.quit(),
      onUse: (k, i) => this.x.useItem(k, i), onTravel: id => this.x.travel(id), onMount: k => { this.x.setMount(k); this.ui.updateMenu(this.menuState()); }, onTrack: id => { if (id.startsWith('tale_')) { this.adv.saga.track(id.slice(5)); this.ui.updateMenu(this.menuState()); return; } this.x.s.track = this.x.s.track === id ? null : id; this.ui.updateMenu(this.menuState()); },
      onDeposit: i => this.deposit(i), onWithdraw: j => this.withdraw(j),
      onFilter: async F => { const k = await this.ui3.list({ title: 'Filter & sort', items: F.items }); if (k == null) return; if (!k) return F.apply(''); const it = F.items.find(i => i.v === k); const v = await this.ui3.list({ title: it.t, items: it.opts.map(([v, t]) => ({ t, v: 'v' + v })) }); if (v != null) F.apply(k, v.slice(1)); },
      onRebind: () => this.ui3.rebind(), onEvolve: i => this.party[i] && this.growth.request(this.party[i]), onRelearn: i => this.growth.relearn(i),
    });
    this.ui3 = installUI4(new UI3(this.ui, UIH)); this.ui.banner3 = (...a) => this.ui3.comboBanner(...a);
    this.ui3.onOpen = () => { this.keys = {}; this.mouse.l = this.mouse.r = false; this.keyAim = false; this.relock = false; document.exitPointerLock?.(); };
    this.ui3.onClose = (m, silent) => { this.keys = {}; if (!silent && this.mode === 'play') { this.relock = true; setTimeout(() => { if (this.relock && !this.ui3.open && !this.ui.isOpen && !this.cine) { this.relock = false; this.lockPointer(); } }, 60); } };
    const unlock = () => this.audio.unlock(); addEventListener('keydown', unlock, true); addEventListener('pointerdown', unlock, true);
  }

  async init() {
    const ui = this.ui; ui.setLoading(0.02, 'Waking up the region');
    this.world.beforeVegetation = reserveClearings;
    let loaded = 0, wf = 0, label = 'Waking up the region';
    // Only what the opening needs is loaded up front; the rest streams in afterwards.
    const names = this.stream ? ['trainer', ...START_IDS, ...START_NPCS.map(n => '../npc/' + n)] : ['trainer', ...BASE_IDS];
    const prog = () => { if (this.mode === 'loading') ui.setLoading(Math.min(0.9, 0.03 + wf * 0.5 + loaded / names.length * 0.37), label); };
    const modelsP = loadModels(names, () => { loaded++; prog(); });
    await this.world.build((f, t) => { wf = f / 0.35; label = t; prog(); });
    wf = 1; label = 'Pitching camp'; prog();
    this.props = new Props(); await this.props.build(this.world);
    label = 'Gathering Pokémon'; prog(); await modelsP;
    ui.setLoading(0.92, 'Charging up Thunderbolt'); await new Promise(r => setTimeout(r, 0));
    this.vfx = new VFX(this.world); this.vfx.onShake = a => this.shake(a); this.vfx.flashScreen = (a, c) => { this.world.post.fx.flashCol.set(c); this.flashA = a; };
    this.ambient = new Ambient(this.world.fxScene); this.world.scene.add(this.ambient.birds); this.world.water.hideInReflection.push(this.ambient.birds);
    this.world.sky.onThunder = () => this.after(rr(0.3, 1.5), () => this.audio.sfx('explosion', { volume: 0.35, rate: 0.5 }));
    this.player = new Player(this); this.x = new Expansion(this); this.growth = new Growth(this); this.adv = new Adventure(this); this.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI);
    this.buildArc(); this.mapCanvas = makeMapCanvas(768);
    const checkpoint = () => {
      if (this.mode === 'play' && this.story && !this.battle && !this.cine && !this.captures.length && !this.adv.busy) this.save();
    };
    addEventListener('pagehide', checkpoint);
    document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });
    addEventListener('storage', e => {
      if (this.mode === 'title' && e.key?.startsWith(SAVE) && this.ui._tstage === 'menu') {
        this.ui.showTitle({slots:this.campaignSlots()}); this.ui._setStage('menu');
      }
    });
    if (this.settings.quality !== 'high') this.world.setQuality(this.settings.quality);
    this.world.resize();
    this.bindInput(); this.pad = new Pad(this);
    this.resetState(); this.populate();
    // warm up shaders
    this.world.camera.position.set(L.camp.x, L.camp.y + 5, L.camp.z + 10); this.world.camera.lookAt(L.camp); this.world.update(0.016); this.world.render(); this.vfx.warm(() => this.world.render());
    ui.setLoading(1, 'Ready');
    this.last = performance.now();
    const loop = (now) => { requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)); this.last = now; if (this.lost) return; try { this.pad.poll(dt); if (!this.manual) this.frame(dt); } catch (e) { frameError(this, e); } };
    requestAnimationFrame(loop);
  }
  // Fetch the remaining models quietly in the background, nearest needs first.
  async streamRest() {
    if (this.streaming) return; this.streaming = true;
    const list = [...BASE_IDS, 'arcanine', 'lapras', 'corviknight', ...['youngster', 'camper', 'bugcatcher', 'ace-f', 'rival', 'cook', 'hiker'].map(n => '../npc/' + n)];
    for (const n of list) { try { await loadModel(n); } catch {} await new Promise(r => setTimeout(r, 120)); }
    this.streamed = true; if (!this.boss && !this.bossDone && this.slots && modelReady('rayquaza')) this.spawnBoss();
  }
  get deferring() { return this.stream && !this.streaming; }
  mayFetch(x, z) { return !this.deferring || (this.mode !== 'loading' && this.started && Math.hypot(x - this.player.pos.x, z - this.player.pos.z) < 200); }
  fmt(s) { return fill(s); }
  get nuz() { return this.story && this.flags.adv.nuz ? this.adv.nuz : null; }
  // The expanded campaign runs for real play from the title and with ?x4=1. Classic test and capture sessions stay as they were.
  get x4on() { return !!this.x4 && !!this.adv?.on; }
  setX4(on) { this.x4 = !!on; setX4(this.x4); INPUT.split = this.x4; this.ui.refreshKeys?.(); }
  get story() { return !!this.adv?.on && !!this.flags.adv; }
  get held() { return this.ui3.open || !!this.adv?.busy || !!this.growth?.busy; }

  // ------------------------------------------------------------ state
  resetState() {
    this.training = { mode: 'casual', slot: 'casual', holder: null, unlocked: false, music: {} };
    this.party = [makeMon('pikachu', 14)]; this.party[0].maxHp = this.party[0].hp = Math.round(this.party[0].maxHp * 1.2); this.party[0].starter = true;
    this.box = []; this.lead = 0; this.inv = { poke: 20, great: 8, ultra: 3, potion: 5, quick: 3, revive: 1, fullheal: 2 }; this.ballSel = 'poke';
    this.dex = { pikachu: { seen: true, caught: true, count: 1 } }; this.playTime = 0; this.bossDone = false; this.flags = {}; this.battlesWon = 0; this.bond = 0;
  }
  snapshot() {
    return { savedAt: Date.now(), xpVersion: XP_VERSION, training: this.training, party: this.party, box: this.box, lead: this.lead, inv: this.inv, dex: this.dex, playTime: this.playTime, bossDone: this.bossDone, flags: this.flags, battlesWon: this.battlesWon, time: this.world.sky.time, pos: [this.player.pos.x, this.player.pos.z] };
  }
  save() {
    if (this.demo || this.noSave || this.flags.adv?.nuz?.over) return;
    try {
      if (!this.party.length) return false;
      const key = slotKey(this.training.slot);
      const previous = readSlot(this.training.slot);
      if (this.slotSnapshot !== undefined && this.slotSnapshot !== previous.raw) {
        if (!this.saveWarning) this.ui.toast('Save changed in another tab. Use Save now to export this session.', {kind:'warn'});
        this.saveWarning = true;
        return false;
      }
      const next = JSON.stringify(this.snapshot());
      if (previous.data && !previous.recovered && previous.raw !== next) localStorage.setItem(key + '-backup', previous.raw);
      localStorage.setItem(key, next);
      this.slotSnapshot = next;
      this.savedTime = new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
      this.lastCheckpoint = this.playTime;
      try { localStorage.setItem(SAVE + '-last', this.training.slot); } catch {}
      this.saveWarning = false;
      return true;
    } catch {
      if (!this.saveWarning) this.ui.toast('Could not save. Check browser storage before leaving.', { kind: 'warn' });
      this.saveWarning = true;
    }
  }
  load() {
    const mode = this.training.slot;
    const {data, recovered, raw} = readSlot(mode);
    const s = fixSave(data, CHAPTERS);
    if (!s) return false;
    try {
      Object.assign(this, { party: s.party, box: s.box || [], lead: s.lead || 0, inv: s.inv, dex: s.dex, playTime: s.playTime || 0, bossDone: !!s.bossDone, flags: s.flags || {}, battlesWon: s.battlesWon || 0 });
      this.world.sky.time = s.time ?? 9; if (s.pos && !this.params.has("safe") && getHeight(s.pos[0], s.pos[1]) > 0 && !this.inArena(V(s.pos[0], 0, s.pos[1]), 20)) this.player.place(s.pos[0], s.pos[1]);
      this.training = { holder: null, music: {}, ...s.training, slot: mode, mode: Object.hasOwn(profiles, s.training?.mode) ? s.training.mode : mode, unlocked: s.flags?.adv?.ch > 0 || !!s.training?.unlocked };
      for (const mon of [...this.party, ...this.box]) {
        refreshStats(mon);
        if (this.story) restoreProgress(mon, s.xpVersion);
      }
      this.slotSnapshot = raw;
      this.lastCheckpoint = this.playTime;
      this.savedTime = s.savedAt ? new Date(s.savedAt).toLocaleTimeString() : '';
      if (recovered) this.after(1, () => this.ui.toast('Recovered your last backup.', {kind: 'info'}));
      return true;
    } catch { return false; }
  }
  endRun() {
    const key = slotKey(this.training.slot);
    if (this.noSave || !this.slotSnapshot) return;
    // A wipe may already have checkpointed an empty party, which readSlot rejects.
    if (localStorage.getItem(key) !== this.slotSnapshot) return;
    localStorage.removeItem(key + '-backup');
    localStorage.removeItem(key);
  }
  hasSave() { return !!readSlot(this.training.slot).data; }
  campaignSlots() {
    let last = 'classic';
    try { last = localStorage.getItem(SAVE + '-last') || (readSlot('casual').data ? 'casual' : 'classic'); } catch {}
    return Object.keys(profiles).map(mode => {
      const { data, invalid, recovered } = readSlot(mode);
      return { mode, active: data?.training?.mode, last: last === mode, invalid, recovered, level: data?.party[data.lead || 0]?.level || data?.party[0]?.level };
    });
  }
  get statusOn() { return !this.demo && !this.noStatus; }
  get caughtCount() { return DEX_ORDER.filter(id => this.dex[id]?.caught).length; }

  toTitle() {
    this.mode = 'title'; this.ui.showHud(false); this.ui.showTitle({ slots: this.campaignSlots() }); this.audio.music('title');
    this.world.sky.time = 17.6; this.world.sky.speed = 0; this.world.sky.auto = false; this.world.sky.setWeather('clear', true); this.titleT = 0;
    document.exitPointerLock?.();
  }
  // From the title: a new campaign first asks how the player wants to play.
  async begin(mode, slot = 'casual') {
    if (mode === 'new' && this.storyMode) { const o = await this.ui3.setup(this.adv.setupRows?.() || []); if (!o) { this.ui._setStage('menu'); this.ui._guard = performance.now(); return; } this.opts = o; }
    return this.start(mode, slot);
  }
  async start(mode, slot = 'casual') {
    try { await this._start(mode, slot); }
    catch (e) { // never strand the player behind a black screen
      console.warn('start failed', e);
      try { this.clearWorld(); } catch {} this.adv.enable(false); this.resetState(); this.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI); this.populate(); this.resetHud(); this.toTitle(); this.ui.fade(0, 300);
      this.ui.toast(mode === 'continue' ? 'That save couldn’t be loaded. Your data was left untouched.' : 'The game couldn’t start. Please try again.', { kind: 'warn' });
    }
  }
  async _start(mode, slot = 'casual') {
    if (mode === 'new' && !this.noSave && this.storyMode && (readSlot(slot).data || readSlot(slot).invalid)) {
      this.toTitle(); return;
    }
    this.slotSnapshot = undefined; this.savedTime = ''; this.saveWarning = false;
    this.audio.unlock(); await this.ui.fade(1, 350); this.ui.hideTitle();
    if (!this.params.has('play') && !this.params.has('jump') && !this.demo) reseed(Math.random() * 4294967296);
    this.clearWorld(); this.resetState(); this.training.mode = this.training.slot = slot; this.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI);
    const sky = this.world.sky; sky.time = 8.6; sky.speed = 24 / (16 * 60); sky.auto = this.settings.weather === 'auto'; sky.setWeather(sky.auto ? 'clear' : this.settings.weather, true); sky.envT = -99;
    this.adv.enable(!!this.storyMode); { const q = this.params.get('x4'); this.setX4(this.adv.on && (q ? q === '1' : !this.params.has('play'))); }
    const loaded = mode === 'continue' && this.load();
    if (mode === 'continue' && !loaded) {
      this.adv.enable(false); this.toTitle(); this.ui.fade(0, 300);
      this.ui.toast('Save unavailable. Your data was left untouched.', {kind: 'warn'}); return;
    }
    if (this.adv.on && !loaded) this.adv.newGame(this.opts || this.adv.urlOpts()); this.opts = null;
    await Promise.all(this.party.map(m => loadModel(m.id).catch(e => console.warn('model failed', m.id))));
    if (this.adv.on) { await this.adv.preload(); this.world.sky.speed = 24 / (24 * 60); }
    this.started = true; const intro = this.adv.on && !loaded && !this.params.has('play'); if (intro) this.flags.adv.seen.c1 = 1; this.populate(); this.mode = 'play'; this.cam.yaw = 0; this.cam.pitch = 0.13; this.snapCam = true; this.zone = ''; this.ui.showHud(true); this.ui.setLetterbox(false);
    this.sendOut(true);
    this.ui.fade(0, 600); this.lockPointer();
    if (this.story && !loaded) this.save();
    if (intro) this.adv.intro();
    if (this.stream && !this.streaming) setTimeout(() => this.streamRest(), 6000);
    if (mode !== 'continue' && !this.adv.on) this.after(2.5, () => this.ui.toast('Crouch with C in tall grass, then hold right mouse to aim a Poké Ball', { kind: 'info', icon: SPECIES.eevee.icon }));
  }
  async quit() { if (this.save() === false || this.saveWarning) { this.ui.toast('Save failed. Export with Save now before leaving.', {kind:'warn'}); return; } await this.ui.fade(1, 300); this.clearWorld(); this.adv.enable(false); this.ui.clearTransient(); this.resetState(); this.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI); this.populate(); this.resetHud(); this.toTitle(); this.ui.fade(0, 400); }
  resetHud() { const u = this.ui; u.setBattle(null); u.setBoss(null); u.setTarget(null); u.setReticle(null); u.setStealth(null); u.setPrompt(null); u.setLowHp(false); this.ui3.setFight(null); }
  clearWorld() {
    if (this.battle) { this.battle.end(); this.battle = null; }
    this.adv.clear(); this.musicHold = 0;
    for (const c of this.creatures) c.remove(); this.creatures = []; this.ally?.remove(); this.ally = null; this.boss = null;
    for (const b of this.balls) b.mesh.removeFromParent(); for (const c of this.captures) c.mesh.removeFromParent(); this.balls = []; this.captures = []; this.timers = [];
    for (const p of this.pickups || []) p.mesh.removeFromParent(); this.pickups = [];
    this.player.clearMount(); this.x.clear();
    Object.assign(this.player, { crouch: false, aiming: false, faceYaw: null, hp: 100, lockT: 0, idleAnim: null }); this.player.input = { x: 0, y: 0, sprint: false };
    this.vfx.clear(); this.world.sky.mood = 0; this.bossMoodTarget = 0; this.throwing = false; this.keyAim = false; this.target = null; this.cam.inCap = false; if (this.ui.banner) this.ui.banner.style.visibility = ''; this.setBall('poke'); this.props.bossAmt = 0; this.props.beaconOff = false; this.cam.override = null; this.cam.lock = false; this.cine = null; this.slowT = 0; this.respawns = [];
  }
  setting(k, v) {
    if (k === 'timeSkip') { this.skipTo(v); return; }
    if (k === 'diff') { if (this.story) { this.adv.setDiff(v.replace('d-', '')); if (this.ui.isOpen) this.ui.updateMenu(this.menuState()); } return; }
    if (k === 'difficulty') {
      if (this.battle || !this.story || !Object.hasOwn(profiles, v)) return;
      this.training.mode = v;
      this.training.unlocked = this.flags.adv.ch > 0 || this.training.unlocked;
      this.save();
      this.ui.updateMenu(this.menuState());
      return;
    }
    this.settings[k] = v;
    if (k === 'muted') this.audio.setMuted(v); if (k === 'quality') { this.world.setQuality(v); if (this.remember) try { localStorage.setItem('skyreach-quality', v); } catch {} }
    if (k === 'weather') { this.world.sky.auto = v === 'auto'; if (v !== 'auto') this.world.sky.setWeather(v); }
  }
  skipTo(h) { this.world.sky.time = h; this.world.sky.envT = -99; this.refreshNight(true); if (this.x) this.x.tick = 0; }

  // ------------------------------------------------------------ spawning
  findSpot(id, x, z, spread) {
    const sp = SPECIES[id];
    for (let i = 0; i < 40; i++) {
      const a = rr(0, 6.28), d = rr(0, spread) + i * 0.8 * (spread ? 1 : 0.3); const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; const h = getHeight(px, pz);
      if (sp.water ? h < -2.5 : (h > 1 && (sp.behavior === 'soar' || !nearCollider(px, pz, 1.5)))) return [px, pz];
    }
    return [x, z];
  }
  spawn(id, x, z, level, grounded, wild = false) {
    const c = new Creature(this, id, level ? makeMon(id, level, wild && !this.demo && rollShiny(SPECIES[id], this.x.shinyRate ?? undefined)) : null, x, z);
    if (c.sp.behavior === 'sleep') { c.setState('sleep', 1e9); c.actor.play('sleep', 0); c.actor.mixer.update(1); }
    if (c.sp.behavior === 'soar' && !grounded) { c.flying = true; c.setState('soar', 30); c.alt = 28; c.pos.x += Math.cos(c.orbit) * 55; c.pos.z += Math.sin(c.orbit) * 55; c.sync(0); c.flyY = c.pos.y; c.play('walk', 0); }
    if (id === 'gengar') c.actor.setGlow(0x8a3cff, 0.5);
    this.creatures.push(c); return c;
  }
  populate() {
    this.slots = [];
    // The expanded world spreads land species across their habitats; only a handful of landmarks stay fixed.
    for (const [id, x, z, n, s] of SPAWNS) { const sp = SPECIES[id]; if (this.x4on && !sp.water && sp.behavior !== 'sleep' && sp.behavior !== 'soar') continue; for (let i = 0; i < n; i++) this.slots.push({ id, x, z, s, c: null, t: 0 }); }
    for (const sl of this.slots) if (!SPECIES[sl.id].night || this.world.sky.isNight) this.fillSlot(sl);
    if (!this.bossDone || this.demo) { if (modelReady('rayquaza')) this.spawnBoss(); else if (!this.deferring) { const gen = this.slots; loadModel('rayquaza').then(() => { if (gen === this.slots && !this.boss && !this.bossDone) this.spawnBoss(); }); } }
    this.props.beaconOff = this.bossDone;
    // item pickups
    this.pickups = [];
    const kinds = ['poke', 'great', 'potion', 'poke', 'ultra', 'potion', 'great'];
    const spots = [[-50, 200], [20, 150], [-80, 150], [100, 135], [60, 40], [-60, 60], [-220, 120], [-290, -10], [L.island.x + 6, L.island.z + 8], [40, -40], [130, -130], [195, -200], [180, -325], [110, -255], [-150, -95], [0, 20]];
    spots.forEach(([x, z], i) => { const m = makeBall(i === 8 ? 'ultra' : 'poke', 0.2); m.position.set(x + 4, groundY(x + 4, z) + 0.6, z); this.world.scene.add(m); this.pickups.push({ mesh: m, kind: i === 8 ? 'ultra' : kinds[i % kinds.length], base: m.position.y }); });
    if (this.adv.on && !this.flags.adv) this.adv.migrate();
    this.x.populate(); this.adv.populate();
  }
  fillSlot(sl) {
    if (this.story) { const [x, z] = this.findSpot(sl.id, sl.x, sl.z, sl.s); const lv = this.adv.wildLevel(SPECIES[sl.id], x, z); const id = this.adv.wildForm(sl.id, lv);
      if (!modelReady(id)) { sl.t = 1; sl.wait = true; if (this.mayFetch(x, z)) loadModel(id).catch(() => {}); return; } sl.wait = false;
      sl.c = this.spawn(id, x, z, lv, SPECIES[id].behavior === 'soar' && id !== sl.id, true); sl.c.slot = sl; if (id !== sl.id && SPECIES[id].types[0] === 'ghost') sl.c.actor.setGlow(0x8a3cff, 0.3); return; }
    if (!modelReady(sl.id)) { sl.t = 1; sl.wait = true; if (this.mayFetch(sl.x, sl.z)) loadModel(sl.id).catch(() => {}); return; } sl.wait = false;
    const [x, z] = this.findSpot(sl.id, sl.x, sl.z, sl.s); const sp = SPECIES[sl.id]; const top = Math.max(...this.party.map(p => p.level)); const lv = Math.round(Math.max(rr(sp.levels[0], sp.levels[1]), Math.min(top - rr(1, 5), sp.levels[1] + 10))); sl.c = this.spawn(sl.id, x, z, lv, false, true); sl.c.slot = sl; }
  spawnBoss() {
    const mon = makeMon('rayquaza', this.adv.bossLevel('rayquaza') || 40); mon.moves = SPECIES[mon.id].moves.slice(); mon.maxHp = mon.hp = 3000;
    const b = this.boss = new Creature(this, 'rayquaza', mon, L.summit.x, L.summit.z); b.state = 'perch'; b.alt = 30; b.radius = 6; b.actor.setGlow(0x30ff90, 0.55); b.sync(0);
    this.creatures.push(b);
  }
  refreshNight(instant) {
    const night = this.world.sky.isNight;
    for (const sl of this.slots || []) {
      if (!SPECIES[sl.id].night) continue;
      if (night && !sl.c && sl.t <= 0) this.fillSlot(sl);
      if (!night && sl.c && sl.c.state !== 'battle' && sl.c.state !== 'caught') { this.removeCreature(sl.c); sl.t = 0; }
    }
  }
  removeCreature(c) { const i = this.creatures.indexOf(c); if (i < 0) return; c.remove(); this.creatures.splice(i, 1); if (c.slot) { c.slot.c = null; c.slot.t = 60; } if (c.xslot) this.x.onRemoved(c); if (this.target === c) this.target = null; }

  // ------------------------------------------------------------ helpers
  after(t, fn) { this.timers.push({ t, fn }); }
  groundAt(x, z) { return this.props ? this.props.groundAt(x, z) : getHeight(x, z); }
  inArena(p, pad = 0) { return Math.hypot(p.x - L.summit.x, p.z - L.summit.z) < ARENA_R + pad; }
  moveBlock(x, z) { const A = this.battle?.alpha; if (A) return Math.hypot(x - A.x, z - A.z) > A.r; if (!this.battle && this.adv.on) return this.adv.blocks(x, z); return this.battle?.boss && Math.hypot(x - L.summit.x, z - L.summit.z) > ARENA_R - 1.5; }
  shake(a) { this.cam.shake = Math.min(1.2, Math.max(this.cam.shake, a) + a * 0.2); }
  hitstop(t) { this.stopT = Math.max(this.stopT, t); }
  slowmo(t, s) { this.slowT = t; this.slowS = s; }
  impactFrame() { if (this.time - (this.lastImpact || 0) < 2.5) return; this.lastImpact = this.time; this.impactT = 0.06; this.aberr = 1; }
  sfxAt(n, p, v = 1) { const d = p.distanceTo(this.world.camera.position); const k = clamp(1 - d / 70); if (k > 0.02) this.audio.sfx(n, { volume: v * k * k }); }
  cryAt(c, v = 1) { const d = c.pos.distanceTo(this.world.camera.position); const k = clamp(1 - d / 160); if (k > 0.05) this.audio.cry(c.id, { volume: v * k }); }
  toScreen(p) { _c.copy(p).project(this.world.camera); return { x: (_c.x * 0.5 + 0.5) * innerWidth, y: (-_c.y * 0.5 + 0.5) * innerHeight, vis: _c.z < 1 && Math.abs(_c.x) < 1.1 && Math.abs(_c.y) < 1.1 }; }
  popup(c, text, kind) { const p = c.centerV(_a); p.y += c.sp.boss ? rr(-4, 2) : c.alpha ? rr(-1, 1) : c.height * 0.3; p.x += rr(-0.5, 0.5) * (c.sp.boss ? 8 : 1); const s = this.toScreen(p); if (s.vis) this.ui.popup(s.x, clamp(s.y, innerHeight * 0.24, innerHeight * 0.75), text, kind); }
  see(id) { if (!this.dex[id]) { this.dex[id] = { seen: true, caught: false, count: 0 }; if (this.mode === 'play' && !this.demo) this.ui.toast(`New Pokémon spotted: ${SPECIES[id].name}`, { icon: SPECIES[id].icon, kind: 'dex' }); } }

  // ------------------------------------------------------------ input
  lockPointer() { if (this.demo || this.noLock || INPUT.pad || this.ui3.open) return; try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch {} }
  bindInput() {
    addEventListener('keydown', e => {
      if (this.mode !== 'play' || this.ui.isOpen || this.demo || this.ui3.open) return;
      if (['Tab', 'Space', 'KeyF'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      const c = mapKey(e.code); if (!c) return; this.keys[c] = true; if (!e.repeat) this.onKey(c);
    });
    addEventListener('keyup', e => { this.keys[mapKey(e.code) || e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; this.mouse.l = this.mouse.r = false; });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousedown', e => {
      if (this.mode !== 'play' || this.ui.isOpen || this.demo || this.ui._end || this.ui3.open) return;
      if (document.pointerLockElement !== this.canvas && !this.noLock) { this.lockPointer(); if (e.button === 0 && !this.dragLook) { this.dragLook = true; return; } }
      if (e.button === 2) this.mouse.r = true; if (e.button === 0) { this.mouse.l = true; this.click(); }
    });
    addEventListener('mouseup', e => { if (e.button === 2) this.mouse.r = false; if (e.button === 0) this.mouse.l = false; });
    addEventListener('mousemove', e => {
      if (this.mode !== 'play' || this.ui.isOpen) return;
      if (document.pointerLockElement === this.canvas || e.buttons) { this.mouse.dx += clamp(e.movementX, -200, 200); this.mouse.dy += clamp(e.movementY, -200, 200); }
    });
    addEventListener('wheel', e => { if (this.mode === 'play' && !this.ui.isOpen) { if (this.player.aiming) this.cycleBall(); else this.cam.zoom = clamp((this.cam.zoom || 1) + Math.sign(e.deltaY) * 0.1, 0.6, 1.8); } }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) this.dragLook = false; else { this.mouse.r = this.mouse.l = false; this.keys = {};
      // Browsers swallow Esc while the pointer is locked, so treat losing the lock as a pause.
      if (this.mode === 'play' && !this.ui.isOpen && !this.cine && !this.demo && !this.noLock && !this.held && !INPUT.pad) this.openMenu('party'); } });
  }
  // Left click talks or interacts. It only throws while aiming or in battle.
  click() {
    if (performance.now() - (this.ui3.closedAt || -1e9) < 400) return;
    if (this.mouse.r || this.keyAim || this.player.aiming || this.battle) return this.tryThrow();
    if (this.cine || this.held || this.captures.length) return;
    const it = this.story ? this.adv.interactable() : null; if (it) return it.fn();
    if (this.nearCamp()) return this.interact();
    if (!this.clickTip && this.target) { this.clickTip = 1; this.ui.toast('Hold right mouse to aim, then left click to throw. Or press ' + this.fmt('{X}') + '.', { kind: 'info' }); }
  }
  onKey(k) {
    const P = this.player; if (this.cine || this.held) return;
    switch (k) {
      case 'KeyK': this.battle?.cx?.teamUp(); break;
      case 'KeyC': case 'ControlLeft': if (!P.mount) P.crouch = !P.crouch; break;
      case 'KeyV': this.x.toggleFly(); break;
      case 'KeyB': if (!this.battle) this.x.cycleMount(); break;
      case 'KeyJ': this.openMenu('journal'); break;
      case 'Space': if (this.battle && !this.battle.over) this.doDodge(this.splitDodge ? 'mon' : undefined); else P.jump(); break;
      case 'KeyN': if (this.battle && !this.battle.over) this.doDodge('me'); break;
      case 'KeyQ': this.togglePartner(); break;
      case 'KeyE': this.interact(); break;
      case 'KeyF': if (this.battle) this.cam.lock = !this.cam.lock; else if (this.target) this.startBattle(this.target); break;
      case 'KeyR': this.cycleLead(); break;
      case 'KeyG': this.cycleBall(); break;
      case 'KeyH': this.usePotion(this.ally ? this.party.indexOf(this.ally.mon) : this.lead); break;
      case 'KeyX': this.tryThrow(); break;
      case 'KeyZ': this.keyAim = !this.keyAim; break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': this.commandMove(+k.slice(5) - 1); break;
      case 'Tab': case 'Escape': case 'KeyI': this.openMenu('party'); break;
      case 'KeyP': this.openMenu('dex'); break;
      case 'KeyM': this.openMenu('map'); break;
      case 'KeyT': if (!this.battle) { const t = this.world.sky.time; const next = [7, 12, 17.8, 22, 31].find(h => h > t + 0.5) % 24; this.ui.fade(1, 200).then(() => { this.skipTo(next); this.ui.fade(0, 400); this.ui.toast(next === 22 ? 'Night falls. Ghosts stir in Whisperwood…' : `Time passes… ${String(Math.floor(next)).padStart(2, '0')}:${next % 1 ? '48' : '00'}`, { kind: 'info' }); }); } break;
    }
  }
  commandMove(i) {
    if (!this.battle) { if (this.target && this.canFight()) { this.startBattle(this.target); const b = this.battle; if (b) this.after(0.7, () => this.battle === b && b.command(i)); } return; }
    if (!this.battle.command(i) && this.ally && this.ally.cds[i] > 0) this.audio.sfx('uiBack', { volume: 0.5 });
  }
  // In the expanded game the partner and the trainer dodge separately. Classic sessions and capture scripts keep the shared dodge.
  get splitDodge() { return this.x4on && !this.demo; }
  doDodge(who) {
    const { x, z } = this.moveVec(); const P = this.player;
    if (who === 'mon') { if (this.battle?.dodge(x, z)) this.audio.sfx('dodge'); else if (!this.ally) P.dodge(x, z); return; }
    if (who === 'me') { P.dodge(x, z); return; }
    const a = this.battle?.dodge(x, z); const b = P.dodge(x, z); if (a && !b) this.audio.sfx('dodge');
  }
  moveVec() { const I = this.player.input; if (I.world) return { x: I.x, z: I.y }; const y = this.cam.yaw; const fx = -Math.sin(y), fz = -Math.cos(y); return { x: fx * I.y - fz * I.x, z: fz * I.y + fx * I.x }; }

  // ------------------------------------------------------------ menus & party
  menuState(extra = {}) {
    const uv = p => ({ u: (p.x - MAP_C.x) / MAP_SIZE + 0.5, v: (p.z - MAP_C.z) / MAP_SIZE + 0.5 });
    const st = this.menuBase(uv, extra);
    if (this.story) { st.adv = this.adv.journal(); st.settings.diff = 'd-' + (this.adv.s.diff || 'medium'); st.map.pois.unshift(...this.adv.mapPois(uv)); st.map.overlay = this.adv.overlay(); if (this.nuz) st.map.overlay = this.nuz.overlay(st.map.overlay); }
    if (this.deep) st.grow = { evo: this.party.map(m => this.growth.ready(m)?.to || null) };
    return st;
  }
  get trainingLevel() {
    return this.story && !this.flags.adv.free && !this.flags.adv.done ? this.adv.ch.lv : null;
  }
  menuBase(uv, extra) {
    return { party: this.party, box: this.box, dex: this.dex, leadIndex: this.lead, balls: Object.fromEntries(Object.keys(BALLS).filter((k, i) => i < 3 || this.inv[k] > 0).map(k => [k, this.inv[k] || 0])), potions: this.inv.potion, x: this.x.menu(), training: this.training, chapterLevel: this.trainingLevel, battling: !!this.battle, settings: { ...this.settings, difficulty: this.story && this.training.mode, savedTime: this.saveWarning ? 'Export needed' : this.savedTime }, playTime: this.playTime,
      map: { canvas: this.mapCanvas, player: { ...uv(this.player.pos), heading: this.cam.yaw }, pois: [{ ...uv(L.camp), id: 'base', label: 'Base Camp', kind: 'camp', travel: true, found: true, desc: 'Where your journey began.' }, { ...uv(L.summit), label: 'Skyreach Summit', kind: 'boss' }, { ...uv(L.lake), label: 'Mirror Lake', kind: 'lake' }, { ...uv(L.plains), label: 'Sunmeadow Plains', kind: 'pin' }, { ...uv(L.forest), label: 'Whisperwood', kind: 'pin' }, { ...uv(L.ruins), label: 'Whisperwood Ruins', kind: 'pin' }, { ...uv(L.foothills), label: 'Ember Foothills', kind: 'pin', minor: true }, ...this.x.mapPois(uv)], labels: [['Frostfang Heights', -540, -320], ['Cinder Wastes', 500, -400], ['Gloomhollow', -580, 110], ['Mirefen Marsh', -560, 600], ['Redrock Canyon', 560, 395], ['Sunspire Coast', 200, 610], ['Sunmeadow', 20, 200], ['Whisperwood', -280, 140]].map(([label, x, z]) => ({ ...uv({ x, z }), label })) }, ...extra };
  }
  openMenu(tab, extra) { this.keys = {}; this.mouse.r = this.mouse.l = false; this.keyAim = false; document.exitPointerLock?.(); this.ui.openMenu(tab, this.menuState(extra)); }
  onMenuClosed() { this.keys = {}; this.lockPointer(); this.save(); }
  setLead(i) {
    if (!this.party[i] || this.party[i].hp <= 0) return; this.lead = i;
    if (this.ally && this.ally.mon !== this.party[i]) { this.recall(true); this.sendOut(); }
    else if (!this.ally && this.battle) this.sendOut();
    if (this.ui.isOpen) this.ui.updateMenu(this.menuState());
  }
  swap(i, j) { [this.party[i], this.party[j]] = [this.party[j], this.party[i]]; if (this.lead === i) this.lead = j; else if (this.lead === j) this.lead = i; this.ui.updateMenu(this.menuState()); }
  swapBox(i, j) { if (this.battle) return this.ui.toast("Can't do that during battle", { kind: 'warn' }); if (this.ally?.mon === this.party[i]) this.recall(true); [this.party[i], this.box[j]] = [this.box[j], this.party[i]]; loadModel(this.party[i].id); this.ui.updateMenu(this.menuState()); }
  deposit(i) { if (this.battle) return this.ui.toast("Can't do that during battle", { kind: 'warn' }); if (this.party.length < 2 || !this.party[i]) return; if (this.ally?.mon === this.party[i]) this.recall(true); this.box.push(this.party.splice(i, 1)[0]); if (this.lead === i) this.lead = 0; else if (this.lead > i) this.lead--; this.ui.updateMenu(this.menuState()); }
  withdraw(j) { if (this.battle) return this.ui.toast("Can't do that during battle", { kind: 'warn' }); if (this.party.length >= 6 || !this.box[j]) return; const m = this.box.splice(j, 1)[0]; this.party.push(m); loadModel(m.id); this.ui.updateMenu(this.menuState()); }
  cycleLead() {
    for (let k = 1; k < this.party.length; k++) { const i = (this.lead + k) % this.party.length; if (this.party[i].hp > 0) { const out = !!this.ally; this.lead = i; if (out || this.battle) { if (this.ally) this.recall(); this.after(0.25, () => this.sendOut()); } else this.ui.toast(`${this.party[i].name} is ready`, { icon: SPECIES[this.party[i].id].icon }); this.audio.sfx('uiMove'); return; } }
  }
  cycleBall() { const ks = Object.keys(BALLS); let i = ks.indexOf(this.ballSel); for (let k = 0; k < ks.length; k++) { i = (i + 1) % ks.length; if (this.inv[ks[i]] > 0) break; } this.setBall(ks[i]); this.audio.sfx('uiMove'); }
  setBall(k) { this.ballSel = k; const old = this.player.heldBall; old.removeFromParent(); this.player.heldBall = makeBall(k, 0.09); this.player.heldBall.visible = false; this.world.scene.add(this.player.heldBall); }
  // In the campaign, healing items share a short cooldown during battle.
  itemReady() {
    const left = (this.potionAt || 0) - this.time, lim = this.itemsLeft();
    if (lim <= 0) { if (this.time > (this.itemMsg || 0)) { this.itemMsg = this.time + 1; this.ui.toast(`You’ve used all ${this.adv.diff.items} healing items allowed in this fight`, { kind: 'warn' }); } return false; }
    if (left > 0) { if (this.time > (this.itemMsg || 0)) { this.itemMsg = this.time + 1; this.ui.toast(`Next healing item ready in ${Math.ceil(left)}s`, { kind: 'info' }); } return false; }
    this.potionAt = this.time + this.adv.itemCd; if (this.battle) this.battle.items = (this.battle.items || 0) + 1; return true;
  }
  itemsLeft() { const n = this.story && this.battle ? this.adv.diff.items : 0; return n ? n - (this.battle.items || 0) : Infinity; }
  usePotion(i) {
    const m = this.party[i]; if (!m) return;
    if (!this.demo && !this.ui.isOpen) { if (m.hp <= 0 && this.inv.revive > 0) return this.x.useItem('revive', i); if (m.hp > 0 && m.hp < m.maxHp && this.inv.hyper > 0 && (this.inv.potion <= 0 || m.hp < m.maxHp * 0.35)) { if (!this.story) { if (this.battle && this.time < (this.potionAt || 0)) return; if (this.battle) this.potionAt = this.time + 1.5; } return this.x.useItem('hyper', i); } }
    if (this.inv.potion <= 0 && this.story && !this.ui.isOpen && m.hp > 0 && m.hp < m.maxHp) { const k = ['sitrus', 'oran'].find(k => this.inv[k] > 0); if (k) return this.x.useItem(k, i); }
    if (this.inv.potion <= 0) return this.ui.toast('No Potions left', { kind: 'warn' });
    if (m.hp >= m.maxHp) return this.ui.toast(`${m.name} is already at full HP`, { kind: 'info' });
    if (m.hp <= 0 && this.battle) return this.ui.toast(`${m.name} has fainted`, { kind: 'warn' });
    if (this.battle && this.story) { if (!this.itemReady()) return; } else { if (this.battle && this.time < (this.potionAt || 0)) return; if (this.battle) this.potionAt = this.time + 1.5; }
    this.inv.potion--; const amt = Math.min(m.maxHp - m.hp, Math.ceil(m.maxHp * 0.6)); m.hp += amt; this.audio.sfx('heal');
    if (this.ally?.mon === m) { healFx(this.vfx, this.ally.pos); this.popup(this.ally, '+' + amt, 'heal'); }
    if (this.ui.isOpen) this.ui.updateMenu(this.menuState()); else this.ui.say(`${m.name} recovered ${amt} HP!`, 1.5);
  }
  healAll() { this.nuz?.bury(); for (const m of [...this.party, ...this.box]) m.hp = m.maxHp; this.player.hp = 100; }

  // ------------------------------------------------------------ partner
  canFight() { return this.party.some(m => m.hp > 0); }
  togglePartner() {
    if (this.battle) { if (this.battle.big) return this.ui.toast("There's no running from this fight!", { kind: 'warn' }); this.endBattle('flee'); this.recall(); return; }
    if (this.target && this.target.distTo(this.player.pos) < 40 && (this.player.aiming || this.target.aware || !this.ally || this.target.distTo(this.player.pos) < 28)) { if (this.canFight()) return this.startBattle(this.target); }
    if (this.ally) this.recall(); else this.sendOut();
  }
  sendOut(quiet, at) {
    if (this.ally) return this.ally;
    if (!this.party[this.lead] || this.party[this.lead].hp <= 0) { const i = this.party.findIndex(m => m.hp > 0); if (i < 0) { this.ui.toast('Your Pokémon are exhausted. Rest at Base Camp!', { kind: 'warn' }); return null; } this.lead = i; }
    const mon = this.party[this.lead], P = this.player; let x, z;
    if (!modelReady(mon.id)) { const b = this.battle; loadModel(mon.id).then(() => { if (!this.ally && this.battle === b && this.mode === 'play') this.sendOut(quiet, at); }); return null; }
    if (at) { x = at.x; z = at.z; }
    else if (this.battle) { const e = this.battle.enemy; _a.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z); const d = _a.length(); _a.normalize(); const k = Math.min(d * 0.45, this.battle.boss ? 8 : 6); x = P.pos.x + _a.x * k; z = P.pos.z + _a.z * k; if (!this.battle.boss) { x -= _a.z * 3; z += _a.x * 3; } }
    else { x = P.pos.x + Math.cos(P.yaw) * 1.8 + Math.sin(P.yaw); z = P.pos.z - Math.sin(P.yaw) * 1.8 + Math.cos(P.yaw); }
    const c = this.ally = new Creature(this, mon.id, mon, x, z); c.side = 'ally'; c.yaw = P.yaw;
    this.fitAlly(c);
    c.sync(0);
    return this.afterSend(c, mon, P, x, z, quiet);
  }
  fitAlly(c) {
    if (!c.sp.base) { const big = Math.max(c.height, Math.max(c.actor.size.x, c.actor.size.z) * 0.6); if (big > 3.0) { const k = 3.0 / big; c.actor.model.scale.multiplyScalar(k); c.height = c.actor.height = c.height * k; c.radius *= k; c.sink *= k; c.fxScale = clamp(c.height / 1.8, 0.8, 1.6); c.actor.blob.scale.multiplyScalar(k); } c.sp = { ...c.sp, boss: false }; }
    if (c.sp.boss) { c.actor.model.scale.setScalar(1.1); c.height = c.actor.height = c.actor.M.size.y * 1.1; c.radius = 1.5; c.fxScale = 1.6; c.sp = { ...c.sp, boss: false }; }
    return c;
  }
  afterSend(c, mon, P, x, z, quiet) {
    if (this.battle) { this.battle.setAlly(c); c.yaw = Math.atan2(this.battle.enemy.pos.x - x, this.battle.enemy.pos.z - z); c.sync(0); }
    if (!quiet) {
      sendOutFx(this.vfx, c.pos, clamp(c.height / 1.5, 0.7, 1.6)); this.audio.sfx('sendOut'); this.after(0.15, () => this.audio.cry(c.id));
      c.actor.u.uFlashC.value.setRGB(2, 2.4, 3); c.actor.holdFlash = true;
      this.vfx.fx(0.4, t => { c.actor.body.scale.setScalar(Math.max(0.01, easeBack(t))); c.actor.u.uFlashA.value = 1 - t; }, { end: () => { c.actor.holdFlash = false; c.actor.body.scale.setScalar(1); } });
      if (this.battle) { this.ui.say(`Go! ${mon.name}!`, 1.4); P.gesture('order'); }
    }
    return c;
  }
  recall(silent) {
    const c = this.ally; if (!c) return; this.ally = null; if (this.battle) this.battle.ally = null;
    if (!silent) { this.audio.sfx('recall'); this.vfx.glow(c.center, 'red', 3, 0.3); this.vfx.burst(c.center, 'red', 16, { speed: 5 }); }
    c.remove();
  }
  updateAlly(dt) {
    const c = this.ally, P = this.player; if (!c) return;
    if (P.mount) { if (c.actor.root.visible) { c.actor.root.visible = false; this.vfx.burst(c.center, 'red', 12, { speed: 4 }); } c.pos.copy(P.pos); return; }
    if (this.adv.talking) { c.actor.root.visible = false; c.hidTalk = true; return; }
    if (c.hidTalk) { c.hidTalk = false; c.actor.root.visible = true; }
    if (!c.actor.root.visible) { c.actor.root.visible = true; c.pos.set(P.pos.x + 1.5, P.pos.y, P.pos.z + 0.5); c.sync(0); sendOutFx(this.vfx, c.pos, 0.6); }
    const d = c.distTo(P.pos); c.speedNow = 0;
    if (d > 60) { c.pos.set(P.pos.x + 1.5, 0, P.pos.z + 1.5); c.sync(0); }
    const lead = P.speedNow * 0.25 + 0.6, off = 1.8 + c.radius * 0.5; const gx = P.pos.x + Math.cos(P.yaw) * off + Math.sin(P.yaw) * lead, gz = P.pos.z - Math.sin(P.yaw) * off + Math.cos(P.yaw) * lead;
    const gd = Math.hypot(gx - c.pos.x, gz - c.pos.z);
    if (c.holdPos) { c.play(c.holdAnim || 'idle'); }
    else if (gd > (c.following ? 0.5 : 2.2)) { c.following = true; const sp = clamp(Math.max(gd * 2.6, P.speedNow + gd), 2, 26); c.moveTo(gx, gz, Math.min(sp, gd / Math.max(dt, 1e-3)), dt, 10); c.actor.play(sp > 3.5 ? 'run' : 'walk', 0.2, clamp(sp / (sp > 3.5 ? c.sp.speed : 2.5), 0.7, 1.7)); }
    else { c.following = false; c.play(P.crouch ? 'idle' : 'idle'); c.idleT = (c.idleT ?? 6) - dt; if (c.idleT < 0) { c.idleT = rr(6, 12); c.once(rand() < 0.5 ? 'fidget' : 'cheer'); } if (d < 6) c.faceTo(P.pos.x + Math.sin(P.yaw) * 5, P.pos.z + Math.cos(P.yaw) * 5, 2, dt); }
    c.sync(dt);
  }

  // ------------------------------------------------------------ battle flow
  onNoticed(c) { this.audio.sfx('notice', { volume: 0.6 }); this.cryAt(c, 0.8); this.see(c.id); if (c.sp.temper !== 'shy' && !this.flags.noticed) { this.flags.noticed = 1; this.ui.toast(`${c.mon.name} noticed you! Press ${this.fmt('{Q}')} to battle.`, { icon: c.sp.icon, kind: 'warn' }); } }
  startBattle(enemy, ambush) {
    if (this.battle || !enemy || enemy.state === 'caught' || !enemy.alive) return;
    if (ambush && this.adv.saga.piece && !enemy.x4down) { enemy.calm?.(); enemy.graceT = 5; return; }
    if (ambush && (this.held || (this.cine && (this.story || this.cine.intro)))) { enemy.calm?.(); enemy.graceT = 3; return; }
    if (!this.canFight()) { this.ui.toast('Your Pokémon are too tired to battle!', { kind: 'warn' }); enemy.calm?.(); return; }
    const P = this.player;
    if (P.mount && !P.mountWater) P.dismount(true);
    P.crouch = false; this.see(enemy.id);
    if (enemy.flying) { enemy.flying = false; }
    if (this.deep) { this.adv.tuneFoe(enemy); for (const m of this.party) loadModel(m.id); }
    const b = this.battle = new Battle(this, enemy, null); if (this.story) this.potionAt = 0;
    if (this.story) this.adv.onFight(b);
    if (!(b.big)) this.ui.encounterFlash(); if (this.ui.banner) { this.ui.banner.style.visibility = 'hidden'; this.after(4, () => this.ui.banner.style.visibility = ''); } this.musicHold = 0; this.audio.music(b.alpha && this.deep ? (b.alpha.music || 'alpha') : b.big ? 'boss' : enemy.trainer ? (enemy.trainer.music || (enemy.trainer.rival ? 'rival' : 'trainer')) : enemy.music || 'battle', { fade: 0.3 }); this.audio.cry(enemy.id);
    if (enemy.trainer) { this.ui.say(`${enemy.trainer.name} sent out ${enemy.mon.name}!`, 1.8); enemy.once('roar', { dur: 1.0 }); }
    else if (!b.big) { this.ui.say(ambush ? `The wild ${enemy.mon.name} attacked!` : `A wild ${enemy.mon.name} appeared!`, 1.8); enemy.once('roar', { dur: 1.0 }); }
    this.cam.lock = true;
    if (this.ally && (this.ally.mon !== this.party[this.lead] || this.ally.distTo(enemy.pos) > 30)) this.recall(true);
    else if (this.ally && !b.boss && !this.demo) { const a = this.ally; _a.set(enemy.pos.x - P.pos.x, 0, enemy.pos.z - P.pos.z).normalize(); const ahead = (a.pos.x - P.pos.x) * _a.x + (a.pos.z - P.pos.z) * _a.z; if (ahead < 3) { a.pos.set(P.pos.x + _a.x * 5 - _a.z * 3, 0, P.pos.z + _a.z * 5 + _a.x * 3); a.sync(0); sendOutFx(this.vfx, a.pos, 0.6); } }
    if (this.ally) { this.ally.actor.root.visible = true; b.setAlly(this.ally); this.ally.actor.stopOnce(); if (!ambush) this.after(1.0, () => this.ally && this.battle === b && this.ui.say(`Go! ${this.ally.mon.name}!`, 1.2)); this.after(0.1, () => this.audio.cry(this.ally?.id || 'pikachu')); }
    else this.after(b.boss ? 0.2 : 0.45, () => { if (this.battle === b && !this.ally) this.sendOut(); });
    if (!this.flags.fought && !this.demo) { this.flags.fought = 1; this.after(2.5, () => this.ui.toast(this.deep ? this.fmt(this.splitDodge ? 'Press {1–4@battle} to attack, {Space@battle} to make your Pokémon dodge and {N@battle} to roll away yourself.' : 'Press {1–4@battle} to attack and {Space@battle} to dodge. Dodge at the last instant to counter!') : 'Press 1–4 to attack, Space to dodge. Weaken it, then throw a ball!', { kind: 'info' })); }
  }
  onMoveUsed(att, m) {
    if (att.dbl) return;
    if (att.side === 'ally') { this.ui.say(`${att.mon.name} used ${m.name}!`, 1.3); const P = this.player; if (!P.actor.oneShot && P.speedNow < 1 && !P.aiming && P.throwT < 0) { const e = this.battle?.enemy; if (e && !this.demo) { P.faceYaw = Math.atan2(e.pos.x - P.pos.x, e.pos.z - P.pos.z); this.throwFace = 0.8; } P.gesture('order'); } }
    else if (this.battle?.big) this.ui.say(`${att.sp.name} used ${m.name}!`, 1.4);
    this.demo?.onMove?.(att, m);
  }
  hurtPlayer(m) {
    const P = this.player; if (!m.power || P.invuln > 0 || this.godMode || !this.battle || this.battle.over) return;
    // Getting clipped staggers the trainer and chips the partner, who leaps in to cover.
    P.invuln = 2.5; this.ui.damageFlash(0.6); this.shake(0.4); this.audio.sfx('hit'); P.actor.flash(0xff2020, 0.6, 0.3); if (P.speedNow < 2) P.gesture('hit');
    const a = this.ally; if (a && a.mon.hp > 0 && a.invuln <= 0) { this.battle.damage(this.battle.enemy, a, m, 0.3); if (!this.flags.clipped) { this.flags.clipped = 1; this.ui.toast(this.fmt(this.splitDodge ? 'Watch out for red zones! Press {N@battle} to roll clear.' : this.battle.cx ? 'Watch out for red zones! Press {Space@battle} to dodge.' : 'Watch out for red zones! Press Space to dodge.'), { kind: 'warn' }); } }
  }
  onAllyFainted(b) {
    if (this.nuz) { const f = this.party.find(m => m.hp <= 0); if (f) this.nuz.fell(f, b); }
    if (this.battle !== b) return; this.recall(true);
    if (!this.canFight()) return this.defeat();
    if (this.demo) { this.lead = this.party.findIndex(m => m.hp > 0); this.sendOut(); return; }
    this.openMenu('party', { forceSwitch: true });
  }
  awardEncounter(c, delay = 1.2) {
    const participants = this.battle?.participants.get(c.mon);
    this.giveExp({ species: c.id, level: c.mon.level, participants }, this.ally?.mon || this.party[this.lead], delay);
  }
  giveExp(reward, who, delay = 1.2) {
    const cap = this.story ? this.adv.levelCap() : 60;
    const active = who || this.party[this.lead];
    const top = Math.max(...this.party.map(p => p.level));
    const chapterLevel = this.trainingLevel;
    const source = typeof reward === 'number' ? { points: reward } : reward;
    for (const m of this.party) {
      if (m.hp <= 0) continue;
      const amount = this.story ? campaignXP(source, this.training, m, active, chapterLevel)
        : Math.round(reward * (m === who ? 1 : 0.6) * (1 + Math.max(0, top - m.level) * 0.25));
      if (!amount) continue;
      if (this.story && source.species && train(m, source.species)) refreshStats(m);
      m.exp += amount;
      let up = false, cost = expToNext(m);
      while (m.level < cap && cost && m.exp >= cost) {
        m.exp -= cost;
        levelUp(m);
        if (m.starter && !this.story) { m.maxHp = Math.round(m.maxHp * 1.2); m.hp = Math.min(m.maxHp, Math.round(m.hp * 1.2)); }
        up = true;
        if (this.deep) this.growth.onLevel(m);
        cost = expToNext(m);
      }
      if (!cost) m.exp = 0;
      else if (this.story && m.level >= cap && m.exp >= cost) { m.exp = cost - 1; this.adv.capNote(m, cap); }
      if (up && m === who) { this.after(delay, () => { this.audio.sfx('levelUp'); this.ui.toast(`${m.name} grew to Lv. ${m.level}!`, { icon: SPECIES[m.id].icon, kind: 'level' }); if (this.ally?.mon === m) levelUpFx(this.vfx, this.ally.pos); }); }
    }
  }
  onEnemyFainted(b) {
    if (this.battle !== b) return; const e = b.enemy; if (this.story && this.adv.onFoeDown(b)) return; this.battlesWon++;
    if (this.story) { if (!b.big) this.awardEncounter(e); }
    else if (!this.demo) this.giveExp((40 + e.mon.level * 12) * (e.legend ? 3 : e.wild2 ? 1.3 : 1), this.ally?.mon);
    if (b.boss) return this.bossDefeated(b);
    if (b.alpha) return this.x.alphaDefeated(b);
    const drop = rand(); let k = drop < 0.5 ? 'poke' : drop < 0.75 ? 'great' : drop < 0.92 ? 'potion' : 'ultra'; let n = k === 'poke' ? 3 : 1; if (e.wild2 && rand() < 0.6) [k, n] = this.x.loot(e); if (k === 'revive' && this.nuz) k = 'hyper'; this.inv[k] = (this.inv[k] || 0) + n;
    this.ui.toast(`Found ${n > 1 ? n + ' × ' : ''}${itemName(k)}`, { icon: itemIcon(k), kind: 'info' });
    this.ally?.once('cheer'); this.audio.jingle('victory');
    this.endBattle('win'); if (this.story) { this.adv.onWin(e); this.save(); }
    this.vfx.fx(0.8, t => { e.actor.u.uFade.value = 1 - t; }, { end: () => this.removeCreature(e) });
  }
  endBattle(why) {
    const b = this.battle; if (!b) return; b.end(); this.battle = null; this.cam.lock = false; this.ui.setBattle(null); this.ui.setBoss(null); this.ui.setLowHp(false);
    const e = b.enemy; this.ui3.setFight(null);
    if (this.nuz) { for (const m of this.party) if (m.hp <= 0) this.nuz.fell(m, b); if (!this.party.length) this.after(0.1, () => { if (this.mode === 'play' && !this.party.length) this.defeat(); }); }
    if (this.story && this.adv.x4) this.adv.saga.battleEnd(b, why);
    if (b.alpha) this.x.onBattleEnd(b, why);
    else if (e.trainer && this.story) { this.adv.onBattleEnd(b, why); if (why === 'flee' && this.canFight()) this.ui.say('You forfeited the match.', 1.5); }
    else if (why === 'flee' && e.alive) { e.mon.hp = e.mon.maxHp; e.state = 'idle'; if (e.sp.boss) { e.state = 'perch'; e.actor.setGlow(0x30ff90, 0.55); } else { e.calm(); e.graceT = 8; e.actor.stopOnce(); e.hop = 0; } if (!b.boss) this.ui.say('Got away safely!', 1.5); }
    if (b.boss) { this.bossMoodTarget = 0; this.lastBossT = Math.round(b.t); }
    if (this.ally) { this.ally.state = 'idle'; this.ally.busy = 0; this.ally.hop = 0; this.ally.actor.stopOnce(); }
    this.musicHold = why === 'win' ? 3 : 0.5; this.save();
  }
  defeat() {
    const b = this.battle; if (this.nuz) for (const m of this.party) if (m.hp <= 0) this.nuz.fell(m, b); if (b) { this.endBattle('flee'); }
    this.adv.onDefeat();
    if (this.nuz?.wiped()) return;
    this.mode = 'dead'; this.recall(true); document.exitPointerLock?.(); this.audio.music(null);
    this.ui.showEnd('defeat', { caught: this.caughtCount, time: this.playTime }, async () => {
      await this.ui.fade(1, 400); this.healAll(); this.player.clearMount(); const rp = (this.story && this.adv.restPoint()) || this.x.respawnPoint();
      if (rp) this.player.place(rp[0], rp[1], Math.PI); else this.player.place(L.camp.x + 2, L.camp.z - 8, Math.PI); this.snapCam = true; this.mode = 'play'; this.adv.safe = [this.player.pos.x, this.player.pos.z]; this.inv.poke = Math.max(this.inv.poke, 10); this.sendOut(true); this.ui.fade(0, 500); this.lockPointer();
    });
  }

  // ------------------------------------------------------------ boss
  startBoss() {
    const b = this.boss; if (!b || this.battle || this.cine) return;
    if (!this.canFight()) { this.ui.toast('Heal your team before challenging Rayquaza', { kind: 'warn' }); return; }
    const P = this.player; if (P.mount) P.dismount(); this.recall(true); this.ui.clearTransient(); this.dex.rayquaza ||= { seen: true, caught: false, count: 0 };
    b.state = 'intro'; this.bossMoodTarget = 1; this.audio.music(null, { fade: 1 });
    const from = b.pos.clone(); const dirIn = V(P.pos.x - L.summit.x, 0, P.pos.z - L.summit.z).normalize();
    const land = L.summit.clone().addScaledVector(dirIn, -14);
    this.cine = { t: 0, dur: 6.5, update: (t, dt) => {
      const k = easeOut(t / 3.4); const ang = (1 - k) * 3.0;
      const off = V().subVectors(land, L.summit).applyAxisAngle(V(0, 1, 0), ang).multiplyScalar(1 + (1 - k) * 1.5);
      const nx = L.summit.x + off.x, nz = L.summit.z + off.z; const face = Math.atan2(P.pos.x - nx, P.pos.z - nz);
      if (t < 3.0 && Math.hypot(nx - b.pos.x, nz - b.pos.z) > 0.01) { const mv = Math.atan2(nx - b.pos.x, nz - b.pos.z); b.yaw = t < 0.1 ? mv : dampAngle(b.yaw, k > 0.8 ? face : mv, 6, dt); b.play('run', 0.3); }
      b.pos.x = nx; b.pos.z = nz; b.alt = lerp(26, 2, k) + (L.summit.y - groundY(nx, nz));
      if (t >= 3.0) b.yaw = dampAngle(b.yaw, face, 6, dt);
      if (t > 3.3 && !this.cine.roared) { this.cine.roared = true; b.play('battle', 0.3); b.once('roar', { dur: 2.8 }); this.audio.sfx('bossRoar'); this.audio.cry('rayquaza', { rate: 0.85 }); this.ui.bossIntro('Rayquaza', 'Sovereign of the Skyreach Summit'); this.shake(1); this.vfx.ringFx(land, 'ascent', 45, 1.4, 2); this.vfx.ringFx(land, 'ascent', 30, 1.0, 2, 0.3); this.vfx.shockwave(b.center, 1.5); this.vfx.flashScreen(0.5, 0xc0ffd8); this.world.sky.flash = 2; this.audio.music('boss', { fade: 0.5 }); }
      if (t > 3.3 && t < 5.5) this.shake(0.35);
      b.sync(dt);
      // camera: low behind player, then push toward boss
      const side = V(-dirIn.z, 0, dirIn.x); const c = this.cam;
      const u = easeInOut(t / 6.5);
      if (t < 3.2) { // chase the descending dragon
        const w = t / 3.2; const cp = L.summit.clone().addScaledVector(dirIn, 44).addScaledVector(side, lerp(-14, 10, w)); cp.y = L.summit.y + lerp(16, 5, easeInOut(w));
        c.override = { pos: cp, look: V(b.pos.x, b.pos.y + 9, b.pos.z), fov: 62, cut: t < 0.1, k: 10 };
      } else { const w = easeOut((t - 3.2) / 3.3); const cp = land.clone().addScaledVector(dirIn, lerp(46, 40, w)).addScaledVector(side, lerp(8, -4, w)); cp.y = L.summit.y + lerp(3.5, 5, w);
        c.override = { pos: cp, look: V(b.pos.x, b.pos.y + 8, b.pos.z), fov: 62, cut: !this.cine.cut2, k: 8 }; this.cine.cut2 = true; }
    }, intro: true, end: () => { this.cam.override = null; this.ui.setLetterbox(false); if (!this.demo) this.ui.showHud(true); this.cam.yaw = Math.atan2(dirIn.x, dirIn.z); this.snapCam = true; this.startBattle(b); } };
    this.ui.setLetterbox(true); this.ui.showHud(false); this.resetHud();
  }
  onBossPhase(ph) {
    this.ui.say(ph === 2 ? 'Rayquaza is gathering the storm!' : 'Rayquaza is enraged! The sky is tearing apart!', 2.5);
    this.audio.sfx('bossRoar'); this.shake(0.8); this.world.sky.flash = 2; this.vfx.ringFx(groundP(this.boss.pos), 'ascent', 40, 1.2, 2); this.vfx.shockwave(this.boss.center, 1.2);
    this.boss.actor.setGlow(ph === 3 ? 0xffb030 : 0x30ffc0, ph === 3 ? 0.9 : 0.7);
    if (ph === 3 && !this.demo) { this.inv.ultra += 3; this.ui.toast('Rayquaza is weakening! You found 3 Ultra Balls. Catch it or finish it!', { icon: BALLS.ultra.icon, kind: 'info' }); }
  }
  bossDefeated(b) {
    const e = b.enemy; this.bossDone = true; this.props.beaconOff = true;
    this.vfx.pillar(groundP(e.pos), 'ascent', 7, 200, 2.5, 0.8); this.vfx.flashScreen(0.6, 0xffffff);
    this.endBattle('win'); this.audio.jingle('victory');
    // Rayquaza yields and joins
    const mon = makeMon('rayquaza', this.adv.bossLevel('rayquaza') ? Math.min(e.mon.level, 50) : 40); const got = this.story ? this.adv.onBoss('rayquaza', mon, b) : mon; if (got) this.addMon(mon);
    this.vfx.fx(1.5, t => { e.actor.u.uFade.value = 1 - t; }, { end: () => { this.removeCreature(e); this.boss = null; } });
    this.victory(got);
  }
  victory(mon) {
    this.save(); if (this.demo) return this.demo.onVictory?.();
    if (this.story) { if (mon) this.after(1.5, () => this.ui.catchBanner(mon, true)); return; }
    this.after(1.5, () => { this.ui.catchBanner(mon, true); });
    this.after(5, () => { this.mode = 'dead'; document.exitPointerLock?.(); this.ui.showEnd('victory', { caught: this.caughtCount, time: this.playTime }, () => { this.mode = 'play'; this.lockPointer(); this.healAll(); }); });
  }

  // ------------------------------------------------------------ catching
  ballMul(c, kind = this.ballSel) { const B = BALLS[kind]; return B.mul * (B.bonus ? B.bonus(c, this) : 1); }
  catchChance(c, kind = this.ballSel) {
    if (c.noCatch) return 0;
    if (this.nuz && !this.nuz.can(c)) return 0;
    if (c.sp.boss || c.alpha) { const f = c.mon.hp / c.mon.maxHp; return this.battle?.big && f < 0.35 ? (kind === 'master' ? 1 : clamp(0.25 + (0.35 - f) * 2.2 * this.ballMul(c, kind) * 0.6, 0, 0.95)) : 0; }
    if (kind === 'master') return 1;
    const P = this.player;
    let approach = 1;
    if (c.state !== 'battle' && c.state !== 'sleep') {
      if (!c.aware) approach = P.hidden ? 2.6 : P.crouch ? 2 : 1.2;
      else if (c.state === 'flee' || c.state === 'chase') approach = 0.6;
      if (Math.sin(c.yaw) * (P.pos.x - c.pos.x) + Math.cos(c.yaw) * (P.pos.z - c.pos.z) < 0) approach *= 1.15;
    }
    const rate = c.sp.rate * (c.captureScale ?? 1);
    return captureProbability(c.mon, rate, this.ballMul(c, kind), c.state === 'sleep' ? 'sleep' : c.status, approach);
  }
  buildArc() {
    const n = 40; this.arcN = n; const g = new THREE.SphereGeometry(0.035, 6, 4);
    this.arc = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 2.2, 1.2), transparent: true, opacity: 0.9, depthWrite: false }), n); this.arc.frustumCulled = false; this.arc.visible = false; this.arc.renderOrder = 30; this.world.fxScene.add(this.arc);
    this.arcEnd = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.62, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.6), transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.arcEnd.visible = false; this.world.fxScene.add(this.arcEnd);
  }
  aimPoint(out) {
    if (this.aimTarget) return this.aimTarget.centerV(out);
    if (this.target && (this.player.aiming || this.battle || this.assist)) return this.target.centerV(out);
    const cam = this.world.camera; cam.getWorldDirection(_b);
    // march along view ray
    for (let d = 4; d < 45; d += 1) { out.copy(cam.position).addScaledVector(_b, d); if (out.y < groundY(out.x, out.z)) return out; }
    const P = this.player.pos; _b.y = 0; _b.normalize(); out.copy(P).addScaledVector(_b, 22); out.y = groundY(out.x, out.z); return out;
  }
  solveArc(from, to) { const d = Math.hypot(to.x - from.x, to.z - from.z); const T = clamp(0.3 + d / 38, 0.4, 1.0); const g = 20; const v = V((to.x - from.x) / T, (to.y - from.y) / T + 0.5 * g * T, (to.z - from.z) / T); return { v, T, g }; }
  updateArc() {
    const P = this.player; const show = P.aiming && P.lockT <= 0 && !this.hideArc && !this.cam.inCap && !this.captures.length && !this.balls.some(b => b.tgt); this.arc.visible = this.arcEnd.visible = show; if (!show) return;
    const from = P.handPos(V()); const to = this.aimPoint(V()); const { v, T, g } = this.solveArc(from, to); const m = new THREE.Matrix4();
    const locked = !!(this.aimTarget || this.target);
    for (let i = 0; i < this.arcN; i++) { const t = ((i + (this.time * 8) % 1) / this.arcN) * T; const s = 0.6 + (i / this.arcN) * 0.9; m.makeScale(s, s, s).setPosition(from.x + v.x * t, from.y + v.y * t - 0.5 * g * t * t, from.z + v.z * t); this.arc.setMatrixAt(i, m); }
    this.arc.instanceMatrix.needsUpdate = true; this.arc.material.color.setRGB(...(locked ? [3, 1.6, 0.4] : [1.6, 1.8, 2.0]));
    this.arcEnd.position.set(to.x, locked ? to.y : groundY(to.x, to.z) + 0.1, to.z); if (locked) { this.arcEnd.lookAt(this.world.camera.position); this.arcEnd.rotateX(Math.PI / 2); } else this.arcEnd.rotation.set(0, 0, 0);
    this.arcEnd.scale.setScalar((locked ? 1.1 + (this.aimTarget || this.target).radius * 0.6 : 1) + Math.sin(this.time * 8) * 0.08);
  }
  tryThrow(forceTarget) {
    const P = this.player; if (P.lockT > 0 || this.cine || this.throwing || P.mountFly || this.held) return;
    if (this.battle?.enemy.noCatch) { this.ui.say(this.battle.enemy.noCatchMsg || 'You can’t catch another trainer’s Pokémon!', 1.8); return; }
    if (this.captures.length && this.battle) return;
    if (!(this.inv[this.ballSel] > 0)) { const k = Object.keys(BALLS).find(k => this.inv[k] > 0); if (!k) { this.ui.toast('Out of Poké Balls! Rest at Base Camp to restock.', { kind: 'warn' }); return; } this.setBall(k); }
    const tgt = forceTarget || this.aimTarget || this.target;
    if (tgt?.noCatch || this.battle?.enemy.noCatch) { this.ui.say('You can’t catch another trainer’s Pokémon!', 1.8); return; }
    if (tgt && this.nuz && (!this.battle || tgt === this.battle.enemy) && !this.nuz.meet(tgt, false)) return;
    if ((tgt?.sp.boss || tgt?.alpha) && this.catchChance(tgt) <= 0 && !this.forceCatch) { this.ui.say(`${tgt.sp.name} is too strong! Weaken it below a third of its HP first.`, 2); return; }
    if (tgt && this.battle && tgt !== this.battle.enemy) return;
    const kind = this.ballSel; this.inv[kind]--; this.throwing = true;
    const dest = tgt ? tgt.centerV() : this.aimPoint(V());
    P.faceYaw = Math.atan2(dest.x - P.pos.x, dest.z - P.pos.z); P.yaw = P.faceYaw; this.throwFace = 0.6;
    const chance = tgt ? this.catchChance(tgt) : 0; const sneak = tgt && !tgt.aware && tgt.state !== 'battle';
    P.throwAnim(() => {
      this.throwing = false;
      const from = P.handPos(V()); if (from.distanceTo(P.pos) > 4) from.copy(P.pos).y += 1.6;
      if (tgt?.alive) tgt.centerV(dest);
      const { v, T, g } = this.solveArc(from, dest); const mesh = makeBall(kind, 0.17); mesh.position.copy(from); this.world.scene.add(mesh);
      this.audio.sfx('throw');
      const b = { mesh, vel: v, g, t: 0, T, kind, tgt, dest, from: from.clone(), chance, sneak }; this.balls.push(b);
      b.trail = this.vfx.trail(o => o.copy(mesh.position), ({ great: 'water', ultra: 'gold', dusk: 'grass', net: 'ice', quick: 'electric', master: 'psychic' })[kind] || 'red', T + 0.4, 0.12, 1.6);
    });
  }
  updateBalls(dt) {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i]; b.t += dt; const p = b.mesh.position;
      if (b.tgt && b.tgt.alive && b.tgt.state !== 'caught' && !b.dropped) {
        // guided along a true parabola that tracks the target
        b.tgt.centerV(b.dest); const t = Math.min(1, b.t / b.T); p.lerpVectors(b.from, b.dest, t); p.y += 0.5 * b.g * b.T * b.T * t * (1 - t);
        if (t >= 1) { this.balls.splice(i, 1); this.beginCapture(b); continue; }
      } else {
        b.vel.y -= b.g * dt; p.addScaledVector(b.vel, dt);
        let hitC = null; if (!b.dropped) for (const c of this.creatures) if (c.state !== 'caught' && !c.sp.boss && !c.alpha && !c.noCatch && c.mon.hp > 0 && (!this.nuz || this.nuz.can(c)) && c.center.distanceTo(p) < c.radius + 0.6) { hitC = c; break; }
        if (hitC && (!this.battle || this.battle.enemy === hitC)) { b.tgt = hitC; b.chance = this.catchChance(hitC, b.kind); b.sneak = !hitC.aware; this.balls.splice(i, 1); this.beginCapture(b); continue; }
        const gy = Math.max(this.groundAt(p.x, p.z), 0);
        if (p.y < gy + 0.17) { p.y = gy + 0.17; if (!b.dropped) { b.dropped = true; b.t = 0; this.audio.sfx('ballDrop', { volume: 0.6 }); if (getHeight(p.x, p.z) < 0) splashFx(this.vfx, p, 0.5); if (!this.demo) this.refund(b); } b.vel.y *= -0.4; b.vel.x *= 0.6; b.vel.z *= 0.6; }
        if ((b.dropped && b.t > 1.2) || b.t > 4) { if (!this.demo) this.refund(b); b.mesh.removeFromParent(); this.balls.splice(i, 1); continue; }
      }
      b.mesh.rotation.x += dt * 18;
    }
    for (let i = this.captures.length - 1; i >= 0; i--) if (this.updateCapture(this.captures[i], dt)) this.captures.splice(i, 1);
  }
  // Balls that hit nothing come back.
  refund(b) { if (b.back || !b.kind) return; b.back = true; this.inv[b.kind] = (this.inv[b.kind] || 0) + 1; if (!this.flags.refund) { this.flags.refund = 1; this.ui.toast('Missed! Your ball came back to you.', { kind: 'info', icon: BALLS[b.kind].icon }); } }
  beginCapture(b) {
    const c = b.tgt; if (c.mon.hp <= 0 || c.noCatch || (this.nuz && !this.nuz.meet(c))) { if (!this.demo) this.refund(b); b.mesh.removeFromParent(); return; }
    const success = this.forceCatch ?? rand() < b.chance;
    const shakes = success ? 3 : clamp(Math.floor(b.chance * 4 + rand() * 1.5), 0, 2);
    const cap = { c, mesh: b.mesh, t: 0, stage: 'hit', success, shakes, n: 0, kind: b.kind, prev: c.state, start: b.mesh.position.clone(), vy: 0, sneak: b.sneak };
    const away = V(this.player.pos.x - c.pos.x, 0, this.player.pos.z - c.pos.z).normalize();
    cap.hover = c.centerV().addScaledVector(away, c.radius + 0.5); cap.hover.y = Math.max(c.pos.y + Math.min(c.height, 3) + 0.8, groundY(c.pos.x, c.pos.z) + 1.8);
    if (c.alpha) { cap.hover.copy(this.player.pos).addScaledVector(away, -6); cap.hover.y = c.alpha.y + 3; cap.mesh.scale.setScalar(1.5); cap.base = 1.5; }
    if (c.sp.boss) { cap.hover.copy(this.player.pos).addScaledVector(away, -7); cap.hover.y = L.summit.y + 3; cap.mesh.scale.setScalar(1.5); cap.base = 1.5; }
    c.state = 'caught'; c.lunge = null; c.beaming = false; c.leap = null; c.actor.body.rotation.set(0, 0, 0); c.busy = 0;
    if (this.battle) { this.battle.cleanup(); this.battle.queue = null; }
    this.audio.sfx('hit', { volume: 0.5 }); this.audio.sfx('ballOpen'); this.hitstop(0.06);
    this.vfx.impact(cap.start, 'red', 0.6);
    c.actor.u.uFlashC.value.setRGB(3, 0.5, 0.4); c.actor.holdFlash = true;
    this.captures.push(cap); this.lastCapture = cap;
    if (b.sneak && !this.demo && c.sp.behavior !== 'sleep') this.popup(c, 'Surprise!', 'dodge');
  }
  updateCapture(k, dt) {
    k.t += dt; const m = k.mesh, c = k.c, A = c.actor;
    const gy = Math.max(this.groundAt(m.position.x, m.position.z), 0) + 0.17 * m.scale.x;
    switch (k.stage) {
      case 'hit': {
        const t = Math.min(1, k.t / 0.35); m.position.lerpVectors(k.start, k.hover, easeOut(t)); m.position.y += Math.sin(t * Math.PI) * 0.6; m.userData.open(t); m.lookAt(c.center); A.u.uFlashA.value = t;
        if (t >= 1) { k.stage = 'absorb'; k.t = 0; absorbFx(this.vfx, c.centerV(), k.hover, 0.5); this.audio.sfx('absorb'); k.c0 = c.pos.clone(); }
        break;
      }
      case 'absorb': {
        const t = Math.min(1, k.t / 0.5); const s = Math.max(0.01, 1 - t * t); A.body.scale.setScalar(s); A.root.position.lerpVectors(k.c0, _a.copy(k.hover).setY(k.hover.y - c.height * 0.5 * s), t * t); A.blob.visible = false; A.u.uFlashA.value = 1;
        if (t >= 1) { A.root.visible = false; k.stage = 'close'; k.t = 0; m.rotation.set(0, Math.atan2(this.world.camera.position.x - m.position.x, this.world.camera.position.z - m.position.z), 0); this.vfx.glow(m.position, 'normal', 1.5, 0.2); }
        break;
      }
      case 'close': m.userData.open(Math.max(0, 1 - k.t / 0.12)); if (k.t > 0.4) { k.stage = 'drop'; k.t = 0; k.vy = 0; k.bounced = 0; } break;
      case 'drop':
        k.vy -= 25 * dt; m.position.y += k.vy * dt;
        if (m.position.y <= gy) { m.position.y = gy; if (k.bounced < 2) { this.audio.sfx('ballDrop', { volume: 0.7 - k.bounced * 0.3 }); if (gy < 0.5 && getHeight(m.position.x, m.position.z) < 0) splashFx(this.vfx, m.position, 0.4); else this.vfx.smoke(_a.copy(m.position).setY(gy - 0.1), 3, { size: 0.5, speed: 1, a: 0.3, life: 0.5 }); k.vy = k.bounced ? 2 : 4.5; k.bounced++; } else { k.stage = 'wait'; k.t = 0; m.userData.light(2); } }
        break;
      case 'wait': if (k.t > (this.fastCatch ? 0.3 : 0.5)) { if (k.n >= k.shakes) { k.stage = k.success ? 'click' : 'break'; k.t = 0; } else { k.stage = 'wobble'; k.t = 0; k.n++; this.audio.sfx('wobble'); } } break;
      case 'wobble': {
        const t = k.t / 0.55; const a = t < 1 ? Math.sin(t * Math.PI * 3) * 0.6 * (1 - t) : 0; m.userData.body.rotation.z = a; m.userData.body.position.x = -a * 0.12; m.userData.light(t < 1 ? 4 : 1.5);
        if (t >= 1) { m.userData.body.rotation.z = 0; m.userData.body.position.x = 0; k.stage = 'wait'; k.t = 0.1; }
        break;
      }
      case 'click':
        if (!k.done) { k.done = true; m.userData.light(0); this.audio.sfx('click'); this.audio.sfx('caught'); caughtFx(this.vfx, m.position); m.scale.multiplyScalar(1.25); k.s0 = m.scale.x; this.onCaught(c, k); }
        m.scale.setScalar(k.s0 * (1 - 0.2 * Math.min(1, k.t * 5)));
        if (k.t > 2.2) { m.removeFromParent(); return true; }
        break;
      case 'break': {
        m.userData.open(1); this.audio.sfx('breakout'); this.audio.sfx('ballOpen');
        c.pos.copy(k.c0); if (!c.sp.boss && !c.alpha) { c.pos.x = m.position.x; c.pos.z = m.position.z; c.hop = 0; c.alt = 0; c.flying = false; }
        A.root.visible = true; A.blob.visible = !c.sp.water && !c.sp.boss; c.sync(0); sendOutFx(this.vfx, c.pos, 0.8);
        this.vfx.fx(0.35, t => { A.body.scale.setScalar(Math.max(0.01, easeBack(t))); A.u.uFlashA.value = 1 - t; }, { end: () => { A.holdFlash = false; A.body.scale.setScalar(1); } });
        m.removeFromParent(); this.audio.cry(c.id);
        this.ui.say(['Oh no! The Pokémon broke free!', 'Aww! It appeared to be caught!', 'Aargh! Almost had it!'][k.n] , 1.8);
        if (this.battle?.enemy === c) { c.state = 'battle'; c.busy = 0.8; this.battle.aiT = 1; }
        else { c.state = 'idle'; c.aware = true; c.alert = 1; c.yaw = Math.atan2(this.player.pos.x - c.pos.x, this.player.pos.z - c.pos.z);
          if (c.sp.temper === 'shy' && rand() < 0.5) c.setState('flee', 4); else if (this.canFight() && !this.battle) { c.setState('held'); this.after(0.5, () => { if (c.alive && c.state === 'held') { c.state = 'idle'; if (!this.battle && this.mode === 'play') this.startBattle(c, true); } }); } else c.calm(); }
        return true;
      }
    }
    return false;
  }
  addMon(mon) {
    const isNew = !this.dex[mon.id]?.caught; const d = this.dex[mon.id] ||= { seen: true, caught: false, count: 0 }; d.seen = d.caught = true; d.count++;
    mon.hp = Math.max(mon.hp, Math.ceil(mon.maxHp * 0.5)); this.nuz?.joined(mon);
    if (this.party.length < 6) this.party.push(mon); else { this.box.push(mon); this.ui.toast(`${mon.name} was sent to the Box`, { icon: SPECIES[mon.id].icon }); }
    return isNew;
  }
  onCaught(c, k) {
    const inB = this.battle?.enemy === c; const b = this.battle;
    const mon = c.sp.boss ? makeMon('rayquaza', this.adv.bossLevel('rayquaza') ? Math.min(c.mon.level, 50) : 40) : c.alpha ? this.x.alphaMon(c) : c.mon;
    this.removeCreature(c);
    if (this.story && (c.sp.boss || c.alpha)) {
      if (c.alpha?.final) delete this.x.s.alphas[c.id];
      const got = this.adv.onBoss(c.id, mon, b); const fresh = got ? this.addMon(mon) : false; if (got) this.x.onCaught(c, mon);
      this.audio.jingle('caught'); this.flags.caughtAny = 1;
      if (c.sp.boss) { this.boss = null; this.bossDone = true; this.props.beaconOff = true; if (inB) this.endBattle('win'); this.victory(got); return; }
      if (got) this.after(0.5, () => this.ui.catchBanner(mon, fresh));
      if (inB) { this.battlesWon++; this.after(1.0, () => { if (this.battle === b) this.endBattle('caught'); }); }
      this.save(); return;
    }
    if (this.story) this.awardEncounter(c, 2.6);
    else if (!this.demo) this.giveExp(30 + c.mon.level * 10, this.ally?.mon || this.party[this.lead], 2.6);
    this.nuz?.caught(c, mon);
    const isNew = this.addMon(mon); this.x.onCaught(c, mon);
    this.audio.jingle('caught');
    if (c.sp.boss) { this.boss = null; this.bossDone = true; this.props.beaconOff = true; if (inB) this.endBattle('win'); this.victory(mon); return; }
    this.after(0.5, () => { this.ui.catchBanner(mon, isNew); if (!this.player.mount && this.player.speedNow < 1) { this.player.gesture('happy'); } });
    if (inB) { this.battlesWon++; this.after(1.0, () => { if (this.battle === b) this.endBattle('caught'); }); }
    this.flags.caughtAny = 1; if (this.story) this.adv.onCaught(c); this.save();
  }

  // ------------------------------------------------------------ interaction
  interact() {
    const P = this.player;
    if (this.story) { const it = this.adv.interactable(); if (it) return it.fn();
      if (this.nearCamp()) { const cp = this.x.nearCamp(); this.x.s.camp = cp ? cp.id : null; this.adv.s.rest = cp ? cp.id : 'base'; this.adv.heal(null); this.ui.say('Your Pokémon were fully healed!', 2.2); return; } }
    if (this.nearCamp()) { const cp = this.x.nearCamp(); this.x.s.camp = cp ? cp.id : null; if (cp) { this.inv.ultra = Math.max(this.inv.ultra || 0, 3); this.inv.revive = Math.max(this.inv.revive || 0, 1); } this.healAll(); this.inv.poke = Math.max(this.inv.poke, 15); this.inv.great = Math.max(this.inv.great, 5); this.inv.potion = Math.max(this.inv.potion, 5); this.audio.sfx('heal'); healFx(this.vfx, P.pos); if (this.ally) healFx(this.vfx, this.ally.pos); this.ui.say('Your Pokémon were fully healed and your bag restocked!', 2.2); this.save(); return; }
    if (this.battle) return;
    P.toggleMount();
  }
  nearCamp() { return !this.battle && !!this.x.nearCamp() || !this.battle && Math.hypot(this.player.pos.x - this.props.healSpot.x, this.player.pos.z - this.props.healSpot.z) < 4.5; }

  // ------------------------------------------------------------ per-frame
  findTarget() {
    if (this.aimTarget) return this.aimTarget;
    if (this.battle) return this.battle.enemy.state === 'caught' || this.battle.enemy.mon.hp <= 0 ? null : this.battle.enemy;
    if (this.player.mountFly) return null;
    const cam = this.world.camera; cam.getWorldDirection(_b); let best = null, bs = 1e9; const P = this.player;
    for (const c of this.creatures) {
      if (c.state === 'caught' || c.sp.boss || c.alpha || c.mon.hp <= 0 || !c.actor.root.visible) continue;
      const d = c.distTo(P.pos); if (d > (c.flying ? 70 : 42)) continue;
      if (this.story && this.adv.locked(c.pos.x, c.pos.z)) continue;
      _a.subVectors(c.center, cam.position); const along = _a.dot(_b); if (along < 0) continue;
      const perp = _a.addScaledVector(_b, -along).length(); const ang = perp / along;
      const lim = (P.aiming ? 0.16 : 0.3) + c.radius / along;
      if (ang > lim) continue; const s = ang * 40 + d * 0.15; if (s < bs) { bs = s; best = c; }
    }
    return best;
  }

  frame(rdt) {
    this.fps = lerp(this.fps || 60, 1 / Math.max(rdt, 1e-3), 0.05);
    if (this.mode === 'play' && !this.ui.isOpen && this.playTime > 3 && !this.params.has('fixedres')) this.world.adapt(rdt);
    let dt = rdt;
    if ((this.ui.isOpen || this.ui3.blocking) && this.mode === 'play') { this.world.render(); return; }
    if (this.stopT > 0) { this.stopT -= rdt; dt *= 0.05; }
    if (this.slowT > 0) { this.slowT -= rdt; dt *= this.slowS; }
    this.step(dt, rdt);
    this.world.render();
  }
  step(dt, rdt = dt) {
    this.time += dt; const W = this.world, P = this.player;
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if (!t) continue; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }
    this.demo?.update(dt, rdt);

    if (this.mode === 'play') {
      this.playTime += dt;
      if (this.story && !this.noSave && !this.battle && !this.cine && !this.captures.length && !this.adv.busy && this.playTime - (this.lastCheckpoint || 0) >= 15) {
        this.lastCheckpoint = this.playTime;
        this.save();
      }
      if (!this.demo) {
        const K = this.keys; const I = P.input;
        I.x = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0); I.y = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0); I.sprint = !!(K.ShiftLeft || K.ShiftRight); I.world = false; I.up = (K.Space ? 1 : 0) - (K.KeyC || K.ControlLeft ? 1 : 0);
        if (K.ArrowLeft) this.mouse.dx -= 500 * rdt; if (K.ArrowRight) this.mouse.dx += 500 * rdt;
        this.pad?.apply(I, rdt); this.bot?.apply(I, dt);
        P.aiming = (this.mouse.r || this.keyAim) && !this.cine && !P.mountFly;
        if (this.cine) { I.x = I.y = 0; }
        if (this.held && !this.battle) { I.x = I.y = I.up = 0; P.aiming = false; }
      }
      this.throwFace = (this.throwFace || 0) - dt;
      if (P.aiming && !this.demo) P.faceYaw = this.cam.yaw + Math.PI; else if (this.talkFace != null) P.faceYaw = this.talkFace; else if (this.throwFace <= 0 && !(this.demo && P.holdFace)) P.faceYaw = null;
      if (!this.battle) P.hp = Math.min(100, P.hp + dt * 5);
    }
    P.update(dt, this.cam.yaw);

    if (this.cine) { const c = this.cine; c.t += dt; c.update(c.t, dt); if (c.t >= c.dur) { this.cine = null; c.end?.(); } }
    if (this.battle) this.battle.update(dt); else this.updateAlly(dt);

    // creatures
    const camP = W.camera.position; this.tick = (this.tick || 0) + 1;
    let maxAlert = 0;
    const fr = this.frustum ||= new THREE.Frustum(); fr.setFromProjectionMatrix((this.frM ||= new THREE.Matrix4()).multiplyMatrices(W.camera.projectionMatrix, W.camera.matrixWorldInverse)); const sph = this.frS ||= new THREE.Sphere();
    for (let i = 0; i < this.creatures.length; i++) {
      const c = this.creatures[i]; const d = c.pos.distanceTo(camP);
      if (c.sp.boss) { this.updateBossIdle(c, dt); if (c.state !== 'caught' || c.actor.root.visible) { c.actor.root.visible = d < 900 || c.state !== 'perch'; if (c.state === 'caught') c.actor.root.visible = true; c.actor.update(dt); } continue; }
      if (c.alpha) { if (c.state !== 'caught') c.actor.root.visible = d < 400; if (c.actor.root.visible) c.actor.update(dt); continue; }
      const vis = d < (c.flying ? 400 : 170) * (c.state === 'battle' ? 1 : Math.max(0.75, W.lodScale || 1));
      if (c.state !== 'caught') c.actor.root.visible = vis;
      if (!vis) continue;
      if (c.state !== 'battle' && c.state !== 'caught' && c.mon.hp > 0) { if (c.script) c.script(c, dt); else c.updateWild(dt); }
      if (c.alert > maxAlert && !c.aware && c.state !== 'sleep') maxAlert = c.alert;
      // off-screen creatures skip drawing and animate at a trickle
      sph.center.copy(c.pos); sph.center.y += c.height * 0.5; sph.radius = Math.max(c.height, c.radius * 2) * 1.5 + 4;
      const seen = d < 25 || this.demo || c.script || c.state === 'battle' || c.state === 'caught' || fr.intersectsSphere(sph);
      if (!seen) c.actor.root.visible = false;
      if (!seen) { if ((this.tick + i) % 8 === 0) c.actor.update(dt * 8); }
      else if (d < 70 || (this.tick + i) % 3 === 0) c.actor.update(d < 70 ? dt : dt * 3);
      const sh = d < 60 * (W.lodScale || 1); if (sh !== c._sh) { c._sh = sh; c.actor.setShadow(sh); }
      if (this.mode === 'play' && d < 26 && !this.dex[c.id] && !this.hideSee && this.time - (this.lastSee || -9) > 2.5) { this.lastSee = this.time; this.see(c.id); }
    }
    this.ally?.actor.update(dt);
    this.updateBalls(dt); this.x.update(dt); this.adv.update(dt); this.growth.update(dt);

    // respawns & night
    this.slowTick = (this.slowTick || 0) - dt;
    if (this.slowTick <= 0 && this.slots) { this.slowTick = 1; for (const sl of this.slots) if (!sl.c) { sl.t -= 1; if (sl.t <= 0 && !SPECIES[sl.id].night && (sl.wait || Math.hypot(sl.x - P.pos.x, sl.z - P.pos.z) > (this.story ? 50 : 80)) && !this.demo) this.fillSlot(sl); } if (!this.demo) this.refreshNight(); }

    // pickups
    for (let i = (this.pickups?.length || 0) - 1; i >= 0; i--) { const p = this.pickups[i]; const d = p.mesh.position.distanceTo(P.pos); p.mesh.visible = d < 120; if (!p.mesh.visible) continue;
      p.mesh.rotation.y += dt * 2; p.mesh.position.y = p.base + Math.sin(this.time * 3 + i) * 0.12;
      if (rand() < dt * 6) this.vfx.P(this.vfx.add, p.mesh.position, { ox: rr(-0.4, 0.4), oy: rr(-0.3, 0.5), oz: rr(-0.4, 0.4), vy: 0.6, c0: pal('gold')[2], c1: pal('gold')[1], k: 3, s0: 0.35, s1: 0, life: 0.7, spr: SPR.star });
      if (d < 2.2 && this.mode === 'play') { const n = p.n || (p.kind === 'poke' ? 5 : p.kind === 'potion' ? 2 : 3); this.inv[p.kind] = (this.inv[p.kind] || 0) + n; this.audio.sfx('levelUp', { volume: 0.5 }); this.ui.toast(`Picked up ${n} × ${itemName(p.kind)}`, { icon: itemIcon(p.kind) }); this.vfx.burst(p.mesh.position, 'gold', 20, { speed: 5, spr: SPR.star, stretch: 0 }); p.mesh.removeFromParent(); this.pickups.splice(i, 1); } }

    // boss trigger & mood
    if (this.story && this.boss && this.boss.state !== 'perch' && this.boss.state !== 'caught' && this.boss.mon.hp > 0 && !this.cine && this.battle?.enemy !== this.boss && !this.captures.length) { this.boss.state = 'perch'; this.boss.mon.hp = this.boss.mon.maxHp; }
    if (this.mode === 'play' && !this.demo && this.boss && this.boss.state === 'perch' && !this.battle && !this.cine && this.inArena(P.pos, -6) && (!this.story || (this.adv.bossReady('rayquaza') && !this.adv.s.done && !this.held))) this.startBoss();
    W.sky.mood = damp(W.sky.mood, this.bossMoodTarget || 0, 0.8, dt); this.props.bossAmt = W.sky.mood;

    this.updateCamera(dt, rdt);
    // world follow
    const fwd = W.camera.getWorldDirection(_b); fwd.y = 0; fwd.normalize();
    const aerial = W.camera.position.y - groundY(camP.x, camP.z) > 25;
    const range = this.shadowRange || (aerial ? 160 : this.battle?.boss ? 80 : 60); W.sky.setShadowRange(range);
    W.focus.copy(camP).addScaledVector(fwd, range * 0.6); W.focus.y = aerial ? groundY(W.focus.x, W.focus.z) : (this.cam.override ? groundY(W.focus.x, W.focus.z) : P.pos.y);
    if (aerial) { W.camera.getWorldDirection(_a); const t = _a.y < -0.05 ? Math.min(300, (camP.y - W.focus.y) / -_a.y) : 150; W.focus.copy(camP).addScaledVector(_a, t); }
    U.uPlayer.value.copy(P.pos); U.uPush.value[0].set(P.pos.x, P.pos.y, P.pos.z, P.mount ? 2.2 : 1.0);
    let pi = 1; if (this.ally) U.uPush.value[pi++].set(this.ally.pos.x, this.ally.pos.y, this.ally.pos.z, this.ally.radius + 0.4);
    const near = this.battle?.enemy || this.target; if (near) U.uPush.value[pi++].set(near.pos.x, near.pos.y, near.pos.z, near.radius + 1);
    const capN = this.captures[0]; if (capN) U.uPush.value[pi++].set(capN.mesh.position.x, capN.mesh.position.y, capN.mesh.position.z, 2.8);
    for (const c of this.creatures) { if (pi >= 8) break; if (c !== near && c.actor.root.visible && !c.sp.water && !c.flying && Math.abs(c.pos.x - camP.x) < 45 && Math.abs(c.pos.z - camP.z) < 45) U.uPush.value[pi++].set(c.pos.x, c.pos.y, c.pos.z, c.radius + 0.7); }
    for (; pi < 8; pi++) U.uPush.value[pi].w = 0;

    // campfire
    if (camP.distanceTo(this.props.fire) < 90) { const f = this.props.fire; for (let i = 0; i < 2; i++) if (rand() < dt * 40) this.vfx.P(this.vfx.add, f, { ox: rr(-0.3, 0.3), oy: 0.3, oz: rr(-0.3, 0.3), vy: rr(1.2, 2.4), vx: rr(-0.2, 0.2), c0: pal('fire')[2], c1: pal('fire')[0], k: 2.5, k1: 1, s0: 0.7, s1: 0.15, life: rr(0.4, 0.7), spr: SPR.flame, rot: 0 });
      if (rand() < dt * 5) this.vfx.smoke(_a.copy(f).setY(f.y + 1.5), 1, { color: 0x777777, size: 1.5, speed: 0.4, up: 2, life: 3, a: 0.18 }); }

    W.update(dt); this.props.update(dt, camP); W.post.fx.sat = 1.2 - W.sky.w.dark * 0.3; this.ambient.ground = 1 - smooth(8, 16, camP.y - groundY(camP.x, camP.z)); this.ambient.update(W.sky, W.forestAmt, foothillMask(camP.x, camP.z), W.bw);
    this.vfx.update(dt);
    // post fx decay
    const fx = W.post.fx; this.flashA = damp(this.flashA || 0, 0, 6, rdt); fx.flash = this.flashA < 0.01 ? 0 : this.flashA;
    this.aberr = damp(this.aberr || 0, 0, 8, rdt); fx.aberr = this.aberr < 0.02 ? 0 : this.aberr;
    this.impactT = (this.impactT || 0) - rdt; fx.impact = this.impactT > 0 ? 0.85 : 0;
    fx.radial = damp(fx.radial, P.mount && P.speedNow > 19 && !this.cam.override ? 0.12 : 0, 4, rdt); if (fx.radial < 0.01) fx.radial = 0;

    if (this.mode === 'play') { this.target = this.findTarget(); this.updateArc(); this.updateHud(maxAlert); this.updateAudio(rdt); }
    else { this.arc.visible = this.arcEnd.visible = false; }
  }
  updateBossIdle(b, dt) {
    if (b.state !== 'perch') return;
    b.orbit += dt * 0.25; const R = 38; const x = L.summit.x + Math.cos(b.orbit) * R, z = L.summit.z + Math.sin(b.orbit) * R;
    b.yaw = Math.atan2(x - b.pos.x, z - b.pos.z) ; if (Math.hypot(x - b.pos.x, z - b.pos.z) > 20) { b.pos.x = damp(b.pos.x, x, 1, dt); b.pos.z = damp(b.pos.z, z, 1, dt); } else { b.pos.x = x; b.pos.z = z; }
    b.alt = damp(b.alt, 45 + Math.sin(b.orbit * 2) * 8 + (L.summit.y - groundY(b.pos.x, b.pos.z)), 1, dt); b.play('walk', 0.5); b.sync(dt);
    if (rand() < 0.3 && b.pos.distanceTo(this.world.camera.position) < 300) this.vfx.P(this.vfx.add, b.center, { ox: rr(-4, 4), oy: rr(-4, 4), oz: rr(-4, 4), c0: pal('ascent')[2], c1: pal('ascent')[1], k: 3, s0: 1.5, s1: 0, life: 1.5 });
  }

  updateCamera(dt, rdt) {
    const C = this.cam, cam = this.world.camera, P = this.player;
    let fovT = 55;
    if (this.mode === 'title') {
      this.titleT += dt; const a = 0.6 + this.titleT * 0.02;
      cam.position.set(60 + Math.sin(a) * 230, 75 + Math.sin(this.titleT * 0.1) * 6, 120 + Math.cos(a) * 200); cam.position.y = Math.max(cam.position.y, getHeight(cam.position.x, cam.position.z) + 30);
      cam.lookAt(20, 70, -200); C.fov = 55;
    } else if (C.override) {
      const o = C.override;
      if (o.cut || o.snap || !C.wasOverride) { C.cur.copy(o.pos); C.look.copy(o.look); C.fov = o.fov || 55; }
      else { const k = 1 - Math.exp(-(o.k || 6) * rdt); C.cur.lerp(o.pos, k); C.look.lerp(o.look, 1 - Math.exp(-(o.k || 6) * 1.5 * rdt)); C.fov = damp(C.fov, o.fov || 55, o.k || 6, rdt); }
      o.cut = false; cam.position.copy(C.cur); const gy = groundY(cam.position.x, cam.position.z) + 0.4; if (cam.position.y < gy) cam.position.y = gy; cam.lookAt(C.look);
      if (o.roll) cam.rotateZ(o.roll);
    } else {
      const sens = 0.0024 * this.settings.sensitivity * (P.aiming ? 0.6 : 1);
      C.yaw -= this.mouse.dx * sens; C.pitch = clamp(C.pitch + this.mouse.dy * sens, -0.5, 1.3);
      if (Math.abs(this.mouse.dx) + Math.abs(this.mouse.dy) > 0) C.manualT = 1.5; C.manualT = (C.manualT || 0) - rdt;
      this.mouse.dx = this.mouse.dy = 0;
      const B = this.battle; let dist = 5.2 * (C.zoom || 1), side = 0.5, h = 1.6;
      const pivot = _a.set(P.pos.x, P.pos.y + h, P.pos.z);
      if (P.mount) { dist = (P.mountFly ? 12 : P.mountWater ? 10 : 8.5) * (C.zoom || 1); pivot.y += P.mountWater ? 1.0 : P.mountFly ? 1.6 : 1.3; side = 0; if (P.speedNow > 17) fovT = P.mountFly ? (P.speedNow > 28 ? 72 : 62) : 66; }
      if (P.crouch) { pivot.y -= 0.45; dist *= 0.85; }
      if (B && !B.over || B && this.cine) {
        const e = B.enemy; const boss = B.big;
        dist = B.boss || B.alpha?.final ? 10 : boss ? 9 : 6.2 + Math.min(3, e.height * 0.8) + (this.ally && !this.ally.sp.base ? Math.max(0, this.ally.height - 1.8) : 0); side = boss ? 1.5 : 1.9; pivot.y += boss ? 1.5 : 0.5;
        if (C.lock && e.alive) {
          const want = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z) + (boss ? 0.12 : 0.38);
          if (C.manualT <= 0 || this.demo) C.yaw = dampAngle(C.yaw, want + (C.lockOff || 0) * 0, 3.5, rdt);
          const dd = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
          if (C.manualT <= 0) C.pitch = damp(C.pitch, boss ? 0.1 : 0.2, 2.5, rdt);
        }
        if (boss) fovT = 62;
      }
      if (P.sprinting && !P.mount) fovT = 60;
      if (P.aiming) { dist = P.mount ? 6 : 3.0; side = 0.85; fovT = 46; pivot.y += 0.1; }
      // capture close-up camera
      const cap = this.captures[0];
      const capOn = !!cap && !this.noCapCam && !['hit', 'absorb', 'close'].includes(cap.stage) && !(cap.stage === 'drop' && !cap.bounced) && !(cap.stage === 'click' && cap.t > 1.3) && (cap.camOn || P.speedNow < 4);
      if (cap && capOn) {
        if (!cap.camOn) { cap.camOn = true; const bp = cap.mesh.position; const a0 = Math.atan2(P.pos.x - bp.x, P.pos.z - bp.z) + 0.7; cap.camA = a0; cap.gy = Math.max(this.groundAt(bp.x, bp.z), 0); cap.mesh.rotation.y = a0 + 0.25; C.capBlend = 0; }
        cap.camA += rdt * 0.12; const R = 2.3 * Math.max(1, cap.base || 1) * (cap.stage === 'click' ? 1.3 : 1);
        const bp = cap.mesh.position; const want = V(bp.x + Math.sin(cap.camA) * R, cap.gy + 0.75 * cap.mesh.scale.x, bp.z + Math.cos(cap.camA) * R); want.y = Math.max(want.y, groundY(want.x, want.z) + 0.5);
        const lk = V(bp.x, Math.max(cap.gy + 0.3, lerp(cap.gy + 0.3, bp.y, 0.6)), bp.z);
        if (C.capBlend === 0) { C.cur.copy(want); C.look.copy(lk); C.capBlend = 1; } else { C.cur.lerp(want, 1 - Math.exp(-5 * rdt)); C.look.lerp(lk, 1 - Math.exp(-8 * rdt)); }
        C.fov = 45; C.inCap = true; this.mouse.dx = this.mouse.dy = 0;
        if (Math.hypot(P.input.x, P.input.y) > 0.1 && cap.camT > 0.8 && !this.demo) { cap.camSkip = true; }
        cap.camT = (cap.camT || 0) + rdt;
        if (!cap.camSkip) { cam.position.copy(C.cur); cam.lookAt(C.look); this.finishCam(rdt); return; }
      }
      if (C.inCap) { C.inCap = false; this.snapCam = true; }
      if (this.snapCam || C.wasOverride || !C.pivot) { C.pivot = pivot.clone(); C.dist = dist; C.side = side; this.snapCam = false; C.capW = 0; }
      C.pivot.x = damp(C.pivot.x, pivot.x, 20, rdt); C.pivot.z = damp(C.pivot.z, pivot.z, 20, rdt); C.pivot.y = damp(C.pivot.y, pivot.y, 10, rdt);
      C.dist = damp(C.dist, dist, 6, rdt); C.side = damp(C.side, side, 6, rdt); C.fov = damp(C.fov, fovT, 5, rdt);
      const cp = Math.cos(C.pitch); const back = _b.set(Math.sin(C.yaw) * cp, Math.sin(C.pitch), Math.cos(C.yaw) * cp);
      const right = V(Math.cos(C.yaw), 0, -Math.sin(C.yaw));
      const look = C.pivot.clone().addScaledVector(right, C.side);
      let d = C.dist; // keep above ground
      for (let i = 1; i <= 8; i++) { const s = d * i / 8; const x = look.x + back.x * s, y = look.y + back.y * s, z = look.z + back.z * s; if (y < groundY(x, z) + 0.35) { d = Math.max(1.2, s - d / 8); break; } }
      if (B?.alpha) { const A = B.alpha; for (let i = 0; i < 12 && d > 3; i++) { if (Math.hypot(look.x + back.x * d - A.x, look.z + back.z * d - A.z) < (A.final ? 44 : 19)) break; d -= 0.8; } }
      C.cur.copy(look).addScaledVector(back, d); C.cur.y = Math.max(C.cur.y, groundY(C.cur.x, C.cur.z) + 0.35);
      C.look.copy(look).addScaledVector(back, -10);
      C.lift = damp(C.lift || 0, (B?.boss || B?.alpha?.final) && !B.over && C.lock && !P.aiming ? 3.2 : B?.alpha && !B.over && C.lock && !P.aiming ? 1.4 : 0, 3, rdt); C.look.y += C.lift;
      cam.position.copy(C.cur); cam.lookAt(C.look);
    }
    this.finishCam(rdt);
  }
  finishCam(rdt) {
    const C = this.cam, cam = this.world.camera;
    C.wasOverride = !!C.override;
    if (C.shake > 0.001) { const s = C.shake * C.shake * 0.5; const t = this.time * 40 + performance.now() * 0.01; cam.rotateX(Math.sin(t * 1.1) * s * 0.05); cam.rotateY(Math.sin(t * 1.3 + 2) * s * 0.05); cam.rotateZ(Math.sin(t * 0.9 + 4) * s * 0.04); C.shake = Math.max(0, C.shake - rdt * 1.8); }
    if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  objective() {
    if (this.story) return this.adv.objective();
    const n = this.caughtCount; const tr = this.x.tracked(); if (tr) return tr;
    if (this.bossDone && this.x.on) { const left = this.x.alphas.filter(a => !this.x.s.alphas[a.id]); if (left.length) return `Overcome the frontier alphas (${5 - left.length}/5)`; }
    if (this.bossDone) return n < DEX_ORDER.length ? `Complete the Pokédex (${n}/${DEX_ORDER.length})` : 'Pokédex complete! You are a true Pokémon Master.';
    if (n < 2) return 'Catch a wild Pokémon in Sunmeadow Plains';
    if (n < 4) return `Build your team: catch ${4 - n} more species`;
    if (!this.dex.gengar?.caught && n < 6 && this.world.sky.isNight) return 'Seek out Gengar in Whisperwood while night lasts';
    if (n < 6) return `Build a full team (${n}/6 species caught)`;
    const top = Math.max(...this.party.map(p => p.level));
    if (top < 25) return `Train your team to Lv. 25 in the Ember Foothills (now ${top})`;
    return 'Climb Skyreach Summit and face Rayquaza';
  }
  updateHud(alert) {
    const u = this.ui, P = this.player, B = this.battle; if (this.cine) return;
    u.setParty(this.party, this.lead, this.ally ? this.party.indexOf(this.ally.mon) : -1);
    u.setBalls(this.inv, this.ballSel);
    const t = this.target;
    if (t && !(this.demo?.hideTarget) && !this.cam.inCap) {
      const s = this.toScreen(_a.set(t.pos.x, t.pos.y + t.height + 0.4, t.pos.z));
      const big = t.sp.boss || t.alpha; if (s.vis && (!big || P.aiming)) u.setTarget({ id: t.id, name: t.mon.name, level: t.mon.level, types: t.mon.types, hp: t.mon.hp, maxHp: t.mon.maxHp, x: s.x, y: s.y, state: t.state === 'sleep' ? 'sleep' : t.state === 'battle' ? 'battle' : t.state === 'chase' || (t.aware && t.sp.temper === 'bold') ? 'hostile' : t.aware || t.alert > 0.4 ? 'alert' : 'idle', catchChance: (P.aiming || B) && !t.noCatch && (!this.nuz || this.nuz.can(t)) ? this.catchChance(t) : null, caught: !!this.dex[t.id]?.caught, inRange: true, alpha: !!t.sp.boss || !!t.alpha });
      else u.setTarget(null);
    } else u.setTarget(null);
    u.setReticle(P.aiming && !this.cam.inCap ? (t ? 'lock' : 'aim') : null);
    const sp4 = this.adv.saga.piece; u.setStealth(sp4?.alert !== undefined ? { hidden: !!sp4.hide, alert: sp4.alert } : !B && (P.crouch || alert > 0.05) ? { hidden: P.hidden, alert } : null);
    let prompt = null;
    const it = this.story && !B && !this.captures.length ? this.adv.interactable() : null;
    if (it) prompt = it.label;
    else if (!this.demo && !B && !this.captures.length) { if (this.nearCamp()) prompt = 'Rest & heal'; else if (P.mountFly) prompt = P.landing ? 'Cancel landing' : null; else if (!P.mount && P.canMountWater()) prompt = 'Ride ' + SPECIES[this.x.mountFor('water') || 'lapras'].name; else if (P.mountWater && getHeight(P.pos.x + Math.sin(P.yaw) * 6, P.pos.z + Math.cos(P.yaw) * 6) > -0.5) prompt = 'Go ashore'; else if (!P.mount && this.playTime < 40 && this.playTime > 12 && !this.flags.rode && !this.story) prompt = 'Ride ' + SPECIES[this.x.mountFor('land') || 'arcanine'].name; }
    if (P.mount) this.flags.rode = 1;
    u.setPrompt(prompt, 'E');
    if (B && this.ally) { const a = this.ally; u.setBattle({ ally: a.mon, enemy: B.enemy.mon, enemyAlpha: B.big, allyStatus: a.status, enemyStatus: B.enemy.status, cooldowns: a.mon.moves.map((id, i) => clamp(a.cds[i] / MOVES[id].cd)), inRange: a.mon.moves.map(id => B.inRange(a, B.enemy, MOVES[id])), dodge: clamp((a.dodgeCd || 0) / 0.9), roll: this.splitDodge ? clamp((P.dodgeCd || 0) / 0.7) : null }); u.setLowHp(a.mon.hp / a.mon.maxHp < 0.25 || P.hp < 40); }
    else if (!B || !this.ally) { if (this._hadB) { u.setBattle(null); u.setLowHp(false); } }
    this._hadB = !!(B && this.ally);
    if (B?.cx) { const cx = B.cx; if (this.ally && (cx.hudFor !== this.ally || cx.hudFoe !== B.enemy || (this.tick % 30) === 0)) { cx.hudFor = this.ally; cx.hudFoe = B.enemy; cx.mate = cx.partner(); cx.comboName = cx.mate ? comboOf(this.ally.mon, cx.mate).name : ''; if (cx.mate && this.bond >= 1 && !this.flags.teamTip) { this.flags.teamTip = 1; u.toast(this.fmt('Team-up ready! Press {K@battle} to call in a partner.'), { kind: 'level', label: 'Team-Up', icon: SPECIES[cx.mate.id].icon }); } }
      const T = cx.trainer; this.ui3.setFight({ bond: cx.mate && this.ally ? this.bond || 0 : null, mate: cx.mate?.id, combo: cx.comboName, trainer: T?.name, team: T ? T.team.map(m => m.hp > 0) : null, style: B.big ? '' : `${cx.style.name} · ${cx.style.desc}`, mech: !B.over && cx.mech?.hint, counter: cx.counterT > 0 && !B.over, extra: cx.extra?.() }); }
    if (this.story) { this.adv.hud(); if ((this.tick % 20) === 1 || u._deep !== true) u.setHintMode(true, (this.x.mountFor('land') ? '' : 'E') + (this.x.mountFor('fly') ? '' : 'V')); } else if (u._deep !== !!this.deep) u.setHintMode(!!this.deep, '');
    if (B?.alpha) u.setBoss({ name: B.enemy.sp.name, title: (B.alpha.final || B.alpha.x4 ? '' : 'Alpha · ') + B.alpha.title, hp: B.enemy.mon.hp, maxHp: B.enemy.mon.maxHp, phase: B.phase });
    if (B?.boss) u.setBoss({ name: 'Rayquaza', title: 'Alpha · Sovereign of the Sky', hp: B.enemy.mon.hp, maxHp: B.enemy.mon.maxHp, phase: B.phase });
    const [zn, zs] = zoneAt(P.pos.x, P.pos.z);
    if (zn !== this.zone) { this.zoneT = (this.zoneT || 0) + 1 / 60; if (this.zoneT > 0.6 || !this.zone) { this.zone = zn; this.zoneT = 0; if (!B && !this.demo && !(this.story && (this.playTime < 3 || this.cine || !this.ui3.chapter.hidden))) u.zoneBanner(zn, zs); } } else this.zoneT = 0;
    const mk = (p, kind) => ({ angle: Math.atan2(-(p.x - P.pos.x), -(p.z - P.pos.z)), kind, dist: Math.round(Math.hypot(p.x - P.pos.x, p.z - P.pos.z)) });
    const markers = []; const goal = this.story ? this.adv.guide() : null; if (goal) markers.push(mk(goal, 'goal')); if (!this.bossDone && !this.story) markers.push(mk(L.summit, 'boss')); markers.push(mk(L.camp, 'camp'), mk(L.lake, 'lake')); if (this.x.on) { this.mkT = (this.mkT || 0) - 1; if (this.mkT <= 0 || !this.xmk) { this.mkT = 6; this.xmk = this.x.markers(mk); } markers.push(...this.xmk); }
    u.setPlayer({ stamina: P.stamina, mount: P.mountKind, mountMode: P.mountFly ? 'fly' : P.mountWater ? 'lapras' : P.mount ? 'arcanine' : null, time: this.world.sky.time, weather: this.world.sky.weather, zone: this.zone, objective: this.demo?.objective || this.objective(), dexCaught: this.caughtCount, dexTotal: DEX_ORDER.length, heading: this.cam.yaw, markers });
  }
  updateAudio(dt) {
    this.musicHold = (this.musicHold || 0) - dt; const sky = this.world.sky;
    if (!this.battle && !this.cine && this.musicHold <= 0 && !this.demo?.musicLock) { if (this.story) this.audio.music(this.adv.musicFor(), { fade: 2.5 }); else this.audio.music(sky.isNight ? 'night' : 'explore', { fade: 1.5 }); }
    const n = U.uNight.value, alt = smooth(60, 150, this.player.pos.y);
    this.audio.ambience({ wind: clamp(0.25 + (sky.w.wind - 1) * 0.4 + alt * 0.5), birds: (1 - n) * (1 - sky.w.rain) * (1 - alt) * 0.8, crickets: n * (1 - sky.w.rain) * 0.8, rain: sky.w.rain });
  }
}
function groundP(p) { return V(p.x, groundY(p.x, p.z), p.z); }
