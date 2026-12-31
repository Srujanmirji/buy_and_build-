import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('gives the small controls under each business 44px to tap', () => {
  const css = readFileSync('src/features/services/components/services-touch.css', 'utf8');
  const rule = css.split('}').find((block) => block.includes('.svc-row-links button,'));
  expect(rule).toContain('min-height: 44px');
});

it('gives the cross that takes a language off the list 44px to tap', () => {
  const css = readFileSync('src/features/services/services-onboarding.css', 'utf8');
  const rule = css
    .split('}')
    .find((block) => block.includes('.registration-language-ribbon button {'));
  expect(rule).toContain('width: 44px');
  expect(rule).toContain('min-height: 44px');
});

it('leaves showing the filter close button and Show more to the page styles', () => {
  const css = readFileSync('src/features/services/components/services-touch.css', 'utf8');
  const blocks = css
    .split('}')
    .filter((block) => /\.service-(filter-close|show-more)\b[^/]*\{/.test(block));
  expect(blocks).not.toHaveLength(0);
  for (const block of blocks) expect(block).not.toContain('display:');
});
