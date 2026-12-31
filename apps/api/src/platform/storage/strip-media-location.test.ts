import assert from 'node:assert/strict';
import test from 'node:test';

import { stripMediaLocation, type MediaBytes } from './strip-media-location.js';

/** Where a phone filmed it. If any of it survives, the address leaks. */
const GPS = '+12.9716+077.5946/';

function box(type: string, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

/** A box with a 64-bit size, as a camera writing a long recording does. */
function largeBox(type: string, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  const head = Buffer.alloc(16);
  head.writeUInt32BE(1, 0);
  head.write(type, 4, 'latin1');
  head.writeBigUInt64BE(BigInt(body.length + 16), 8);
  return Buffer.concat([head, body]);
}

const latin = (text: string) => Buffer.from(text, 'latin1');
const u32 = (value: number) => {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value, 0);
  return out;
};
const FULL = Buffer.alloc(4); // version and flags
const data = (value: string) => box('data', u32(1), u32(0), latin(value));
const hdlr = (handler: string) => box('hdlr', FULL, u32(0), latin(handler), Buffer.alloc(12), Buffer.from([0]));

function appleKeys(...names: string[]): Buffer {
  return box('keys', FULL, u32(names.length), ...names.map((name) => box('mdta', latin(name))));
}

/** ilst items named by their 1-based index into keys. */
function appleItem(index: number, value: string): Buffer {
  const head = Buffer.alloc(8);
  const item = data(value);
  head.writeUInt32BE(item.length + 8, 0);
  head.writeUInt32BE(index, 4);
  return Buffer.concat([head, item]);
}

/** Boxes that play the video: if any byte of these moves, it stops playing. */
const MVHD = box('mvhd', FULL, Buffer.alloc(96, 3));
const TKHD = box('tkhd', FULL, Buffer.alloc(80, 4));
const MDIA = box('mdia', box('minf', box('stbl', box('stco', FULL, u32(1), u32(4242)))));
const MDAT = box('mdat', Buffer.alloc(300, 9));

function iphoneVideo(): Buffer {
  return Buffer.concat([
    box('ftyp', latin('qt  '), u32(0), latin('qt  ')),
    box(
      'moov',
      MVHD,
      box('trak', TKHD, MDIA, box('udta', box('loci', FULL, latin(`track ${GPS}`)))),
      box('udta', box('\xa9xyz', latin(`\0\x12\x15\xc7${GPS}`))),
      // QuickTime meta: no version field, hdlr first.
      box(
        'meta',
        hdlr('mdta'),
        appleKeys('com.apple.quicktime.make', 'com.apple.quicktime.location.ISO6709'),
        box('ilst', appleItem(1, 'Apple'), appleItem(2, GPS)),
      ),
    ),
    MDAT,
  ]);
}

function androidVideo(): Buffer {
  return Buffer.concat([
    box('ftyp', latin('isom'), u32(0), latin('isommp42')),
    largeBox(
      'moov',
      MVHD,
      box('trak', TKHD, MDIA),
      // iTunes-style: ISO meta (a full box) whose ilst names the item ©xyz.
      box('udta', box('meta', FULL, hdlr('mdir'), box('ilst', box('\xa9xyz', data(GPS)), box('\xa9too', data('Lavf'))))),
    ),
    MDAT,
  ]);
}

function inMemory(bytes: Buffer): MediaBytes {
  return {
    size: bytes.length,
    read: async (start, length) => Buffer.from(bytes.subarray(start, start + length)),
    write: async (offset, piece) => {
      assert.ok(offset + piece.length <= bytes.length, 'a write must never lengthen the file');
      piece.copy(bytes, offset);
    },
  };
}

/** Every byte outside what was blanked is as it was. */
function assertOnlyBlankedChanged(before: Buffer, after: Buffer, blanked: Array<[number, number]>) {
  assert.equal(after.length, before.length);
  for (let at = 0; at < before.length; at += 1) {
    if (blanked.some(([start, end]) => at >= start && at < end)) continue;
    assert.equal(after[at], before[at], `byte ${at} changed outside a location box`);
  }
}

for (const [name, make] of [
  ['an iPhone', iphoneVideo],
  ['an Android phone', androidVideo],
] as const) {
  test(`${name} video loses its filming location and nothing that plays it`, async () => {
    const before = make();
    const after = Buffer.from(before);

    const blanked = await stripMediaLocation(inMemory(after), 'video/mp4');

    assert.equal(after.includes(latin(GPS)), false);
    assert.ok(blanked.length > 0);
    assertOnlyBlankedChanged(before, after, blanked);
    for (const kept of [MVHD, TKHD, MDIA, MDAT]) {
      assert.equal(after.indexOf(kept), before.indexOf(kept), 'a playback box moved or changed');
    }
  });
}

test('the iPhone camera make stays; only the location key loses its value', async () => {
  const after = iphoneVideo();
  await stripMediaLocation(inMemory(after), 'video/mp4');

  assert.equal(after.includes(latin('Apple')), true);
  assert.equal(after.includes(latin('com.apple.quicktime.location.ISO6709')), true);
  // ©xyz and loci were renamed free, sizes unchanged.
  assert.equal(after.includes(latin('\xa9xyz')), false);
  assert.equal(after.includes(latin('loci')), false);
});

test('an M4A voice-over is walked the same way', async () => {
  const after = iphoneVideo();
  await stripMediaLocation(inMemory(after), 'audio/mp4');
  assert.equal(after.includes(latin(GPS)), false);
});

test('a box claiming to run past the file stops the walk instead of failing', async () => {
  const broken = Buffer.concat([box('ftyp', latin('isom')), u32(0xffff), latin('moov'), Buffer.alloc(20)]);
  const after = Buffer.from(broken);
  assert.deepEqual(await stripMediaLocation(inMemory(after), 'video/mp4'), []);
  assert.deepEqual(after, broken);
});

test('an MP3 keeps its ID3 frames as padding and its ID3v1 tag empty, at the same size', async () => {
  const frames = latin(`TXXX\0\0\0\x20\0\0\0location\0${GPS}`);
  const id3 = Buffer.concat([latin('ID3\x04\0\x40'), Buffer.from([0, 0, 0, frames.length]), frames]);
  const audio = Buffer.from([0xff, 0xfb, 0x90, 0x64, ...Buffer.alloc(200, 5)]);
  const v1 = Buffer.concat([latin('TAG'), latin(GPS.padEnd(30, '\0')), Buffer.alloc(95)]);
  const before = Buffer.concat([id3, audio, v1]);
  const after = Buffer.from(before);

  await stripMediaLocation(inMemory(after), 'audio/mpeg');

  assert.equal(after.length, before.length);
  assert.equal(after.includes(latin(GPS)), false);
  assert.deepEqual(after.subarray(0, 5), latin('ID3\x04\0'));
  assert.equal(after[5], 0, 'the extended-header flag would point into the zeros');
  assert.deepEqual(after.subarray(6, 10), before.subarray(6, 10));
  assert.deepEqual(after.subarray(id3.length, id3.length + audio.length), audio);
  assert.deepEqual(after.subarray(after.length - 128, after.length - 125), latin('TAG'));
});

test('WebM is left exactly as it is', async () => {
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), latin(GPS)]);
  const after = Buffer.from(webm);
  assert.deepEqual(await stripMediaLocation(inMemory(after), 'video/webm'), []);
  assert.deepEqual(after, webm);
});

/** Records every write, to check how the blanking is cut up. */
function recording(bytes: Buffer): { media: MediaBytes; writes: Array<[number, number]> } {
  const inner = inMemory(bytes);
  const writes: Array<[number, number]> = [];
  return {
    writes,
    media: {
      ...inner,
      write: async (offset, piece) => {
        writes.push([offset, offset + piece.length]);
        await inner.write(offset, piece);
      },
    },
  };
}

/** The upload's piece size: one write per piece means one fetch and put per piece on R2. */
const PIECE = 3 * 1024 * 1024;

function assertOnePiecePerWrite(writes: Array<[number, number]>, fileSize: number) {
  assert.ok(writes.length <= Math.ceil(fileSize / PIECE) + 1, `${writes.length} writes`);
  for (const [start, end] of writes) {
    assert.equal(Math.floor(start / PIECE), Math.floor((end - 1) / PIECE), `write ${start}-${end} spans two pieces`);
  }
}

test('a large location box is blanked in a few writes, none spanning two upload pieces', async () => {
  const after = Buffer.concat([
    box('ftyp', latin('isom')),
    box('moov', box('udta', box('\xa9xyz', Buffer.alloc(10 * 1024 * 1024, 0x41)))),
  ]);
  const { media, writes } = recording(after);

  await stripMediaLocation(media, 'video/mp4');

  assert.equal(after.includes(Buffer.alloc(64, 0x41)), false);
  assert.equal(after.includes(latin('\xa9xyz')), false);
  assertOnePiecePerWrite(writes, after.length);
});

test('a large ID3 tag (cover art) is emptied in a few writes, none spanning two upload pieces', async () => {
  const art = Buffer.alloc(5 * 1024 * 1024, 0x41);
  const syncSafe = Buffer.from([(art.length >> 21) & 0x7f, (art.length >> 14) & 0x7f, (art.length >> 7) & 0x7f, art.length & 0x7f]);
  const after = Buffer.concat([latin('ID3\x04\0\0'), syncSafe, art, Buffer.from([0xff, 0xfb, 0x90, 0x64])]);
  const { media, writes } = recording(after);

  await stripMediaLocation(media, 'audio/mpeg');

  assert.equal(after.includes(Buffer.alloc(64, 0x41)), false);
  assert.deepEqual(after.subarray(6, 10), syncSafe);
  assertOnePiecePerWrite(writes, after.length);
});

test('a fragmented MP4 loses its location though thousands of boxes follow moov, and they are not read', async () => {
  const after = Buffer.concat([
    box('ftyp', latin('isom')),
    box('moov', MVHD, box('udta', box('\xa9xyz', latin(GPS)))),
    ...Array.from({ length: 5000 }, () => box('free')),
  ]);
  const inner = inMemory(after);
  let reads = 0;

  await stripMediaLocation(
    {
      ...inner,
      read: (start, length) => {
        reads += 1;
        return inner.read(start, length);
      },
    },
    'video/mp4',
  );

  assert.equal(after.includes(latin(GPS)), false);
  assert.ok(reads < 20, `${reads} reads`);
});

const REFUSED = { code: 'MEDIA_UNREADABLE' };

test('a video naming more places than any phone writes is refused before much of it is rewritten', async () => {
  const xyz = box('\xa9xyz', latin(GPS));
  const ofXyz = (count: number) => box('moov', box('udta', ...Array<Buffer>(count).fill(xyz)));
  const ofItems = (count: number) =>
    box(
      'moov',
      box(
        'meta',
        hdlr('mdta'),
        appleKeys('com.apple.quicktime.location.ISO6709'),
        box('ilst', ...Array<Buffer>(count).fill(appleItem(1, GPS))),
      ),
    );

  for (const build of [ofXyz, ofItems]) {
    const allowed = build(32);
    await stripMediaLocation(inMemory(allowed), 'video/mp4');
    assert.equal(allowed.includes(latin(GPS)), false);

    const { media, writes } = recording(build(200));
    await assert.rejects(stripMediaLocation(media, 'video/mp4'), REFUSED);
    assert.ok(writes.length <= 32, `${writes.length} writes`);
  }
});

test('a video in more boxes than its metadata needs is refused, not published half checked', async () => {
  const file = box('moov', ...Array<Buffer>(600).fill(box('free')), box('udta', box('\xa9xyz', latin(GPS))));
  await assert.rejects(stripMediaLocation(inMemory(file), 'video/mp4'), REFUSED);
});

test('small boxes side by side are read together, not one trip to storage each', async () => {
  const file = box(
    'moov',
    ...Array<Buffer>(200).fill(box('meta', hdlr('mdta'))),
    box('udta', box('\xa9xyz', latin(GPS))),
  );
  const inner = inMemory(file);
  let reads = 0;
  await stripMediaLocation(
    {
      ...inner,
      read: (start, length) => {
        reads += 1;
        return inner.read(start, length);
      },
    },
    'video/mp4',
  );
  assert.equal(file.includes(latin(GPS)), false);
  assert.ok(reads < 5, `${reads} reads`);
});

test('locations far apart in the metadata are all blanked, and nothing between them changes', async () => {
  const padding = () => box('mdia', Buffer.alloc(100 * 1024, 7));
  const before = box(
    'moov',
    box('udta', box('\xa9xyz', latin(GPS))),
    padding(),
    box(
      'meta',
      hdlr('mdta'),
      appleKeys('com.apple.quicktime.make', 'com.apple.quicktime.location.ISO6709'),
      padding(),
      box('ilst', appleItem(1, 'Apple'), appleItem(2, GPS)),
    ),
    padding(),
    box('trak', TKHD, box('udta', box('loci', FULL, latin(GPS)))),
  );
  const after = Buffer.from(before);

  const blanked = await stripMediaLocation(inMemory(after), 'video/mp4');

  assert.equal(blanked.length, 3);
  assert.equal(after.includes(latin(GPS)), false);
  assert.equal(after.includes(latin('Apple')), true);
  assertOnlyBlankedChanged(before, after, blanked);
});
