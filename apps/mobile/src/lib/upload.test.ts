import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TIMEOUT_MESSAGE } from './network.ts';
import {
  UPLOAD_CANCELLED,
  progressFetch,
  retryDropped,
  sendInPieces,
  sentFraction,
  uploadMessageColor,
} from './upload.ts';

const FILE = new Blob([new Uint8Array(10)]);

test('a dropped piece is sent again in the same place, and progress ends at the whole file', async () => {
  const sent: number[] = [];
  const seen: number[] = [];
  let drops = 2;
  await sendInPieces(
    FILE,
    4,
    async (index, piece, options) => {
      sent.push(index);
      if (index === 1 && drops-- > 0) throw new TypeError('offline');
      options.onProgress?.(0.5);
      assert.equal(piece.size, index === 2 ? 2 : 4);
    },
    { onProgress: (fraction) => seen.push(fraction) },
    0,
  );

  assert.deepEqual(sent, [0, 1, 1, 1, 2]);
  assert.deepEqual(seen, [0, 0.2, 0.4, 0.6, 0.8, 0.9, 1]);
});

test('a piece that arrived but whose answer was lost is not asked for again', async () => {
  let stored = 0;
  let isAnswerLost = true;
  const send = async (index: number, piece: Blob) => {
    if (stored !== index * 4) {
      throw Object.assign(new Error('Out of order'), { status: 409, code: 'PIECE_OUT_OF_ORDER' });
    }
    stored += piece.size;
    if (index === 1 && isAnswerLost) {
      isAnswerLost = false;
      throw new TypeError('offline');
    }
  };
  await sendInPieces(FILE, 4, send, {}, 0);
  assert.equal(stored, FILE.size);

  // Android resends a dropped request itself, so the app's first try can be the one told it is stored.
  await sendInPieces(FILE, 4, send, {}, 0);
  assert.equal(stored, FILE.size);

  const refuse = () =>
    Promise.reject(Object.assign(new Error('Gone'), { code: 'UPLOAD_NOT_FOUND' }));
  await assert.rejects(sendInPieces(FILE, 4, refuse, {}, 0), { code: 'UPLOAD_NOT_FOUND' });
});

test('it gives up after three tries, and never repeats a refusal or a timeout', async () => {
  let tries = 0;
  const failing = (cause: Error) => () => {
    tries += 1;
    return Promise.reject(cause);
  };
  await assert.rejects(retryDropped(failing(new TypeError('offline')), undefined, 0), TypeError);
  assert.equal(tries, 3);

  tries = 0;
  await assert.rejects(
    retryDropped(failing(Object.assign(new Error('Too large'), { status: 400 })), undefined, 0),
  );
  assert.equal(tries, 1);

  tries = 0;
  await assert.rejects(
    retryDropped(failing(new TypeError(TIMEOUT_MESSAGE)), undefined, 0),
    TypeError,
  );
  assert.equal(tries, 1);
});

test('cancelling stops before the next piece', async () => {
  const controller = new AbortController();
  const sent: number[] = [];
  const upload = sendInPieces(
    FILE,
    4,
    async (index) => {
      sent.push(index);
      controller.abort();
    },
    { signal: controller.signal },
  );

  await assert.rejects(upload, { message: UPLOAD_CANCELLED });
  assert.deepEqual(sent, [0]);
});

test('the progress request reports what was sent, answers as fetch does, and aborts', async (t) => {
  let last: FakeRequest | undefined;
  class FakeRequest {
    upload: { onprogress?: (event: object) => void } = {};
    onload?: () => void;
    onabort?: () => void;
    status = 201;
    responseText = '{"id":"a"}';
    constructor() {
      last = this;
    }
    open() {}
    setRequestHeader() {}
    send() {}
    abort() {
      this.onabort?.();
    }
  }
  const real = globalThis.XMLHttpRequest;
  globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
  t.after(() => void (globalThis.XMLHttpRequest = real));

  const seen: number[] = [];
  const answer = progressFetch({ onProgress: (fraction) => seen.push(fraction) })('http://x', {
    method: 'PUT',
  });
  last?.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
  last?.onload?.();
  const response = await answer;
  assert.deepEqual([seen, response.status, await response.json()], [[0.25], 201, { id: 'a' }]);

  const controller = new AbortController();
  const stopped = progressFetch({ signal: controller.signal })('http://x', {});
  controller.abort();
  await assert.rejects(stopped, TypeError);
});

test('a cancelled upload is not shown in the colour of an error', () => {
  assert.equal(uploadMessageColor(UPLOAD_CANCELLED), 'ink');
  assert.equal(
    uploadMessageColor(`The job was added, but not its photo. ${UPLOAD_CANCELLED}`),
    'ink',
  );
  assert.equal(uploadMessageColor('Could not upload that file. Try again.'), 'danger');
});

test('Android counts each byte twice, so half of what it says is what was sent', () => {
  assert.equal(sentFraction(50, 100, 'ios'), 0.5);
  assert.equal(sentFraction(100, 100, 'android'), 0.5);
  assert.equal(sentFraction(200, 100, 'android'), 1);
  assert.equal(sentFraction(120, 100, 'ios'), 1);
});

test('React Native still counts twice on Android: once this fails, sentFraction need not halve', () => {
  const file =
    '../../../../node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/modules/network/ProgressRequestBody.kt';
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  // FilterOutputStream's own array write calls the one-byte write, which counts as well.
  assert.match(source, /super\.write\(data, offset, byteCount\)\s+count \+= byteCount/);
});
