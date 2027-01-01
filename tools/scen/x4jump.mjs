// Every new ?jump= link, the new soundtrack, and the new look.
import { suite, setup4, driver } from '../x4lib.mjs';
export const query = '?jump=lugia&lock=0';
export default async (ctx) => {
  const { ev, shot, page } = ctx; const { check, done } = suite(); await page.waitForFunction('window.jumped'); await setup4(ctx); await driver(ev);
  check('a new jump link opens the expanded campaign', await ev(() => game.x4on && game.adv.step.id === 'lugia'));
  const bad = await ev(async () => { const bad = []; for (const k of Object.keys(dbg.SAGA.JUMPS4)) { try { await game.x.jump(k); await T.run(1); const J = dbg.SAGA.JUMPS4[k], t = game.adv.step;
      if (J.inter && t?.key !== J.inter + '.' + J.i && !game.adv.busy) bad.push(k + ':' + t?.key); if (J.post && t?.q !== dbg.STORY4.POST[J.post[0]]) bad.push(k + ':' + t?.key); if (J.tale && !game.adv.saga.tracked()) bad.push(k); if (!Number.isFinite(game.player.pos.y)) bad.push(k + ':nan'); } catch (e) { bad.push(k + ':' + e.message); } } return bad; });
  check('every new jump link works', !bad.length, bad);
  check('classic jump links still open the classic game', await ev(async () => { await game.x.jump('village'); const a = !game.x4on && dbg.DATA.DEX_ORDER.length === 155; await game.x.jump('snow'); return a && !game.story; }));
  const M = await ev(async () => { const ac = new OfflineAudioContext(1, 8000, 8000), bad = []; for (const [k, [a, b]] of Object.entries(dbg.MUSIC4.loops)) { const buf = await ac.decodeAudioData(await (await fetch(`assets/audio/music4/${k}.mp3`)).arrayBuffer()); if (!(b > a && b <= buf.duration + 0.1) || !game.audio.hasMusic(k)) bad.push(k); } return { n: Object.keys(dbg.MUSIC4.loops).length, bad }; });
  check('the new soundtrack decodes and loops', M.n >= 20 && !M.bad.length, M);
  check('new music plays in game', await ev(async () => { await game.x.jump('hideout'); game.audio.unlock(); await T.run(1); for (let i = 0; i < 50 && !game.audio._track; i++) await new Promise(r => setTimeout(r, 100)); return game.audio.track === 'cult' && [...game.audio._bufs.keys()].some(k => k.startsWith('music4/')); }));
  check('the interface fonts load', await ev(async () => { await document.fonts.load('800 20px "PK Nunito"'); return [...document.fonts].some(f => f.family.includes('PK Nunito') && f.status === 'loaded'); }));
  check('no script errors', await ev(() => !T.errs.length), await ev(() => T.errs.slice(0, 3)));
  done();
};
