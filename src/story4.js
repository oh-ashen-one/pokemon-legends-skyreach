// Content for the expanded campaign: the Order of the Falling Star, set pieces, choices and endings.
import { PROF, RIVAL, CHAPTERS } from './story.js';
import EXTRA6 from './extra6.json';
import ROSTER6 from './roster6.json';

export const CULT = 'Order of the Falling Star';
// People introduced in this expansion. `at` is a settlement for those who live there.
export const FOLK = {
  kai: { name: RIVAL, model: 'rival' },
  grunt: { name: 'Order Grunt', model: 'grunt-m' }, gruntf: { name: 'Order Grunt', model: 'grunt-f' },
  rook: { name: 'Grunt Rook', model: 'grunt-m' },
  mara: { name: 'Commander Mara', model: 'cmd-b' }, vorn: { name: 'Commander Vorn', model: 'cmd-c' }, sable: { name: 'Commander Sable', model: 'cmd-a' },
  morwen: { name: 'Commander Morwen', model: 'cmd-d' }, jinx: { name: 'Commander Jinx', model: 'cmd-f' }, pyre: { name: 'Commander Pyre', model: 'cmd-e' },
  solon: { name: 'Hierophant Solon', model: 'hierophant' },
  jenny: { name: 'Officer Jenny', model: 'officer', at: 'base' },
  fuji: { name: 'Elder Fuji', model: 'fuji', at: 'base' },
  guide: { name: 'League Guide', model: 'guide' },
};
const L = (who, text) => ({ who, text });
const call = text => ({ who: 'prof', text: '(Radio) ' + text });
const kai = text => L('kai', text), mon = (id, text) => ({ who: 'mon:' + id, text: `“${text}”` });
const note = (who, text) => ({ who: '#' + who, text });

// ---------------------------------------------------------------- starters
export const STARTERS = [
  ['bulbasaur', 'Steady and sturdy'], ['charmander', 'Fierce and bold'], ['squirtle', 'Tough and reliable'],
  ['chikorita', 'Gentle but tenacious'], ['cyndaquil', 'Shy, with a hidden blaze'], ['totodile', 'Rowdy and fearless'],
  ['rowlet', 'Silent and precise'], ['fennekin', 'Clever and quick'], ['froakie', 'Calm and elusive'],
  ['grookey', 'Upbeat and tireless'], ['scorbunny', 'Always at full sprint'], ['sobble', 'Timid, until it isn’t'],
  ['sprigatito', 'Playful and proud'], ['fuecoco', 'Easygoing powerhouse'], ['quaxly', 'Neat and determined'],
  ['chespin', 'Spiky and stubborn'], ['tepig', 'Hearty and headstrong'], ['oshawott', 'Brave little duelist'],
  ['eevee', 'Endless possibilities'], ['riolu', 'Loyal fighter'], ['dratini', 'A dragon in the making'],
  ...EXTRA6.starters,
];

// ---------------------------------------------------------------- choices
// Each choice leans toward mercy (m) or might (p).
export const CHOICES = {
  rook: { q: 'The grunt drops to his knees. “Please! I only joined because they promised to heal my sister. Let me go?”', opts: [
    { v: 'spare', m: 1, ally: 'rook', t: 'Let Rook go', sub: 'He may remember your kindness', then: [L('rook', 'You… you’re letting me go? I won’t forget this. I swear on the star. No, forget the star. I swear on me.')] },
    { v: 'jail', p: 1, ally: 'jenny', give: { cash: 3000, items: { ultra: 5 } }, t: 'Hand him to Officer Jenny', sub: 'Earn a bounty and the police’s trust', then: [L('rook', 'Of course. Nobody listens to people like us.'), L('jenny', 'Good work, citizen. Here’s the bounty. Call on me whenever the Order shows its face.')] }] },
  heart: { q: 'Mara’s ritual crystal still pulses. You could shatter it, or keep its power for yourself.', opts: [
    { v: 'shatter', m: 1, t: 'Shatter the crystal', sub: 'Return its stolen life to the marsh', then: [L('mara', 'You fool! That was a year of devotion!'), note('The Marsh', 'Green light spills back into the water. Somewhere deep below, Zygarde stirs in gratitude.')] },
    { v: 'keep', p: 1, give: { items: { candy: 2 } }, t: 'Keep the crystal', sub: 'Claim its power: 2 Rare Candy', then: [L('mara', 'Oh? So you feel it too. The star chooses the hungry.'), note('The Crystal', 'Warmth floods your hands. It feels wonderful. That worries you.')] }] },
  kai: { q: 'Kai kicks a stone. “You always get here first. Be honest. Am I just slowing you down?”', opts: [
    { v: 'trust', m: 1, ally: 'kai', t: '“I can’t do this without you.”', sub: 'Kai fights harder at your side', then: [kai('…You mean that? Okay. Okay! Then from now on, we do this together. Partners.')] },
    { v: 'push', p: 1, give: { items: { hyper: 5 } }, t: '“Then get stronger.”', sub: 'Kai trains alone and leaves you supplies', then: [kai('Harsh. But fair. Take these, I won’t need handouts. Next time you see me, try to keep up.')] }] },
  morwen: { q: 'Morwen lowers her hood. “I served the star to speak with my lost son once more. Judge me as you will.”', opts: [
    { v: 'forgive', m: 1, ally: 'morwen', t: 'Forgive Morwen', sub: 'Gain her knowledge of the Order', then: [L('morwen', 'Mercy, from the one I hunted. Then let these old bones serve the living for once.')] },
    { v: 'exile', p: 1, ally: 'sable', t: 'Exile her and take her ledger', sub: 'Use the ledger to turn Commander Sable', then: [L('morwen', 'So be it. The dead are kinder company.'), note('The Ledger', 'Inside you find proof that Solon plans to sacrifice his own commanders. Sable would want to see this.')] }] },
  oath: { q: 'Solon’s voice echoes from the frozen shrine. “Join me, child. Rule beside the star, and no one you love will ever suffer again.”', opts: [
    { v: 'refuse', m: 1, t: 'Refuse the offer', sub: 'Stand with the guardians', then: [L('solon', 'Pity. I had such hopes for you.')] },
    { v: 'listen', p: 1, give: { items: { candy: 2, ultra: 10 } }, t: 'Hear him out', sub: 'Accept a gift from the Order', then: [L('solon', 'A curious mind. Keep this token, and remember who offered you a throne.')] }] },
  fate: { q: 'Eternatus lies broken before you. The heart of the fallen star hangs in the air, waiting.', opts: [
    { v: 'seal', m: 2, t: 'Seal the star with the guardians', sub: 'Return its power to the sky', then: [] },
    { v: 'claim', p: 2, t: 'Claim the star’s power', sub: 'Become its master', then: [] }] },
};
export const ALLIES = {
  rook: { name: 'Rook', perk: 'Weakens the Order: grunts bring one fewer Pokémon', team: ['houndoom', 'absol'] },
  jenny: { name: 'Officer Jenny', perk: 'Supplies 3 Hyper Potions before every raid', team: ['arcanine', 'lucario'] },
  kai: { name: 'Kai', perk: 'Fights 30% harder in double battles', team: [] },
  morwen: { name: 'Morwen', perk: 'Her wards cut damage from Eternatus by 15%', team: ['gengar', 'chandelure'] },
  sable: { name: 'Commander Sable', perk: 'Sabotage: commanders bring one fewer Pokémon', team: ['metagross', 'kingambit'] },
};
export const ENDINGS = {
  dawn: { name: 'Dawnbringer', title: 'A New Dawn', caps: [[0.3, 'The star is laid to rest', ''], [5, 'Those you forgave stand beside you', 'Mercy held where chains could not'], [10.5, 'A new dawn over Skyreach', 'The guardians and their people, together at last']],
    say: [kai('Look at that sky. We actually saved all of it. Even the people who tried to wreck it.'), call('The Order has laid down its banners. Many of them are helping rebuild. That is your doing.'), call('History will call you the Dawnbringer.')], sky: 7.2, glow: 'gold' },
  warden: { name: 'Lone Warden', title: 'The Long Watch', caps: [[0.3, 'The chains hold once more', ''], [5, 'You take up the vigil', 'The Order is broken, and the watch is yours'], [10.5, 'Skyreach sleeps safely', 'Guarded by one unyielding trainer']],
    say: [kai('You did what had to be done. I just hope you let someone share the load someday.'), call('The star is sealed and the Order scattered. Peace, bought with resolve.'), call('From now on they will call you the Warden of Skyreach.')], sky: 17.2, glow: 'azure' },
  crown: { name: 'Starbound Sovereign', title: 'Crown of the Fallen Star', caps: [[0.3, 'The star answers a new master', ''], [5, 'The guardians kneel', 'Power beyond imagining courses through you'], [10.5, 'A crimson crown over Skyreach', 'The Order has found its true sovereign']],
    say: [L('solon', 'Magnificent. I spent my life calling the star, and it was waiting for you.'), kai('This isn’t what we fought for… is it?'), call('The readings are off every scale. Whatever you have become, I pray you remember us.')], sky: 19.5, glow: 'red' },
};

// ---------------------------------------------------------------- step helpers
const talk = (who, at, text, say, o = {}) => ({ k: 'talk', who, at, text, say, ...o });
const radio = (text, say, o = {}) => ({ k: 'call', text, say, ...o });
const fight = (who, at, text, team, lv, say, win, o = {}) => ({ k: 'fight', who, at, text, team, lv, say, win, ...o });
const choose = (id, who, at, text, say = []) => ({ k: 'choose', id, who, at, text, say });
const raid = (site, name, lv, grunts, cmd, o = {}) => ({ k: 'raid', site, name, lv, grunts, cmd, text: `Raid ${name}`, ...o });
const piece = (kind, title, text, o) => ({ k: 'piece', kind, title, text, ...o });
const boss = (id, at, lv, text, o = {}) => ({ k: 'boss4', id, at, lv, text, ...o });
const seek = (text, spots, o = {}) => ({ k: 'seek', text, spots, ...o });
const hunt = (text, at, waves, lv, o = {}) => ({ k: 'hunt', text, at, waves, lv, ...o });

const GRUNT_HI = ['Halt! This ground belongs to the Falling Star!', 'An unbeliever! Seize them!', 'The star hungers, and you look filling!', 'You’ll make a fine offering!', 'Intruder! Sound the— actually, I’ll handle this myself.', 'Kneel before the crimson light!'];
const GRUNT_LOSE = ['The star will avenge me!', 'I should have stayed a fisherman…', 'Commander! Help!', 'This wasn’t in the pamphlet.', 'My devotion… wavers…'];
export { GRUNT_HI, GRUNT_LOSE };

// ---------------------------------------------------------------- main story interludes
// Each plays just before the classic step matching `before` in chapter `ch`.
export const INTERLUDES = [
  { id: 'i1', ch: 0, before: t => t.k === 'talk' && t.who === 'prof' && t.give?.open, title: 'Crimson Robes', steps: [
    radio('Answer the radio', [call('One moment before you return. Officer Jenny spotted strangers in crimson robes near the Moonstone Circle.'), call('They were seen driving that Ursaluna mad on purpose. Please, take a look.')]),
    fight('rook', 'q_valley:3', 'Confront the stranger near the Moonstone Circle', ['houndoom', 'absol'], 13, ['Gah! You weren’t supposed to see the ritual!', 'The Falling Star chose this valley. Stand aside, or be its first offering!'], ['No, no, no. The Hierophant is going to be so mad.'], { grunt: 1 }),
    choose('rook', 'rook', 'q_valley:3', 'Decide Rook’s fate'),
    radio('Report to the Professor', [call('The Order of the Falling Star… I thought that cult died out a century ago.'), call('If they are provoking the guardians, then this storm is no accident. Stay sharp out there.')], { give: { cash: 1000, items: { potion: 3 } } }),
  ] },
  { id: 'i2', ch: 1, before: t => t.mode === 'rift', title: 'Smugglers of the Shore', steps: [
    talk('kai', 'q_coast:5', 'Meet Kai outside the harbor', ['There you are! I found red banners flapping over on the western beach, and one of their couriers just ran past the lighthouse.', 'Some cult is hauling Storm Cores off the wrecks. Bet I can bust them before you do.']),
    piece('chase', 'Thief on the Shore', 'Chase down the Order’s courier', { who: 'gruntf', route: [['shoreE', 0.9, 0], ['shore', 0.72, 0.15]], say: [L('gruntf', 'You’ll never catch the Order’s fastest courier!')], end: [L('gruntf', '*pant* Okay! Okay! The stash is at the Smugglers’ Altar. Just let me breathe.')] }),
    raid('h_coast', 'the Smugglers’ Altar', 17, [['toxapex', 'sharpedo'], ['houndoom', 'crawdaunt|sharpedo']], { who: 'mara', team: ['toxapex', 'malamar', 'greninja'], lv: 19, say: ['So the little hero followed my courier home.', 'I am Mara, Tide of the Order. Every core we gather brings the star closer to waking.', 'Drown in your ignorance!'], win: ['Tch. Keep your beach. The Hierophant has far greater designs.'] }),
  ] },
  { id: 'i3', ch: 2, before: t => t.k === 'trainers', title: 'Venom in the Reeds', steps: [
    radio('Answer the radio', [call('I’m reading a huge drain of life energy in the marsh. The Order must be siphoning Zygarde’s cells.'), { if: 'rook=spare', who: 'rook', text: '(Whispering) Psst. It’s Rook. Their alchemist Vorn is moving a shipment through the northern reeds. Don’t tell anyone I called.' }, { if: 'rook=jail', who: 'jenny', text: '(Radio) Our prisoner talked. Commander Vorn runs an alchemy den in the marsh. My officers are stretched thin, so it’s up to you.' }]),
    piece('stealth', 'Through the Reeds', 'Sneak past the Order’s sentries', { at: 's_swamp', say: [call('Sentries everywhere. Stay out of their sight and slip into the bushes. Take their orders from the supply chest.')], end: [note('Stolen Orders', '“Bleed the guardian dry. When Zygarde falls, the first chain falls with it. — Vorn”')] }),
    raid('h_swamp', 'the Venom Chapel', 23, [['toxicroak', 'ariados|scolipede'], ['muk', 'dragalge']], { who: 'vorn', team: ['toxicroak', 'dragalge', 'gengar'], lv: 25, say: ['You crept through my reeds like a snake. I respect that.', 'But poison is patience, child, and I have waited a hundred years.'], win: ['Impossible… my toxins were perfect…'] }),
    choose('heart', 'mara', 'h_swamp', 'Decide what to do with the ritual crystal', ['Back away from that crystal! Vorn may have failed, but the ritual is mine.']),
  ] },
  { id: 'i4', ch: 3, before: t => t.k === 'trainers', title: 'Minds in Chains', steps: [
    talk('kai', 's_canyon', 'Find Kai in the southern gorge', ['Hey! Over here. The Order kidnapped Digger Dot’s whole survey team.', 'I got one researcher out. Commander Sable is using Mewtwo’s power to control people’s minds.']),
    piece('escort', 'Safe Passage', 'Escort the researcher out of the gorge', { who: 'aide4', route: ['canyonS', 0.62, 0.05], lv: 27, ambush: [['krookodile', 'excadrill'], ['houndoom', 'pangoro']], say: [L('aide4', 'Th-thank you! Get me to the western pass and I can reach the others.')], end: [L('aide4', 'We made it! Sable’s foundry is south of the Titan’s Ribs. Free my friends!')] }),
    choose('kai', 'kai', ['canyonS', 0.05], 'Answer Kai'),
    raid('h_canyon', 'the Iron Foundry', 28, [['magnezone', 'skarmory'], ['excadrill', 'bisharp']], { who: 'sable', team: ['metagross', 'kingambit', 'reuniclus|alakazam'], lv: 30, say: ['Unit efficiency has dropped twelve percent since you arrived.', 'I am Sable. I will correct the error personally.'], win: ['Recalculating… Recalculating… Retreat.'] }, { duo: 1 }),
  ] },
  { id: 'i5', ch: 4, before: t => t.k === 'trainers', title: 'Lanterns for the Lost', steps: [
    radio('Answer the radio', [call('The spirits of Gloomhollow are being herded like cattle. Commander Morwen is behind it.'), { if: 'kai=trust', who: 'kai', text: '(Radio) Partner! I’ve got the north road covered. You take the south. We’ve got this.' }, { if: 'kai=push', who: 'kai', text: '(Radio) Don’t wait up. I’m handling the north road alone. Like you said, getting stronger.' }]),
    piece('defend', 'Hold the Lantern', 'Defend the spirit lantern from the Order', { at: 's_grave', lv: 32, waves: [['banette'], ['houndoom', 'mismagius'], ['spiritomb', 'chandelure']], say: [L('vesper', '(Distant) That lantern guides lost souls home. If the Order snuffs it, they are lost forever!')], end: [note('Spirit Lantern', 'The flame steadies. A hundred small lights drift peacefully into the dark.')] }),
    raid('h_grave', 'the Hollow Ossuary', 33, [['mismagius', 'banette'], ['drifblim', 'absol']], { who: 'morwen', team: ['spiritomb', 'chandelure', 'gengar', 'mimikyu'], lv: 35, say: ['Come closer, dear. The dead have told me all about you.', 'The star promised to give back what death took. Would you deny a mother that?'], win: ['My son… I only wanted one more word…'] }),
    choose('morwen', 'morwen', 'h_grave', 'Pass judgment on Morwen'),
  ] },
  { id: 'i6', ch: 5, before: t => t.k === 'trainers', title: 'Whiteout Gambit', steps: [
    radio('Answer the radio', [call('Commander Jinx has rigged the slopes above Frostpine Lodge with charges!'), { if: 'morwen=forgive', who: 'morwen', text: '(Radio) Jinx is vain and impatient. When the mountain comes down, do not look back. Run.' }, { if: 'morwen=exile', who: 'sable', text: '(Radio) This is Sable. I read the ledger. Solon means to feed us all to the star. Consider my loyalty… revised.' }]),
    fight('jinx', ['climb', 0.75], 'Stop Commander Jinx on the high road', ['froslass', 'weavile', 'beartic'], 38, ['Ooh, an audience! Welcome to the greatest show on ice!', 'For my finale, one entire mountain, right on top of that cozy little lodge!'], ['Boo! Tough crowd. Fine, I’ll skip straight to the finale! *click*'], { cmd: 1 }),
    piece('escape', 'Avalanche!', 'Outrun the avalanche', { route: ['climb', 0.75, 0.04], color: 0xdfeeff, pal: 'ice', say: [call('AVALANCHE! Get down the mountain, now!')], end: [call('You made it! The lodge is safe. Jinx fled to the shrine east of here.')] }),
    raid('h_snow', 'the Rimeglass Shrine', 38, [['beartic', 'weavile'], ['cetitan', 'frosmoth']], { who: 'jinx', team: ['mamoswine|weavile', 'froslass', 'cetitan', 'grimmsnarl'], lv: 40, say: ['Encore! Encore! You survived act one!', 'Let’s see you survive act two!'], win: ['No applause? Not even a little?'] }),
    choose('oath', 'solon', 'h_snow', 'Face the Hierophant’s apparition', ['Enough, Jinx. So this is the trainer who has undone four of my commanders.', 'I am Solon, Hierophant of the Falling Star. I do not hate this world. I pity it.']),
  ] },
  { id: 'i7', ch: 6, before: t => t.k === 'trainers', title: 'The Burning Fuse', steps: [
    radio('Answer the radio', [call('Commander Pyre is venting magma straight into Groudon’s prison. The whole caldera could blow!'), { if: 'oath=listen', who: 'solon', text: '(Echoing) Walk carefully, my curious friend. Pyre does not share my patience.' }, { if: 'oath=refuse', who: 'solon', text: '(Echoing) Pyre. Burn the unbeliever to ash.' }]),
    piece('rush', 'Cooling the Vents', 'Seal the magma vents before the eruption', { at: 's_volcano', n: 6, time: 60, spread: 50, prop: 'vent', color: 0xff6020, hazard: 'fire', say: [call('Six vents are overloading. Seal them all, and watch for falling fire!')], end: [call('Pressure’s dropping! Now shut down Pyre’s forge.')] }),
    raid('h_volcano', 'the Cinder Sanctum', 43, [['salazzle', 'houndoom'], ['torkoal', 'magmortar|typhlosion']], { who: 'pyre', team: ['salazzle', 'volcarona', 'houndoom', 'emboar'], lv: 45, say: ['MORE FIRE! The star wants MORE FIRE!', 'And you’re just kindling!'], win: ['Snuffed… out…'] }, { duo: 1 }),
  ] },
  { id: 'i8', ch: 7, before: t => t.k === 'trainers', title: 'The Last Sermon', steps: [
    radio('Answer the radio', [call('Solon himself has come down to the foot of the mountain. This is the Order’s last stand.'), { if: 'rook=spare', who: 'rook', text: '(Radio) I talked half the grunts into going home. Told you I wouldn’t forget!' }, { if: 'rook=jail', who: 'jenny', text: '(Radio) Every officer in Skyreach is moving in. You won’t fight alone.' }]),
    piece('gauntlet', 'Break the Line', 'Break through the Order’s barricade', { at: 's_valley', lv: 46, waves: [['grunt', ['houndoom', 'honchkrow|absol']], ['gruntf', ['bisharp', 'mismagius']], ['mara', ['toxapex', 'malamar', 'hydreigon']]], say: [L('mara', 'No further! The Hierophant’s sermon will not be interrupted!')], end: [L('mara', 'Hierophant… forgive us…')] }),
    raid('h_valley', 'the Cathedral of the Star', 46, [['grimmsnarl', 'hydreigon'], ['aegislash', 'gengar']], { who: 'solon', team: ['nidoking', 'aegislash', 'garchomp', 'hydreigon', 'tyranitar'], lv: 48, say: ['Welcome to the end of suffering.', { if: 'oath=listen', text: 'You accepted my gift. Surely some part of you understands.' }, { if: 'heart=keep', text: 'I can smell the crystal on you still. We are more alike than you admit.' }, { if: 'heart=shatter', text: 'You shattered my crystal and called it kindness. How small.' }, 'When Eternatus wakes, it will burn away grief, weakness, and want. Kneel!'], win: ['It… does not matter. The star is already waking.', 'Go on, then. Climb. We shall see whose will is stronger.'] }, { duo: 1 }),
  ] },
  { id: 'i9', ch: 8, before: t => t.id === 'finale', title: 'Judgment', steps: [choose('fate', null, null, 'Decide the fate of the fallen star', [L('solon', '(Faintly) It is yours to seal… or to wield. Choose.')])] },
];
FOLK.aide4 = { name: 'Researcher Pell', model: 'aide' };

// Lines villagers add depending on what the player has done.
export const REACT = [
  ['rook=spare', 'I heard you let one of those cultists walk free. Brave, or foolish. Maybe both.'],
  ['rook=jail', 'Officer Jenny says you caught a cultist single-handed!'],
  ['heart=shatter', 'The marsh folk say the water sparkles green since you broke that crystal.'],
  ['heart=keep', 'Is it just me, or do your eyes glint red sometimes?'],
  ['kai=trust', 'You and Kai make quite the team. The kids here play at being you two.'],
  ['kai=push', 'Kai came through training until dawn. Whatever you said lit a fire in that one.'],
  ['morwen=forgive', 'Old Morwen tends the graves now. People were angry, but they’re coming around.'],
  ['morwen=exile', 'A commander of the Order defected because of you? Incredible.'],
  ['oath=listen', 'Some whisper that you bargained with the Hierophant. I don’t believe it. Mostly.'],
  ['end=dawn', 'Dawnbringer! Half my neighbors used to wear crimson. Now they bring me soup.'],
  ['end=warden', 'Warden. We sleep soundly knowing you’re watching.'],
  ['end=crown', 'S-Sovereign! Forgive me, I didn’t see you there.'],
];

// ---------------------------------------------------------------- postgame campaign
export const POST = [
  { id: 'p1', title: 'Song of the Silver Sea', sub: 'Lugia stirs beneath the waves', lv: 56, reg: 'coast', intro: 'Weeks after the star fell silent, a mournful song rises from the sea and storms gather over Sunspire.', steps: [
    talk('fuji', null, 'Speak with Elder Fuji at Base Camp', ['Ah, the one who faced the star. I am Fuji. I keep the oldest records in Skyreach.', { if: 'end=crown', text: 'You wear the star’s crown now. The old powers have noticed. They are afraid.' }, { if: 'end=dawn', text: 'Your mercy carried far, Dawnbringer. Even the old powers heard of it.' }, { if: 'end=warden', text: 'A warden’s work is never done, I’m afraid.' }, 'When Eternatus fell, the balance of this world shifted. Powers that slept for a thousand years are opening their eyes.', 'Listen tonight and you will hear Lugia singing beneath the sea. It is a song of warning.']),
    talk('kai', 'q_coast:5', 'Meet Kai at Sunspire Harbor', [{ if: 'end=crown', text: 'I’m here. Not for your crown. For the people who live on this coast.' }, { if: '!end=crown', text: 'Miss me? Of course you did. Partners, remember? Well, we are now.' }, 'Remnants of the Order are ringing cursed bells along the shore to madden Lugia. Let’s shut them up. Together.']),
    seek('Silence the cursed bells along the coast', ['q_coast:0', 'q_coast:2', 'q_coast:4'], { prop: 'bell', color: 0x80c0ff, lv: 55, guards: ['jellicent|starmie', 'dragalge', 'gyarados'], label: 'Silence bell' }),
    fight('mara', 'q_coast:1', 'Defeat Mara and Vorn alongside Kai', ['toxapex', 'malamar', 'samurott', 'kingdra|gyarados'], 56, ['The Order is not dead while one believer draws breath!', L('vorn', 'Two commanders. One purpose. Face us both!')], ['Even together… we weren’t enough.'], { duo: 1, cmd: 1, name: 'Mara & Vorn' }),
    boss('thundurus', 'a_thund', 57, 'Calm the storm-bringer Thundurus', { pre: [call('The bells woke more than Lugia! Thundurus is hurling lightning across the foothills!')] }),
    boss('lugia', 'a_lugia', 60, 'Face Lugia on the eastern shore', { pre: [mon('lugia', 'Child of the fallen star. Show me that your strength will guard this sea, not drown it.')], post: [mon('lugia', 'Your heart is steady. Take my feather. When the sky itself calls, answer it.')] }),
  ] },
  { id: 'p2', title: 'The Shield of Kings', sub: 'Zamazenta seeks a worthy champion', lv: 60, reg: 'valley', intro: 'An armored howl echoes from Whisperwood. Zamazenta, shield of ancient kings, has come to judge Skyreach.', steps: [
    talk('fuji', null, 'Ask Elder Fuji about the howl', ['That howl… Zamazenta. Long ago it shielded a kingdom from the Darkest Night.', 'It trusts no one who has touched Eternatus. You will have to prove yourself through its trials.']),
    piece('chase', 'Trial of the Hunt', 'Keep pace with Zamazenta', { mon: 'zamazenta', route: [['p0', 0.6, 1], ['canyonN', 0, 0.85]], speed: 15, say: [mon('zamazenta', 'A shield must be swift. Follow, if you can.')], end: [mon('zamazenta', 'Swift indeed. But speed alone guards nothing.')] }),
    piece('defend', 'Trial of the Shield', 'Protect the ancient ward', { at: 'a_calyrex', lv: 59, waves: [['haxorus'], ['grimmsnarl', 'bisharp'], ['tyranitar', 'hydreigon']], color: 0xff4060, say: [mon('zamazenta', 'Now stand your ground. Let nothing pass.')], end: [mon('zamazenta', 'Unbroken. One trial remains: face the fire that even shields fear.')] }),
    boss('heatran', 'a_heatran', 61, 'Overcome Heatran in the Cinder Wastes', { pre: [kai('(Radio) Heatran’s awake under the volcano! I’ll meet you— nope, too hot. You’ve got this!')] }),
    fight('solon', 'q_valley:2', 'Stop Solon’s last gambit with Kai', ['aegislash', 'hydreigon', 'metagross', 'garchomp'], 61, ['Did you think faith dies so easily? With Zamazenta’s shield, the Order rises again!'], ['Then it is truly over. The star… is silent.'], { duo: 1, cmd: 1 }),
    boss('zamazenta', 'a_zama', 63, 'Earn Zamazenta’s respect', { pre: [mon('zamazenta', 'Come, champion. Strike my shield with all you have!')], post: [mon('zamazenta', 'Rise. From this day my shield is yours.')] }),
  ] },
  { id: 'p3', title: 'Judgment of Creation', sub: 'Arceus descends upon Skyreach', lv: 64, reg: 'valley', intro: 'The sky has turned to gold. Arceus, maker of all things, has come to judge what became of the fallen star.', steps: [
    talk('fuji', null, 'Return to Elder Fuji', ['Look up. The wheel of creation turns above the summit.', 'Arceus shaped this world, and Eternatus was the one thing that fell into it from outside. Now the creator wants an account.', 'Three plates of its power have fallen. Gather them, and the way will open.']),
    boss('cresselia', 'a_cress', 64, 'Win the Dread Plate from Cresselia', { pre: [mon('cresselia', 'Nightmares cling to this plate. Let me see your dreams.')] }),
    hunt('Drive the nightmares from the Earth Plate', 'q_canyon:2', ['golurk|garchomp', 'hippowdon', 'krookodile'], 63, { prop: 'tablet', color: 0xd8a050 }),
    piece('rush', 'Race the Fading Light', 'Gather the scattered light before it fades', { at: 'a_calyrex', n: 7, time: 60, prop: 'gem', color: 0xffe080, hazard: 'gold', spread: 60, say: [call('The Sky Plate shattered into seven lights! Gather them before they fade!')], end: [note('Sky Plate', 'The fragments fuse in your hands, humming like a choir.')] }),
    fight('jinx', 'q_valley:4', 'Fend off the last zealots with Kai', ['grimmsnarl', 'weavile', 'chandelure', 'volcarona'], 64, ['One last show! If we can’t have a god, nobody can!', L('pyre', 'BURN THE PLATES!')], ['That’s… the finale. For real this time.'], { duo: 1, cmd: 1, name: 'Jinx & Pyre' }),
    boss('arceus', 'summit', 68, 'Stand before Arceus on Skyreach Summit', { pre: [mon('arceus', 'I am that which came before. Thou hast held the fate of a star in thy hands.'), { if: 'end=crown', who: 'mon:arceus', text: '“Thou didst crown thyself with its hunger. Show me thou art more than hunger.”' }, { if: 'end=dawn', who: 'mon:arceus', text: '“Thou didst answer hatred with grace. Show me thy grace hath strength.”' }, { if: 'end=warden', who: 'mon:arceus', text: '“Thou bearest the world alone. Show me thy shoulders will not break.”' }], post: [mon('arceus', 'It is well. This world is thine to keep.')] }),
    { k: 'end4', text: 'Witness the creator’s blessing' },
  ] },
];

// ---------------------------------------------------------------- gyms and league
export const GYMS = [
  { id: 'erika', name: 'Erika', model: 'erika', reg: 'valley', type: 'grass', lv: 16, ch: 0, badge: 'Meadow Badge', team: ['lilligant', 'breloom', 'venusaur'], hi: ['Welcome. The flowers told me a strong trainer was coming.', 'Shall we have a pleasant match?'], win: 'Oh my. You and your Pokémon bloom beautifully together.' },
  { id: 'misty', name: 'Misty', model: 'misty', reg: 'coast', type: 'water', lv: 21, ch: 1, badge: 'Tide Badge', team: ['golduck', 'azumarill', 'starmie'], hi: ['Hey! Ready to get washed away?', 'My policy is an all-out offensive with Water Pokémon!'], win: 'Wow, you’re really something! Fine, take the badge.' },
  { id: 'mina', name: 'Mina', model: 'mina', reg: 'swamp', type: 'fairy', lv: 26, ch: 2, badge: 'Prism Badge', team: ['wigglytuff', 'mawile', 'gardevoir'], hi: ['The colors in this marsh are amazing. Let me paint our battle!'], win: 'What a picture that made. This badge is yours.' },
  { id: 'brock', name: 'Brock', model: 'brock', reg: 'canyon', type: 'rock', lv: 31, ch: 3, badge: 'Boulder Badge', team: ['golem', 'omastar', 'aerodactyl', 'tyranitar'], hi: ['My rock-hard willpower is evident even in my Pokémon.', 'Show me you can break through!'], win: 'I took you for granted. You’ve earned the Boulder Badge.' },
  { id: 'surge', name: 'Lt. Surge', model: 'surge', reg: 'grave', type: 'electric', lv: 36, ch: 4, badge: 'Volt Badge', team: ['manectric', 'magnezone', 'rotom', 'luxray'], hi: ['Ten-hut! This gloomy place needed some voltage!', 'My Electric Pokémon will zap you to paralysis!'], win: 'Whoa! You’re the real deal, kid!' },
  { id: 'lorelei', name: 'Lorelei', model: 'lorelei', reg: 'snow', type: 'ice', lv: 41, ch: 5, badge: 'Glacier Badge', team: ['cloyster', 'frosmoth', 'beartic', 'lapras'], hi: ['No one can best me when it comes to icy Pokémon.', 'Are you prepared to be frozen solid?'], win: 'You’re better than I thought. Go on ahead.' },
  { id: 'blaine', name: 'Blaine', model: 'blaine', reg: 'volcano', type: 'fire', lv: 46, ch: 6, badge: 'Blaze Badge', team: ['torkoal', 'rapidash', 'ninetales', 'arcanine'], hi: ['Hah! I hope you brought Burn Heal!', 'My fiery Pokémon will incinerate all challengers!'], win: 'I have burned out! You have earned the Blaze Badge!' },
];
export const LEAGUE = [
  { id: 'bruno', name: 'Bruno', model: 'bruno', lv: 54, team: ['conkeldurr|pangoro', 'hawlucha', 'lucario', 'machamp'], hi: 'We will grind you down with our superior power! Hoo hah!', win: 'Why? How could I lose?' },
  { id: 'green', name: 'Green', model: 'green', lv: 55, team: ['clefable', 'ninetales', 'kangaskhan', 'gengar', 'blastoise'], hi: 'Four in a row and no healing between rounds? Hope you packed snacks.', win: 'Not bad at all. Go get ’em.' },
  { id: 'blue', name: 'Blue', model: 'blue', lv: 57, team: ['pidgeot', 'alakazam', 'rhyperior|tyranitar', 'gyarados', 'arcanine'], hi: 'I am the strongest trainer in the world! Or I was, last week.', win: 'What?! Unbelievable!' },
  { id: 'red', name: 'Champion Red', model: 'red', lv: 60, team: ['venusaur', 'lapras', 'snorlax', 'blastoise', 'charizard', 'pikachu'], hi: '……', win: '……!' },
];

// ---------------------------------------------------------------- multi-part side quests
const Q = (id, name, giver, at, ch, lv, ask, steps, reward, o = {}) => ({ id, name, giver, at, ch, lv, ask, steps, reward, ...o });
Object.assign(FOLK, {
  poppy: { name: 'Poppy', model: 'lass', at: 'hamlet' }, gus2: { name: 'Maestro Reed', model: 'rocker', at: 'harbor' }, wimble: { name: 'Collector Wimble', model: 'maniac', at: 'stilt' },
  duke: { name: 'Duke Arlo', model: 'gentleman', at: 'outpost' }, raven: { name: 'Raven', model: 'beauty', at: 'hollow' }, kestrel: { name: 'Kestrel', model: 'birder', at: 'lodge' },
  brakk: { name: 'Tamer Brakk', model: 'tamer', at: 'forge' }, shady: { name: 'Shifty Sid', model: 'burglar' },
});
export const TALES = [
  Q('t_ranch', 'The Runaway Herd', 'poppy', 'hamlet', 0, 13, ['My Tauros herd broke through the fence and scattered! Can you help round them up?'], [
    seek('Round up the runaway herd', ['q_valley:1', 'q_valley:5', 'q_valley:0'], { mons: ['tauros', 'mareep', 'ponyta'], label: 'Calm' }),
    hunt('Chase off the poacher’s Pokémon', 'q_valley:5', ['mightyena|houndoom', 'arbok'], 13),
    talk('poppy', null, 'Return to Poppy', ['They’re all home! One of them followed you, didn’t it? I think it wants to stay with you.'])], { cash: 2000, mon: 'ponyta' }),
  Q('t_band', 'Battle of the Bands', 'gus2', 'harbor', 1, 19, ['Some hack stole my set list and my amp crystals. Help a rocker out?'], [
    piece('chase', 'Amp Thief', 'Run down the thief', { who: 'shady', route: [['shore', 0.2, 0.72], ['shoreE', 0, 0.9]], say: [L('shady', 'Finders keepers!')], end: [L('shady', 'Alright, alright! I hid the crystals!')] }),
    seek('Recover the amp crystals', ['q_coast:3', 'q_coast:6'], { color: 0xffe040 }),
    fight('shady', 'q_coast:3', 'Settle it with Shifty Sid', ['toxtricity', 'manectric'], 19, ['You want an encore? Here’s an encore!'], ['My solo career is over.']),
    talk('gus2', null, 'Return to Maestro Reed', ['The show is SAVED! Take this. It’s merch. Extremely valuable merch.'])], { cash: 4000, items: { st_thunder: 1, candy: 1 } }),
  Q('t_dex', 'The Collector’s Obsession', 'wimble', 'stilt', 2, 24, ['I’m missing three specimens for my studies. Observe them in the wild for me!'], [
    seek('Observe rare marsh Pokémon', ['q_swamp:1', 'q_swamp:2', 'q_swamp:4'], { mons: ['goomy', 'carnivine|toxicroak', 'politoed|quagsire'], label: 'Observe' }),
    { k: 'count', ev: 'win', n: 5, text: 'Record 5 battles against wild Pokémon' },
    talk('wimble', null, 'Bring your notes to Wimble', ['Exquisite field notes! Here, one of my own hatchlings. Treat it well!'])], { cash: 4000, mon: 'goomy' }),
  Q('t_duke', 'A Duke Most Distressed', 'duke', 'outpost', 3, 29, ['Ruffians made off with my family’s heirloom. I require a champion. You look… adequate.'], [
    seek('Search for clues to the theft', ['q_canyon:0', 'q_canyon:5'], { clues: ['Muddy boot prints and a dropped cufflink.', 'A ransom note signed with a paw print.'] }),
    fight('shady', 'q_canyon:2', 'Confront the heirloom thief', ['persian', 'krookodile', 'scrafty'], 29, ['You again? This heirloom fell off a cart!'], ['I need a new line of work.']),
    talk('duke', null, 'Return the heirloom to Duke Arlo', ['Splendid! I retract “adequate.” You are exemplary.'])], { cash: 12000, items: { nugget: 2 } }),
  Q('t_ghost', 'Letters to the Departed', 'raven', 'hollow', 4, 34, ['Every year I leave letters for those we’ve lost. This year the wind took them. Will you help?'], [
    seek('Gather the scattered letters', ['q_grave:1', 'q_grave:2', 'q_grave:3'], { color: 0xc0a0ff }),
    hunt('Soothe the restless spirits', 'q_grave:4', ['mismagius', 'banette', 'drifblim'], 34),
    talk('raven', null, 'Return to Raven', ['The spirits are at peace. One little flame refused to leave your side.'])], { cash: 6000, mon: 'litwick' }),
  Q('t_race', 'Wings over Frostfang', 'kestrel', 'lodge', 5, 39, ['Think you can fly? Beat my course record down the mountain!'], [
    piece('race', 'Frostfang Slalom', 'Clear the slalom gates', { route: ['climb', 0.9, 0.03], n: 10, time: 45 }),
    fight('kestrel', ['climb', 0.03], 'Battle Kestrel at the finish', ['staraptor', 'altaria', 'corviknight'], 40, ['Fast! But can you fight?'], ['Grounded and humbled!']),
    talk('kestrel', null, 'Collect your prize from Kestrel', ['New course record! Drinks are on me. Hot cocoa.'])], { cash: 8000, items: { candy: 2 } }),
  Q('t_tamer', 'The Tamer’s Gauntlet', 'brakk', 'forge', 6, 44, ['Three beasts, no rest. Survive my gauntlet and I’ll call you master.'], [
    hunt('Survive the first trial', 'q_volcano:0', ['magmortar|arcanine', 'houndoom'], 43),
    hunt('Survive the final trial', 'q_volcano:1', ['salazzle', 'tyrantrum', 'charizard'], 45),
    talk('brakk', null, 'Report to Tamer Brakk', ['Ha! The beasts bow to you. So do I, master.'])], { cash: 10000, mon: 'larvesta', items: { st_fire: 1 } }),
  Q('t_star', 'Ashes of the Order', 'jenny', 'base', 9, 56, ['Stragglers from the Order are hiding caches around the valley. Help me close the case?'], [
    seek('Uncover the hidden caches', ['q_valley:2', 'q_valley:4', 'q_valley:6'], { prop: 'chest', lv: 55, guards: ['houndoom', 'absol', 'weavile'], label: 'Open cache' }),
    fight('vorn', 'q_valley:6', 'Arrest Commander Vorn', ['toxicroak', 'dragalge', 'gengar', 'nidoking'], 57, ['The last vial is always the deadliest!'], ['Curses. Even my antidotes have failed.'], { cmd: 1 }),
    talk('jenny', null, 'Close the case with Officer Jenny', ['Case closed! On behalf of Skyreach, thank you, deputy.'])], { cash: 20000, items: { master: 1 } }),
];

// ---------------------------------------------------------------- legendary hunts
const H = (id, mon, at, ch, lv, reg, intro, clue, o = {}) => Q('h_' + id, o.name, o.giver || 'fuji', 'base', ch, lv, [intro], [
  seek(`Follow the trail of ${o.short}`, [0, 1, 2].map(i => `q_${reg}:${(i * 2 + (o.off || 0)) % 8}`), { color: o.color || 0xffd060, clues: clue, prop: 'tablet' }),
  hunt(`Overcome ${o.short}’s trial`, at, o.waves, lv - 3, { prop: 'tablet', color: o.color }),
  boss(mon, at, lv, `Challenge ${o.short}`, { pre: [note(o.short, o.appear)] })], { cash: 8000 }, { hunt: mon });
export const HUNTS = [
  H('zarude', 'zarude', 'u1', 5, 45, 'valley', 'Woodcutters speak of a shadow swinging through Whisperwood, tearing down anything built by human hands.', ['Vines knotted into a warning sign.', 'Deep claw marks, twelve feet up a trunk.', 'A hidden nest woven from stolen rope.'], { name: 'Shadow of the Jungle', short: 'Zarude', color: 0x60e060, waves: ['rillaboom', 'pangoro'], appear: 'The canopy explodes. Zarude drops down with a snarl!' }),
  H('diancie', 'diancie', 'u4', 5, 46, 'canyon', 'Miners in Redrock found pink diamonds that hum. They say a jewel princess guards the deep veins.', ['A seam of rose-colored crystal.', 'Tiny glittering footprints.', 'A mural of a crowned jewel.'], { name: 'The Jewel Princess', short: 'Diancie', color: 0xff80c0, waves: ['carbink|golem', 'gardevoir'], appear: 'Light bends through a thousand facets as Diancie appears!' }),
  H('volcanion', 'volcanion', 'u6', 7, 50, 'volcano', 'Geysers have burst open across the Cinder Wastes. Something that commands both fire and steam is near.', ['Scalding water where there should be lava.', 'A perfect ring melted through stone.', 'The ground thumps like a boiler.'], { name: 'Heart of Steam', short: 'Volcanion', color: 0xff7040, waves: ['torkoal', 'magmortar|armarouge'], appear: 'With a deafening hiss, Volcanion emerges from the steam!' }),
  H('urshifu', 'urshifu', 'u2', 7, 50, 'valley', 'An old dojo scroll tells of a master who trained alone by the river for a century.', ['A boulder split cleanly in two.', 'Fist-shaped dents in an iron post.', '“Strength flows like water, strikes like night.”'], { name: 'Way of the Fist', short: 'Urshifu', off: 1, color: 0x60a0ff, waves: ['lucario', 'machamp'], appear: 'Urshifu bows once, then takes its stance!' }),
  H('regis', 'regidrago', 'u3', 9, 58, 'swamp', 'Beneath Mirefen lies a sealed giant shaped like a dragon’s skull. The seal is failing.', ['A pattern of seven dots carved in stone.', 'The air tastes of ozone and old bones.', 'The final seal crumbles at a touch.'], { name: 'The Sealed Dragon', short: 'Regidrago', color: 0xff4060, waves: ['goodra', 'haxorus'], appear: 'Regidrago assembles itself from ancient crystal!' }),
  H('calyrex', 'calyrex', 'u8', 9, 60, 'snow', 'Frostfang’s elders remember a king who once made these slopes bloom.', ['A frozen crown carved on a milestone.', 'Hoofprints, one set icy and one set ghostly.', 'A single green sprout in the snow.'], { name: 'The Forgotten King', short: 'Calyrex', color: 0x80ffb0, waves: ['glastrier', 'spectrier'], appear: 'Calyrex regards you with ancient, gentle eyes.' }),
  H('hoopa', 'hoopa', 'u5', 9, 60, 'grave', 'Things have gone missing all over Skyreach: carts, statues, one very confused Snorlax. Witnesses mention golden rings.', ['Half a rowboat, cut impossibly clean.', 'A pile of doughnuts from six different towns.', 'Laughter echoes from nowhere.'], { name: 'Rings of Mischief', short: 'Hoopa', color: 0xffc040, waves: ['alakazam', 'gengar'], appear: 'A golden ring yawns open and Hoopa tumbles out, grinning!' }),
  H('landorus', 'landorus', 'u7', 9, 60, 'coast', 'Where storms and thunder meet, a third power keeps the harvest. Landorus walks the western shore.', ['Sand turned to rich black soil.', 'Grain growing sideways in the wind.', 'An offering bowl, freshly filled.'], { name: 'Keeper of the Harvest', short: 'Landorus', color: 0xffa040, waves: ['tornadus', 'torterra|venusaur'], appear: 'The wind dies. Landorus descends to judge the harvest.' }),
];
// Hunts of the third expansion: [site, chapter, level, clue offset, color].
const HUNT6 = { jirachi: ['s_valley', 6, 48, 3, 0xffe060], marshadow: ['s_grave', 7, 52, 1, 0x70ff90], kyurem: ['r_snow', 9, 62, 1, 0x80d0ff], 'ho-oh': ['r_volcano', 9, 62, 1, 0xffb040] };
for (const h of EXTRA6.hunts) { const [at, ch, lv, off, color] = HUNT6[h.id]; HUNTS.push(H(h.id, h.id, at, ch, lv, h.reg, h.intro, h.clues, { name: h.name, short: ROSTER6[h.id].name, off, color, waves: h.waves, appear: h.appear })); }

// ---------------------------------------------------------------- boss definitions for new legendaries
export const BOSSES4 = {
  'ho-oh': { title: 'Guardian of the Skies', pal: 'gold', glow: 0xffb040, size: 8, hover: 2.5, haz: 'fireBlast', style: 'ring', mech: 'tide' },
  kyurem: { title: 'The Boundary Dragon', pal: 'ice', glow: 0x80d0ff, size: 8, hover: 0, haz: 'blizzard', style: 'line', mech: 'storm' },
  jirachi: { title: 'Wish Maker', pal: 'gold', glow: 0xffe060, size: 4.5, hover: 2, haz: 'psychic', style: 'orb', mech: 'judge' },
  marshadow: { title: 'Gloomdweller', pal: 'ghost', glow: 0x70ff90, size: 4.5, hover: 0, haz: 'shadowBall', style: 'spikes', mech: 'shield' },
  lugia: { title: 'Guardian of the Silver Sea', pal: 'azure', glow: 0x80c0ff, size: 9, hover: 2.5, haz: 'hurricane', style: 'ring', mech: 'tide', p2: 'Lugia calls the raging sea!', p3: 'Lugia unleashes Aeroblast!' },
  zamazenta: { title: 'Shield of Ancient Kings', pal: 'red', glow: 0xff3050, size: 6.5, haz: 'flashCannon', style: 'line', mech: 'shield', p2: 'Zamazenta raises its shield!', p3: 'Zamazenta fights with dauntless fury!' },
  arceus: { title: 'The Original One', pal: 'gold', glow: 0xffd060, size: 10, hover: 1.5, haz: 'hyperBeam', style: 'orb', mech: 'judge', p2: 'Arceus shifts between types!', p3: 'Judgment falls upon Skyreach!', music: 'final' },
  thundurus: { title: 'Bringer of Storms', pal: 'electric', glow: 0x60a0ff, size: 6.5, hover: 2, haz: 'thunder', style: 'pillar', mech: 'storm' },
  heatran: { title: 'Lord of the Magma Chamber', pal: 'magma', glow: 0xff5010, size: 5.5, haz: 'fireBlast', style: 'line', mech: 'tide' },
  cresselia: { title: 'Keeper of Dreams', pal: 'psychic', glow: 0xff90e0, size: 6, hover: 2, haz: 'moonblast', style: 'orb', mech: 'judge' },
};
export const resolveBefore = I => CHAPTERS[I.ch].steps.findIndex(I.before);
