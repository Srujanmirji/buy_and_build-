import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { canonicalServiceType, serviceTypeAliases } from '@buybuild/contracts/service-taxonomy';
import { displayLabel, tradeTerms } from '@buybuild/contracts/trade-labels';
import {
  TRADE_SECTIONS,
  findGroup,
  findKinds,
  groupTarget,
  kindLabel,
  otherKinds,
  shownSections,
  tradeCategories,
} from './catalogue.ts';
import { TRADES } from './tradeList.ts';

const groups = TRADE_SECTIONS.flatMap((section) => section.groups);
const kinds = groups.flatMap((group) => group.kinds);

test('every trade the website can list, and every one of the twelve, can be picked', () => {
  const offered = new Set(kinds.map((kind) => kind.slug));
  for (const slug of [...tradeTerms, ...TRADES.map((trade) => trade.code)])
    assert.ok(offered.has(slug), slug);
});

test('every trade offered is a category the server seeds, so listing it is never refused', () => {
  const folder = new URL('../../../../api/db/migrations/', import.meta.url);
  const sql = readdirSync(folder)
    .filter((name) => name.endsWith('.sql'))
    .map((name) => readFileSync(new URL(name, folder), 'utf8'))
    .join('\n');
  const seeded = new Set(
    [...sql.matchAll(/\('(\w+)',\s*'[^']*',\s*'[^']*',\s*true\)/g)].map((match) => match[1]),
  );
  for (const { slug } of kinds) assert.ok(seeded.has(slug), slug);
});

test('groups sit under the website’s sections, travel and the rest together', () => {
  assert.deepEqual(
    TRADE_SECTIONS.map((section) => section.name),
    [
      'Build and repair',
      'Home hygiene',
      'Appliance and electronics repair',
      'Events',
      'Travel and more',
    ],
  );
  assert.equal(findGroup('home-repairs')?.kinds.length, 14);
  assert.equal(findGroup('construction-contractors')?.kinds.length, 31);
  assert.equal(new Set(groups.map((group) => group.slug)).size, groups.length);
});

test('one slug once inside a group', () => {
  for (const group of groups)
    assert.equal(
      new Set(group.kinds.map((kind) => kind.slug)).size,
      group.kinds.length,
      group.slug,
    );
});

test('words are in sentence case with the sheet’s spellings put right', () => {
  assert.equal(displayLabel('BOREWELL / PUMP REPAIR'), 'Borewell / pump repair');
  assert.equal(displayLabel('CCTV TECHNITIAN'), 'CCTV technician');
  assert.equal(displayLabel('AUTOMOBILE/VEHICLE SERVICES'), 'Automobile / vehicle services');
  assert.equal(kindLabel('shuttering_centre_work_labour'), 'Shuttering / centre-work labour');
  assert.equal(kindLabel('compactor_hire'), 'Road roller with operator');
  assert.equal(kindLabel('beuty_makeover'), 'Beauty makeover');
  assert.equal(kindLabel('owen_repair_technician'), 'Oven repair technician');
  assert.equal(kindLabel('passage_pavour_contractors'), 'Passage paving contractors');
  assert.equal(kindLabel('pest_control_b2b'), 'Pest control for businesses');
  assert.equal(findGroup('house-keeping-cleaning')?.name, 'Housekeeping / cleaning');
});

test('the twelve keep their names, except where the group means contractors', () => {
  const inGroup = (group: string, slug: string) =>
    findGroup(group)?.kinds.find((kind) => kind.slug === slug)?.label;
  assert.equal(inGroup('home-repairs', 'electricians'), 'Electrician');
  assert.equal(inGroup('construction-contractors', 'electricians'), 'Electrical contractors');
  assert.equal(inGroup('construction-workers', 'flooring'), 'Tile layer');
  assert.equal(kindLabel('painting'), 'Painter');
});

test('only an old name folds into a trade: moving and plain pest control are trades of their own', () => {
  assert.equal(canonicalServiceType('civil_contractors'), 'contractors');
  assert.equal(kindLabel('civil_contractors'), 'Building & construction contractors');
  assert.deepEqual(serviceTypeAliases('all_packers_and_movers'), ['all_packers_and_movers']);
  assert.equal(canonicalServiceType('moving'), 'moving');
  assert.equal(canonicalServiceType('pest_control_b2b'), 'pest_control_b2b');
  assert.equal(kindLabel('moving'), undefined);
});

test('a group with nothing to choose between asks for everything the website asks for', () => {
  const pest = findGroup('pest-control');
  assert.ok(pest);
  assert.equal(groupTarget(pest), 'pest-control');
  assert.equal(
    tradeCategories('pest-control'),
    'pest_control_b2b,pest_control,commercial_pest_control,residential_pest_control',
  );
  const movers = findGroup('packers-and-movers');
  assert.ok(movers);
  // One term: its own page, with the twelve's name and picture.
  assert.equal(groupTarget(movers), 'all_packers_and_movers');
  assert.equal(tradeCategories('solar'), 'solar');
  assert.ok(tradeCategories('construction-contractors').split(',').includes('contractors'));
});

test('search finds a kind once, by its name or its group’s', () => {
  assert.deepEqual(
    findKinds('electrician').map((kind) => kind.slug),
    ['electricians'],
  );
  assert.ok(findKinds('  PEST ').some((kind) => kind.slug === 'pest_control_b2b'));
  assert.ok(findKinds('domestic').some((kind) => kind.slug === 'baby_care'));
  assert.deepEqual(
    findKinds('architect').map((kind) => kind.slug),
    ['architects'],
  );
  assert.deepEqual(findKinds('house keeping'), findKinds('housekeeping'));
  assert.ok(findKinds('house keeping').length > 0);
  // Letters that only meet across two words, as in "sales and", are no match.
  assert.deepEqual(findKinds('sand'), []);
  assert.deepEqual(findKinds('zzzz'), []);
  assert.deepEqual(findKinds('  '), []);
});

test('other services are the rest of the main trade’s own groups, each once', () => {
  const contractors = otherKinds('contractors');
  assert.deepEqual(
    contractors.map((group) => group.name),
    ['Construction contractors'],
  );
  assert.equal(contractors[0]?.kinds.length, 30);
  const electrician = otherKinds('electricians').flatMap((group) =>
    group.kinds.map((kind) => kind.slug),
  );
  assert.equal(new Set(electrician).size, electrician.length);
  assert.ok(!electrician.includes('electricians'));
  assert.ok(electrician.includes('plumbers'));
  // Nothing beside it in its group, or no group at all: nothing to ask.
  for (const slug of ['florist', 'pest_control_b2b', 'architects', 'tutoring', ''])
    assert.deepEqual(otherKinds(slug), [], slug);
});

test('a section the app does not know shows every section, not an empty page', () => {
  const [first] = TRADE_SECTIONS;
  assert.deepEqual(shownSections(first?.name ?? ''), [first]);
  assert.equal(shownSections(''), TRADE_SECTIONS);
  assert.equal(shownSections('Gone since'), TRADE_SECTIONS);
});
