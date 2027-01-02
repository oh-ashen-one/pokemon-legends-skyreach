// Rooms for co-op. On patch.gg these are patch's own rooms. Elsewhere the same interface runs
// between tabs of one browser over a BroadcastChannel, so co-op can be tried and tested offline.

const err = (code, message) => Object.assign(new Error(message), { code });
const wait = ms => new Promise(r => setTimeout(r, ms));
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join('');
const CH = 'skyreach-rooms';

export function patchRooms() {
  const p = typeof window !== 'undefined' && window.patch;
  if (!p?.rooms) return null;
  try { if (p.has && !p.has('rooms')) return null; } catch { return null; }
  return p.rooms;
}

class LocalRoom {
  constructor(net, code, o) {
    this.net = net; this.code = code; this.max = o.max || 4; this.listed = !!o.listed; this.data = o.data ?? null; this.status = 'connected';
    this.me = { id: net.id, name: o.name || net.name, handle: null }; this.players = []; this.host = null; this.L = {}; this.seen = {};
    this.ch = new BroadcastChannel(CH); this.ch.onmessage = e => this.recv(e.data);
    this.bye = () => this.leave(); addEventListener('pagehide', this.bye);
    this.iv = setInterval(() => this.beat(), 1000);
  }
  get isHost() { return this.host === this.me.id; }
  now() { return Date.now(); }
  on(t, f) { (this.L[t] ||= []).push(f); return () => this.off(t, f); }
  off(t, f) { this.L[t] = (this.L[t] || []).filter(x => x !== f); }
  emit(t, ...a) { for (const f of [...(this.L[t] || [])]) f(...a); }
  post(k, o = {}) { if (this.status === 'connected') this.ch.postMessage({ k, code: this.code, from: this.me.id, ...o }); }
  roster() { return { players: this.players.map(p => ({ id: p.id, name: p.name })), host: this.host, max: this.max, listed: this.listed, data: this.data }; }
  setRoster(r) {
    const was = this.players, host = this.host; this.max = r.max; this.listed = r.listed; this.host = r.host;
    this.players = r.players.map(p => ({ ...p, handle: null, host: p.id === r.host, connected: true }));
    for (const p of this.players) this.seen[p.id] ||= Date.now();
    if (!was.length) { this.data = r.data; return; }
    for (const p of was) if (!this.players.some(q => q.id === p.id)) this.emit('leave', p);
    for (const p of this.players) if (!was.some(q => q.id === p.id)) this.emit('join', p);
    if (host !== this.host) this.emit('host', this.host);
  }
  sync() { this.post('roster', { r: this.roster() }); }
  drop(id) {
    if (!this.players.some(p => p.id === id)) return;
    const rest = this.players.filter(p => p.id !== id); delete this.seen[id];
    this.setRoster({ ...this.roster(), players: rest, host: this.host === id ? rest[0]?.id : this.host }); if (this.isHost) this.sync();
  }
  beat() {
    this.post('beat'); const now = Date.now();
    for (const p of [...this.players]) if (p.id !== this.me.id && now - this.seen[p.id] > 6000 && (this.isHost || p.id === this.host)) this.drop(p.id);
  }
  recv(m) {
    if (this.status !== 'connected' || m.from === this.me.id) return;
    if (m.k === 'find') { if (this.isHost && this.listed && m.max === this.max && this.players.length < this.max) this.post('found', { to: m.from, n: this.players.length }); return; }
    if (m.code !== this.code || (m.to && m.to !== this.me.id)) return;
    this.seen[m.from] = Date.now();
    if (m.k === 'join') { if (!this.isHost) return; const has = this.players.some(p => p.id === m.from);
      if (!has && this.players.length >= this.max) return this.post('full', { to: m.from });
      const r = this.roster(); if (!has) r.players.push({ id: m.from, name: m.name });
      this.post('welcome', { to: m.from, r }); this.setRoster(r); this.sync(); }
    else if (m.k === 'welcome') { if (this.pending) { this.setRoster(m.r); this.pending(); this.pending = null; } }
    else if (m.k === 'full') { this.fail?.(err('room_full', 'That room is full.')); }
    else if (this.pending) return;
    else if (m.k === 'roster') { if (m.r.players.some(p => p.id === this.me.id)) this.setRoster(m.r); else this.end('lost', 'Lost the connection to the room.'); }
    else if (m.k === 'msg') this.emit('message', m.m, m.from, Date.now());
    else if (m.k === 'stream') this.emit('stream', m.b, m.from);
    else if (m.k === 'data') { this.data = m.d; this.emit('data', m.d); }
    else if (m.k === 'listed') this.listed = m.v;
    else if (m.k === 'leave') this.drop(m.from);
  }
  send(m, o = {}) { const s = JSON.stringify(m); if (s.length > 16384) throw err('too_big', 'Message too big'); this.post('msg', { m: JSON.parse(s), to: o.to }); }
  stream(b) { if (this.status !== 'connected') return false; this.post('stream', { b: new Uint8Array(b) }); return true; }
  setData(d) { if (!this.isHost) throw err('not_host', 'Only the host sets room data'); this.data = d; this.post('data', { d }); }
  setListed(v) { if (!this.isHost) throw err('not_host', 'Only the host lists a room'); this.listed = !!v; this.post('listed', { v: this.listed }); }
  async invite() { const u = new URL(location.href); u.searchParams.set('room', this.code); u.searchParams.delete('name'); const link = u.toString(); let copied = false; try { await navigator.clipboard.writeText(link); copied = true; } catch {} return { link, copied }; }
  end(code, message) { if (this.status === 'closed') return; this.status = 'closed'; clearInterval(this.iv); removeEventListener('pagehide', this.bye); this.ch.close(); if (this.net.room === this) this.net.room = null; this.emit('close', { code, message }); }
  leave() { this.post('leave'); try { sessionStorage.removeItem(CH); } catch {} this.end('left', 'You left the room.'); }
  // Test hook: vanish without a goodbye.
  cut() { this.end('lost', 'Lost the connection to the room.'); }
}

export function localRooms(name) {
  if (typeof BroadcastChannel === 'undefined') return null;
  let id; try { id = sessionStorage.getItem(CH + '-id'); if (!id) sessionStorage.setItem(CH + '-id', id = Math.random().toString(36).slice(2, 10)); } catch { id = Math.random().toString(36).slice(2, 10); }
  const net = { local: true, id, name: name || 'Trainer ' + id.slice(0, 3).toUpperCase(), room: null };
  const keep = r => { net.room = r; try { sessionStorage.setItem(CH, r.code); } catch {} return r; };
  net.create = async (o = {}) => { net.room?.leave(); const r = new LocalRoom(net, newCode(), o); r.setRoster({ players: [r.me], host: id, max: r.max, listed: r.listed, data: r.data }); return keep(r); };
  net.join = async (code, o = {}) => {
    code = String(code || '').trim().toUpperCase(); if (!/^[A-Z0-9]{6}$/.test(code)) throw err('bad_code', 'A room code is 6 letters and digits.');
    net.room?.leave(); const r = new LocalRoom(net, code, o);
    await new Promise((res, rej) => { r.pending = res; r.fail = e => { r.pending = null; r.end('left'); rej(e); }; r.post('join', { name: r.me.name }); setTimeout(() => r.pending && r.fail(err('room_not_found', 'No room with that code.')), 1200); });
    return keep(r);
  };
  net.quickMatch = async (o = {}) => {
    const ch = new BroadcastChannel(CH), found = []; ch.onmessage = e => { if (e.data.k === 'found' && e.data.to === id) found.push(e.data); };
    ch.postMessage({ k: 'find', from: id, max: o.max || 4 }); await wait(250); ch.close();
    for (const f of found.sort((a, b) => b.n - a.n)) { try { return await net.join(f.code, o); } catch {} }
    return net.create({ ...o, listed: true });
  };
  net.launch = () => { try { return sessionStorage.getItem(CH); } catch { return null; } };
  return net;
}
