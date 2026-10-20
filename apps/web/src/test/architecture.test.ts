import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The layering rules from docs/architecture/ARCHITECTURE.md, checked on every
 * run so they cannot quietly erode:
 *
 *   app/, seo/  →  features/  →  shared/
 *
 * A feature never reaches into another feature or into the app shell, and
 * shared code knows nothing above it. Something two features need belongs in
 * shared/. features/dev is exempt: a development-only switcher whose whole job
 * is poking other features' state.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const IMPORT = /(?:\bfrom|\bimport\(|\bimport)\s*['"](\.{1,2}\/[^'"]+)['"]/g;

function sourceFiles(): string[] {
  return (readdirSync(SRC, { recursive: true }) as string[])
    .filter((file) => /\.tsx?$/.test(file) && !/__tests__|\.test\./.test(file))
    .filter((file) => !file.startsWith('test/'));
}

function violations(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles()) {
    const [layer, feature] = file.split('/');
    const text = readFileSync(join(SRC, file), 'utf8');
    for (const [, specifier] of text.matchAll(IMPORT)) {
      const target = relative(SRC, normalize(join(SRC, dirname(file), specifier)));
      const [targetLayer, targetFeature] = target.split('/');
      const crossFeature =
        layer === 'features' &&
        feature !== 'dev' &&
        targetLayer === 'features' &&
        targetFeature !== feature;
      const featureToShell =
        layer === 'features' && (targetLayer === 'app' || targetLayer === 'seo');
      const sharedUpward = layer === 'shared' && targetLayer !== 'shared';
      if (crossFeature || featureToShell || sharedUpward) found.push(`${file} → ${target}`);
    }
  }
  return found;
}

describe('architecture', () => {
  it('keeps features, shared code and the app shell in their layers', () => {
    expect(violations()).toEqual([]);
  });
});
