import { describe, expect, it } from 'vitest';
import { variables, words } from '../../theme-colors.js';

const [light = {}, dark = {}, onOrange = {}] = Object.values(variables);
const name = (reference = '') => /--[\w-]+/.exec(reference)?.[0] ?? '';

describe('theme colours', () => {
  it('gives every dark value a light one', () => {
    expect(Object.keys(dark).filter((key) => !(key in light))).toEqual([]);
  });

  it('keeps words on orange grounds dark in both themes', () => {
    expect(dark).not.toHaveProperty(name(words['on-primary']?.container));
    expect(onOrange).toHaveProperty(name(words.brand?.ink), '9 38 52');
  });
});
