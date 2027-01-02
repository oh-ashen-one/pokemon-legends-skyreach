import { readFileSync } from 'node:fs';
import { items, evolutions, encounters } from './index.mjs';

const index = JSON.parse(readFileSync(new URL('./species-items.json', import.meta.url), 'utf8'));
export const { species, summary, versions, generations } = index;
const rules = new Map(evolutions.map(e => [e.id, e]));
const byID = id => rules.get(id);

// Version constrains wild holders. Form constrains wild and explicit item users.
// Evolution conditions stay species-wide, including their native group and form IDs.
// A missing area is an unknown location. Percent is conditional on encountering the form.
export function speciesItems(slug, { form, version } = {}) {
  if (!Object.hasOwn(species, slug)) return null;
  const row = species[slug];
  if (form != null && !row.forms.includes(form)) throw new RangeError('Unknown form for '+slug);
  if (version != null && !Object.hasOwn(versions, version)) throw new RangeError('Unknown version');
  const wild = [];
  for (const [item, i] of row.holders) {
    const h = items[item].holders[i];
    if (form != null && form !== h.species || version != null && version !== h.version) continue;
    const group = versions[h.version];
    wild.push({ item, form:h.species, percent:h.percent, version:h.version, group,
      generation:generations[group], areas:encounters[h.key] ?? null });
  }
  const users = row.users.filter(([, , f]) => form == null || f === form)
    .map(([item, i, f]) => ({ item, form:f, label:items[item].showdown.users[i], uses:items[item].uses }));
  return { slug, dex:row.dex, defaultForm:row.default, forms:row.forms, wild, users,
    incoming:row.incoming.map(byID), outgoing:row.outgoing.map(byID) };
}

// Return every root-to-final branch. Keep alternative rules on an edge together.
export function familyPaths(slug) {
  if (!Object.hasOwn(species, slug)) return null;
  let root = slug;
  const seen = new Set();
  while (species[root].incoming.length) {
    if (seen.has(root)) throw new Error('Cycle at '+root);
    seen.add(root);
    root = byID(species[root].incoming[0]).from;
  }
  const result = [];
  function visit(id, path, steps) {
    if (path.includes(id)) throw new Error('Cycle at '+id);
    const next = new Map();
    for (const rule of species[id].outgoing.map(byID)) {
      if (!next.has(rule.to)) next.set(rule.to, []);
      next.get(rule.to).push(rule);
    }
    const chain = [...path, id];
    if (!next.size) result.push({ chain, steps });
    for (const [to, choices] of next) visit(to, chain, [...steps, { from:id, to, choices }]);
  }
  visit(root, [], []);
  return result;
}

// Usage flags classify reference records. They are not eligibility checks.
export function itemsForUsage(tag) {
  return Object.values(items).filter(item => item.uses.includes(tag));
}
