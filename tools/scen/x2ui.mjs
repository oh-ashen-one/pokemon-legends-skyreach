// Expansion menus: search, filters, scrolling, Box, items, journal, mounts and fast travel.
export const query = '?play=1';
let fails = 0;
const check = (n, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n} ${info !== '' ? JSON.stringify(info) : ''}`); if (!ok) fails++; };
export default async ({ ev, shot, adv, page }) => {
  await page.waitForTimeout(900);
  await ev(async () => { dbg.freeze(); dbg.noWild(); game.manual = true; game.x.enabled = true; game.x.tick = 1e9;
    const ids = dbg.DATA.NEW_IDS; ids.slice(0, 60).forEach((id, i) => game.addMon(dbg.DATA.makeMon(id, 15 + (i % 30), i % 13 === 5))); ids.slice(60, 75).forEach(id => game.dex[id] = { seen: true, caught: false, count: 0 });
    Object.assign(game.inv, { dusk: 5, net: 4, master: 1, hyper: 3, revive: 2, candy: 2, shard: 4 }); game.party[1].hp = 0; game.party[2].hp = 10; game.x.s.found.harbor = 1; game.x.s.found.lodge = 1; game.ui.clearTransient(); await dbg.loadAll(game.party.map(m => m.id)); });
  await adv(0.2);
  const n = s => page.locator(s).count();
  const scrollable = s => ev(s => { const e = document.querySelector(s); e.scrollTop = 200; const ok = e.scrollTop > 0; e.scrollTop = 0; return ok; }, s);
  const search = async q => { await page.fill('input[data-f=q]', q); await page.waitForTimeout(50); };

  // party
  await page.keyboard.press('Tab'); await page.waitForTimeout(600); await shot('u1_party');
  check('party box strip scrolls', await scrollable('.pk-box'));
  await page.keyboard.press('Slash'); await page.keyboard.type('raichu'); await page.waitForTimeout(100);
  check('typing in search keeps menu open and filters', await ev('game.ui.isOpen && game.ui._tab') === 'party' && await n('.pk-cards .pk-card') === 1, await n('.pk-cards .pk-card'));
  await page.keyboard.press('Escape'); check('Esc leaves search only', await ev('game.ui.isOpen'));
  await search(''); await page.selectOption('select[data-f=type]', 'electric');
  check('party type filter', await ev(() => [...document.querySelectorAll('.pk-cards [data-nav], .pk-box [data-nav]')].every(e => { const [g, i] = e.dataset.nav.split(':'); return (g === 'p' ? game.party : game.box)[i].types.includes('electric'); })) && await n('.pk-box .pk-bcell') > 0);
  await shot('u2_party_filter', 300); await page.click('[data-clear]');
  await page.click('[data-nav="p:1"]'); await page.click('[data-nav="act:use-revive"]'); check('revive from party', await ev('game.party[1].hp > 0 && game.inv.revive === 1'));
  await page.click('[data-nav="p:2"]'); await page.click('[data-nav="act:use-hyper"]'); check('hyper potion', await ev('game.party[2].hp === game.party[2].maxHp'));
  const lv = await ev('game.party[2].level'); await page.click('[data-nav="act:use-candy"]'); check('rare candy', await ev('game.party[2].level') === lv + 1);
  await page.click('[data-nav="act:deposit"]'); check('deposit to box', await ev('game.party.length') === 5);

  // box
  await page.click('[data-tab=box]'); await page.waitForTimeout(500); await shot('u3_box');
  const total = await ev('game.box.length'); check('box lists all', await n('.pk-box .pk-bcell') === total, total);
  check('box scrolls', await scrollable('.pk-box'));
  await page.selectOption('select[data-f=flag]', 'shiny'); check('shiny filter', await n('.pk-box .pk-bcell') === await ev('game.box.filter(m => m.shiny).length'));
  await page.click('.pk-box .pk-bcell'); await shot('u4_box_shiny', 400); await page.click('[data-clear]');
  await page.selectOption('select[data-f=sort]', 'lv'); check('sort by level', await ev(() => { const l = [...document.querySelectorAll('.pk-box [data-nav]')].map(e => game.box[e.dataset.nav.split(':')[1]].level); return l.every((v, i) => !i || v <= l[i - 1]); }));
  const nm = await ev('game.box[10].id'); await search(await ev('dbg.DATA.SPECIES[game.box[10].id].name')); await page.click('.pk-box .pk-bcell'); await page.click('[data-nav="act:withdraw"]');
  check('withdraw from box', await ev('game.party[5]?.id') === nm);
  await search(''); const first = await ev(() => game.box[document.querySelector('.pk-box [data-nav]').dataset.nav.split(':')[1]].uid);
  await page.click('.pk-box .pk-bcell'); await page.click('.pk-strip [data-nav="p:3"]'); check('swap from box tab', await ev('game.party[3].uid') === first);

  // dex
  await page.click('[data-tab=dex]'); await page.waitForTimeout(500);
  // Updated for the campaign: 40 species were added to the original 115.
  check('dex has 155 entries', await n('.pk-dcell') === 155); check('dex scrolls', await scrollable('.pk-dgrid')); await shot('u5_dex');
  await search('giratina'); check('dex search', await n('.pk-dcell') === 1); await shot('u6_dex_search', 300); await search('');
  await page.selectOption('select[data-f=reg]', 'snow'); const snow = await n('.pk-dcell'); check('dex region filter', snow >= 8 && snow < 30, snow); // ceiling raised from 20: pre-evolutions now live in the snow too
  await page.selectOption('select[data-f=rar]', 'l'); check('dex rarity filter', await n('.pk-dcell') === 2);
  await page.click('[data-clear]'); await page.selectOption('select[data-f=st]', 'caught'); check('dex caught filter', await n('.pk-dcell') === await ev('game.caughtCount'));
  await page.click('[data-clear]'); await page.selectOption('select[data-f=time]', 'n'); await page.selectOption('select[data-f=type]', 'ghost'); await shot('u7_dex_filter', 300); await page.click('[data-clear]');
  await ev(() => { game.ui._focus('d:110'); }); check('keyboard focus scrolls into view', await ev(() => document.querySelector('.pk-dgrid').scrollTop > 500));

  // bag
  await page.click('[data-tab=bag]'); await page.waitForTimeout(400); check('bag shows new items', await n('.pk-item') === 13, await n('.pk-item')); await shot('u8_bag');
  // journal
  await page.click('[data-tab=journal]'); await page.waitForTimeout(400); await shot('u9_journal');
  await page.click('[data-nav="q:falls"]'); check('track objective', (await ev('game.objective()')).includes('Waterfalls'));
  await page.click('[data-nav="mt:luxray"]'); check('choose mount', await ev('game.x.mountFor("land")') === 'luxray');
  await page.click('[data-tab=help]'); await shot('u10_help', 400);
  // map
  await page.click('[data-tab=map]'); await page.waitForTimeout(400); await page.click('.pk-poirow:has-text("Sunspire Harbor")'); await shot('u11_map', 300);
  await page.click('[data-nav=travel]'); await page.waitForFunction(() => !game.ui.isOpen && game.player.pos.z > 400, null, { timeout: 15000 }).catch(() => {});
  check('fast travel', await ev('game.player.pos.z > 400 && !game.ui.isOpen'));
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); if (fails) process.exitCode = 1;
};
