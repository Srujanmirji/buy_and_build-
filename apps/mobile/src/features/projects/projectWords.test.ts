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
    ...patch,
  }) as ProjectCard;

test('a project reads as page 2 words it, with no dash or middle dot', () => {
  assert.deepEqual(projectWords(project({})), {
    price: '₹62 L to ₹1.1 Cr',
    facts: '2, 3 BHK, under construction',
    place: 'Gokul Road, Hubballi',
  });
});

test('one price, no price, and facts the builder left out', () => {
  assert.equal(projectWords(project({ pricePaiseTo: null })).price, '₹62 L');
  assert.equal(projectWords(project({ pricePaiseFrom: null, pricePaiseTo: null })).price, 'Price on request');
  assert.equal(projectWords(project({ bedrooms: [], constructionStatus: 'ready' })).facts, 'Ready to move');
  assert.equal(projectWords(project({ localityPublic: ' ' })).place, 'Hubballi');
});
