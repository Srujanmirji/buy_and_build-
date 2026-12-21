import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ProductDescription } from '../components/ProductDescription';
import { descriptionSections } from '../description-sections';

const FULL = [
  'A 53 grade cement.',
  'Best for\n- Columns and beams\n- Slabs',
  'Not the best choice for\n- Plaster.',
  'How to use it\nKeep it wet for 7 days.',
  'Buy N Build tip\nMix small batches.',
].join('\n\n');

describe('product description', () => {
  it('turns the known headings into parts of the page', () => {
    render(<ProductDescription sections={descriptionSections(FULL)} />);

    const best = screen.getByRole('heading', { name: 'Best for' }).closest('section') as HTMLElement;
    expect(within(best).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Columns and beams', 'Slabs']);
    const avoid = screen.getByRole('heading', { name: 'Not the best choice for' }).closest('section') as HTMLElement;
    expect(within(avoid).getByText('Plaster.')).toBeInTheDocument();
    expect(screen.getByText('A 53 grade cement.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How to use it' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Buy N Build tip' })).toBeInTheDocument();
  });

  it('leaves a plain description as the paragraphs the admin typed', () => {
    expect(descriptionSections('For slabs.\nAnd columns.\n\nStore it dry.')).toEqual([
      { kind: 'text', title: null, lines: ['For slabs.\nAnd columns.'] },
      { kind: 'text', title: null, lines: ['Store it dry.'] },
    ]);
  });

  it('reads a heading only when text follows it, whatever its case', () => {
    expect(descriptionSections('Best for\n\nBEST FOR:\n• Walls')).toEqual([
      { kind: 'text', title: null, lines: ['Best for'] },
      { kind: 'best', title: 'BEST FOR', lines: ['Walls'] },
    ]);
  });
});
