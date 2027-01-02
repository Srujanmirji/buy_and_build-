import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { spoken } from './expertSearch.ts';

/** The words a card draws. React Native is stood in for: node tests cannot load it. */
function words(name: 'OfferingsCard' | 'QualificationsCard', given: object): string {
  const source = readFileSync(new URL(`./${name}.tsx`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: 'h',
      target: ts.ScriptTarget.ES2022,
    },
  });
  const stands: Record<string, object> = {
    'react-native': { StyleSheet: { create: (styles: object) => styles } },
    '@/lib/theme': { textStyles: {} },
    '@/lib/useColors': { useColors: () => ({}) },
    './expertSearch': { spoken },
  };
  const h = (_type: unknown, _props: object | null, ...children: unknown[]) =>
    children.flat(3).filter(Boolean).join('|');
  const exports: Record<string, (props: object) => string | null> = {};
  new Function('require', 'exports', 'h', outputText)(
    (module: string) => stands[module] ?? {},
    exports,
    h,
  );
  return exports[name]?.(given) ?? '';
}

test('a service shows its name and what it includes, never its price', () => {
  const offerings = [
    { id: '1', title: 'Bathroom fitting', inclusions: 'Taps and pipes', pricePaise: 987600 },
  ];
  const drawn = words('OfferingsCard', { offerings, icon: 'plumber' });
  assert.match(drawn, /Bathroom fitting\|Taps and pipes/);
  assert.doesNotMatch(drawn, /9,?876/);
  assert.equal(words('OfferingsCard', { offerings: [], icon: 'plumber' }), '');
});

test('qualifications and languages show only when given', () => {
  const card = (credentials: string, languages: string[]) =>
    words('QualificationsCard', { profile: { credentials, languages } });
  assert.match(
    card('ITI plumber', ['Kannada', 'Hindi']),
    /^Qualifications\|ITI plumber.*Kannada and Hindi/,
  );
  assert.match(card('', ['Kannada']), /^Languages/);
  assert.equal(card('', []), '');
});
