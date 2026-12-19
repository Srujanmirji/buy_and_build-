import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { MaterialArt } from '../MaterialArt';

const drawn = (subcategory?: string | null, category = 'plumbing') =>
  render(<MaterialArt category={category} subcategory={subcategory} />).container.innerHTML;

it('draws a tap and a toilet as themselves, and other plumbing as pipes', () => {
  const pipes = drawn();
  expect(drawn('pipes_fittings')).toBe(pipes);
  expect(drawn(null)).toBe(pipes);
  expect(drawn('faucets_taps')).not.toBe(pipes);
  expect(drawn('sanitary_ware')).not.toBe(pipes);
  expect(drawn('sanitary_ware')).not.toBe(drawn('faucets_taps'));
});
