import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

/** Runs one file with everything it imports stood in for, and returns what it hands to useAnnounce. */
function announced(
  file: string,
  modules: Record<string, object>,
  call: (exports: Record<string, (value: object | string) => unknown>) => void,
): string[] {
  const said: string[] = [];
  // Any import not stood in for: every name on it can be called, or read further.
  const nothing: object = new Proxy(() => {}, { get: () => nothing, apply: () => nothing });
  const stands: Record<string, object> = {
    ...modules,
    '@/lib/useAnnounce': { useAnnounce: (words: string) => void said.push(words) },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const exports: Record<string, (value: object | string) => unknown> = {};
  new Function('require', 'exports', outputText)(
    (name: string) => stands[name] ?? nothing,
    exports,
  );
  call(exports);
  return said;
}

test('a problem with a photo is spoken on iPhone, not only drawn', () => {
  let states = 0;
  const react = {
    // The second value kept is the problem.
    useState: (initial: unknown) => [
      ++states === 2
        ? 'Could not remove that photo.'
        : typeof initial === 'function'
          ? { state: () => ({}), hold: () => '' }
          : initial,
      () => {},
    ],
    useRef: (current: unknown) => ({ current }),
    useEffect: () => {},
  };
  const said = announced(
    './useDraftPhotos.ts',
    { react, './photoQueue': { mediaHold: () => '' } },
    (file) => void file.useDraftPhotos?.(''),
  );

  assert.deepEqual(said, ['Could not remove that photo.']);
});

test('a video that did not upload is spoken as the words appear', () => {
  const said = announced(
    './VideoFailed.tsx',
    {},
    (file) => void file.VideoFailed?.({ videoRefusal: 'A listing video can be up to 50MB.' }),
  );

  assert.deepEqual(said, ['A listing video can be up to 50MB.']);
});
