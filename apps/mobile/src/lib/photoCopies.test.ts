import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ImagePickerAsset, ImagePickerOptions, ImagePickerResult } from 'expo-image-picker';
import { launchCopies, onlyPhoto, PhotoUnreadError } from './photoCopies.ts';
import { launchPrepared } from './preparePhotos.ts';

const OPTIONS = { mediaTypes: ['images' as const], quality: 0.5, exif: false };

const photo = (name: string, more: Partial<ImagePickerAsset> = {}): ImagePickerAsset => ({
  uri: `file:///cache/ImagePicker/${name}`,
  width: 4000,
  height: 3000,
  fileName: name,
  mimeType: 'image/heic',
  fileSize: 12_000_000,
  ...more,
});

const picking = (...assets: ImagePickerAsset[]) => {
  const asked: ImagePickerOptions[] = [];
  const launch = async (options: ImagePickerOptions): Promise<ImagePickerResult> => {
    asked.push(options);
    return { canceled: false, assets };
  };
  return { asked, launch };
};

/** Stands in for the package. A photo fails at the step its name says; `log` is what was done, in order. */
const phone = () => {
  const log: string[] = [];
  const saved: { format: string; compress: number }[] = [];
  const open = (uri: string) => {
    const name = uri.split('/').pop() ?? '';
    if (name.startsWith('unopened')) throw new Error('open');
    log.push(`open ${name}`);
    return {
      renderAsync: async () => {
        if (name.startsWith('damaged')) throw new Error('Could not load the image');
        log.push(`render ${name}`);
        return {
          saveAsync: async (options: { format: string; compress: number }) => {
            if (name.startsWith('unsaved')) throw new Error('No space left');
            saved.push(options);
            log.push(`save ${name}`);
            const extension = options.format === 'png' ? 'png' : 'jpg';
            return {
              uri: `file:///cache/ImageManipulator/${name}.${extension}`,
              width: 3000,
              height: 4000,
            };
          },
          release: () => void log.push(`free image ${name}`),
        };
      },
      release: () => void log.push(`free ${name}`),
    };
  };
  return { log, saved, open };
};

const names = (result: ImagePickerResult) => result.assets?.map((asset) => asset.fileName);

test('the picker is asked for the original, and the copy is made at the quality the caller wants', async () => {
  const { asked, launch } = picking(photo('a'));
  const { saved, open } = phone();
  await launchCopies(launch, OPTIONS, open);
  assert.deepEqual(asked, [{ ...OPTIONS, quality: 1 }]);
  assert.deepEqual(saved, [{ format: 'jpeg', compress: 0.5 }]);
});

test('what comes back describes the copy, not the original', async () => {
  const result = await launchCopies(picking(photo('a')).launch, OPTIONS, phone().open);
  assert.deepEqual(result, {
    canceled: false,
    assets: [
      {
        uri: 'file:///cache/ImageManipulator/a.jpg',
        width: 3000,
        height: 4000,
        fileName: 'a',
        mimeType: 'image/jpeg',
        fileSize: undefined,
      },
    ],
    leftOut: 0,
  });
});

test('a PNG stays a PNG, and everything else becomes a JPEG', async () => {
  const types = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', undefined];
  const { launch } = picking(...types.map((mimeType, at) => photo(`${at}`, { mimeType })));
  const result = await launchCopies(launch, OPTIONS, phone().open);
  assert.deepEqual(
    result.assets?.map((asset) => asset.mimeType),
    ['image/png', 'image/jpeg', 'image/jpeg', 'image/jpeg', 'image/jpeg'],
  );
});

test('photos that cannot be prepared are left out and counted; the good ones keep their order', async () => {
  const { launch } = picking(
    ...['a', 'damaged', 'b', 'unopened', 'unsaved', 'c'].map((name) => photo(name)),
  );
  const result = await launchCopies(launch, OPTIONS, phone().open);
  assert.deepEqual(names(result), ['a', 'b', 'c']);
  assert.equal(result.leftOut, 3);
});

test('when none can be prepared it is still a pick, not a cancel', async () => {
  const { launch } = picking(photo('damaged1'), photo('damaged2'));
  assert.deepEqual(await launchCopies(launch, OPTIONS, phone().open), {
    canceled: false,
    assets: [],
    leftOut: 2,
  });
});

test('one photo at a time, each freed before the next is opened, even when it fails', async () => {
  const { launch } = picking(photo('a'), photo('damaged'), photo('unsaved'), photo('b'));
  const { log, open } = phone();
  await launchCopies(launch, OPTIONS, open);
  assert.deepEqual(log, [
    ...['open a', 'render a', 'save a', 'free image a', 'free a'],
    ...['open damaged', 'free damaged'],
    ...['open unsaved', 'render unsaved', 'free image unsaved', 'free unsaved'],
    ...['open b', 'render b', 'save b', 'free image b', 'free b'],
  ]);
});

test('backing out prepares nothing, and a picker that fails still fails', async () => {
  const { log, open } = phone();
  const cancelled = await launchCopies(
    async () => ({ canceled: true, assets: null }),
    OPTIONS,
    open,
  );
  assert.deepEqual(cancelled, { canceled: true, assets: null, leftOut: 0 });
  await assert.rejects(
    launchCopies(() => Promise.reject(new Error('picker')), OPTIONS, open),
    /picker/,
  );
  assert.deepEqual(log, []);
});

test('where one is chosen: the photo, nothing after backing out, and an error when it could not be prepared', () => {
  const only = photo('a');
  assert.equal(onlyPhoto({ canceled: false, assets: [only], leftOut: 0 }), only);
  assert.equal(onlyPhoto({ canceled: true, assets: null, leftOut: 0 }), null);
  assert.throws(() => onlyPhoto({ canceled: false, assets: [], leftOut: 1 }), PhotoUnreadError);
});

test('iPhone: the picker gets the same options and its answer is handed on as it is', async () => {
  const { asked, launch } = picking(photo('a'));
  const result = await launchPrepared(launch, OPTIONS);
  assert.equal(asked[0], OPTIONS);
  assert.deepEqual(result, { canceled: false, assets: [photo('a')], leftOut: 0 });
});

test('only the Android file imports expo-image-manipulator: the iPhone app is built without it', () => {
  const src = new URL('../', import.meta.url);
  const users = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name) && !name.endsWith('.test.ts'))
    .filter((name) =>
      /(from|import|require)\s*\(?\s*['"]expo-image-manipulator/.test(
        readFileSync(new URL(name, src), 'utf8'),
      ),
    );
  assert.deepEqual(users, ['lib/preparePhotos.android.ts']);
});
