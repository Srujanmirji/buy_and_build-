import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { displayLabel } from '@buybuild/contracts/trade-labels';
import { expertTerms, findRole } from '../experts/expertRoles.ts';
import { tradeCategories } from './catalogue.ts';
import { SERVICE_CARDS, shownSections } from './serviceCards.ts';

const cards = SERVICE_CARDS.flatMap((section) => section.cards);

const niches = [...providerFilters, ...expertFilters].flatMap((section) => section.niches);
const cardOf = (niche: (typeof niches)[number]) => {
  const found = cards.filter((card) => card.name === displayLabel(niche.heading));
  assert.equal(found.length, 1, niche.heading);
  return found[0]!;
};

test('the cards are the website’s categories and no others, with its services in its words', () => {
  assert.equal(cards.length, niches.length);
  for (const niche of niches) {
    const services = niche.options.filter((option) => !option.all);
    assert.deepEqual(
      cardOf(niche).choices.map((choice) => choice.label),
      services.length > 1 ? services.map((option) => displayLabel(option.label)) : [],
      niche.heading,
    );
  }
});

test('every card and service asks the server for what the website asks', () => {
  const same = (asked: readonly string[], website: readonly string[] = [], name = '') => {
    const words = (terms: readonly string[]) =>
      [...new Set(terms.map(canonicalServiceType))].sort();
    assert.deepEqual(words(asked), words(website), name);
  };
  for (const niche of niches) {
    const card = cardOf(niche);
    const services = niche.options.filter((option) => !option.all);
    card.choices.forEach(({ id, label }, index) => {
      const role = card.isExpert ? findRole(id) : undefined;
      same(
        role ? expertTerms(role) : tradeCategories(id).split(','),
        services[index]?.terms,
        label,
      );
    });
    const whole = niche.options.find((option) => option.all) ?? niche.options[0];
    if (!card.isExpert) same(tradeCategories(card.whole).split(','), whole?.terms, card.name);
  }
});

test('sections follow the website’s order, experts with the building work', () => {
  assert.deepEqual(
    SERVICE_CARDS.map((section) => section.name),
    providerFilters.map(({ heading }) => (heading ? displayLabel(heading) : 'Other')),
  );
  assert.ok(SERVICE_CARDS[0]?.cards.some((card) => card.isExpert));
});

test('an expert service opens a kind the experts list knows', () => {
  const choices = cards.filter((card) => card.isExpert).flatMap((card) => card.choices);
  assert.equal(new Set(choices.map(({ id }) => id)).size, 17);
  for (const { id } of choices) assert.ok(findRole(id), id);
});

test('services get the website’s icon for their words, else their category’s', () => {
  const icon = (slug: string, id: string) =>
    cards.find((card) => card.slug === slug)?.choices.find((each) => each.id === id)?.icon;
  assert.equal(icon('home-repairs', 'plumbers'), 'water');
  assert.equal(icon('home-repairs', 'electricians'), 'bolt');
  assert.equal(icon('home-repairs', 'painting'), 'brush');
  assert.equal(icon('home-repairs', 'lock'), 'wrench');
});

test('a section the app does not know shows every section, not an empty page', () => {
  const [first] = SERVICE_CARDS;
  assert.deepEqual(shownSections(first?.name ?? ''), [first]);
  assert.equal(shownSections(''), SERVICE_CARDS);
  assert.equal(shownSections('Gone since'), SERVICE_CARDS);
});
