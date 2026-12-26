import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ProjectCard } from '@buybuild/contracts/types';
import { projectWords } from './projectWords.ts';

const project = (patch: Partial<ProjectCard>): ProjectCard =>
  ({
    name: 'Sample Heights',
    bedrooms: [2, 3],
    constructionStatus: 'under_construction',
    localityPublic: 'Gokul Road',
    city: 'Hubballi',
    pricePaiseFrom: 62_00_000_00,
    pricePaiseTo: 1_10_00_000_00,
    isReraVerified: true,
    builderName: 'Sample Developers',
    ...patch,
  }) as ProjectCard;

test('a project reads in the drawn words, with no dash or middle dot', () => {
  assert.deepEqual(projectWords(project({})), {
    price: '₹62 L to ₹1.1 Cr',
    facts: '2, 3 BHK, under construction',
    place: 'Gokul Road, Hubballi',
    builder: 'By Sample Developers',
    possession: null,
    stage: 'Under construction',
  });
});

test('one price, no price, and facts the builder left out', () => {
  assert.equal(projectWords(project({ pricePaiseTo: null })).price, '₹62 L');
  assert.equal(projectWords(project({ pricePaiseFrom: null, pricePaiseTo: null })).price, 'Price on request');
  assert.equal(projectWords(project({ bedrooms: [], constructionStatus: 'ready' })).facts, 'Ready to move');
  assert.equal(projectWords(project({ localityPublic: ' ' })).place, 'Hubballi');
});

test('a new launch and a 1 RK read as the website words them', () => {
  assert.equal(projectWords(project({ constructionStatus: 'upcoming', bedrooms: [0, 2, 4] })).facts, '1 RK, 2, 4+ BHK, new launch');
  assert.equal(projectWords(project({ constructionStatus: 'upcoming', bedrooms: [] })).facts, 'New launch');
});

test('who builds it and when it is handed over, from the date as written', () => {
  assert.equal(projectWords(project({ builderName: 'Sample Developers', possessionDate: '2028-12-01' })).builder, 'By Sample Developers');
  assert.equal(projectWords(project({ possessionDate: '2028-12-01' })).possession, 'Possession Dec 2028');
  assert.equal(projectWords(project({ possessionDate: null })).possession, null);
});
