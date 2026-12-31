import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const css = readFileSync('src/styles/marketplace.css', 'utf8');

// jsdom lays nothing out, so this holds the rules a page with larger text relies on.
it.each(['.marketplace-header-content', '.marketplace-mobile-header-content'])(
  'lets %s grow and wrap when the text is larger',
  (selector) => {
    const rule = css.split('}').find((block) => block.includes(`${selector} {`));
    expect(rule).toContain('flex-wrap: wrap;');
    expect(rule).toMatch(/\n {2}min-height: /);
    expect(rule).not.toMatch(/\n {2}height: /);
  },
);
