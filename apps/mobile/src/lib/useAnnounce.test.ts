import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

/** What is spoken as the message changes, with React and React Native stood in for: node tests cannot load them. */
function spoken(os: string, messages: string[]): string[] {
  const said: string[] = [];
  let last: unknown;
  const stands: Record<string, object> = {
    react: {
      useEffect: (effect: () => void, [message]: unknown[]) => {
        if (message === last) return;
        last = message;
        effect();
      },
    },
    'react-native': { AccessibilityInfo: { announceForAccessibility: (words: string) => void said.push(words) } },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL('./useAnnounce.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports: { useAnnounce?: (message: string) => void } = {};
  new Function('require', 'exports', 'process', outputText)((name: string) => stands[name], exports, { env: { EXPO_OS: os } });
  for (const message of messages) exports.useAnnounce?.(message);
  return said;
}

test('iPhone says a message once, and again when it comes back', () => {
  assert.deepEqual(spoken('ios', ['', 'Saved.', 'Saved.', '', 'Saved.']), ['Saved.', 'Saved.']);
});

test('Android stays quiet: the live region on the words speaks them', () => {
  assert.deepEqual(spoken('android', ['', 'Saved.']), []);
});
