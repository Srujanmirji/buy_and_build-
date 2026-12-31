import assert from 'node:assert/strict';
import test from 'node:test';

import sharp from 'sharp';

import { pictureType, stripImageMetadata, stripPaperMetadata } from './strip-metadata.js';

/** A marker that stands in for coordinates: if it survives, the address leaks. */
const SECRET = Buffer.from('GPS 15.3647N 75.1240E', 'latin1');

function segment(marker: number, payload: Buffer): Buffer {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
}

/** An EXIF APP1 payload with an orientation tag and the secret after it. */
function exifPayload(orientation: number, littleEndian: boolean): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write(littleEndian ? 'II' : 'MM', 0, 'latin1');
  const u16 = (value: number, at: number) =>
    littleEndian ? tiff.writeUInt16LE(value, at) : tiff.writeUInt16BE(value, at);
  const u32 = (value: number, at: number) =>
    littleEndian ? tiff.writeUInt32LE(value, at) : tiff.writeUInt32BE(value, at);
  u16(42, 2);
  u32(8, 4);
  u16(1, 8);
  u16(0x0112, 10);
  u16(3, 12);
  u32(1, 14);
  u16(orientation, 18);
  u32(0, 22);
  return Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, SECRET]);
}

const SCAN_DATA = Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9]);

function jpeg(exif: Buffer | null): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe0, Buffer.from('JFIF\0\x01\x01', 'latin1')),
    ...(exif ? [segment(0xe1, exif)] : []),
    segment(0xe1, Buffer.concat([Buffer.from('http://ns.adobe.com/xap/1.0/\0', 'latin1'), SECRET])),
    segment(0xfe, SECRET),
    segment(0xdb, Buffer.alloc(65, 1)),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    SCAN_DATA,
  ]);
}

test('a JPEG loses its EXIF, XMP and comment, and nothing that draws the picture', () => {
  const out = stripImageMetadata(jpeg(exifPayload(1, true)), 'image/jpeg');

  assert.equal(out.includes(SECRET), false);
  assert.equal(out.includes(Buffer.from('Exif', 'latin1')), false);
  // The quantisation table, the scan header and the compressed data are intact.
  assert.equal(out.includes(segment(0xdb, Buffer.alloc(65, 1))), true);
  assert.deepEqual(out.subarray(out.length - SCAN_DATA.length), SCAN_DATA);
});

test('a sideways phone photo keeps its orientation, and only that', () => {
  for (const littleEndian of [true, false]) {
    const out = stripImageMetadata(jpeg(exifPayload(6, littleEndian)), 'image/jpeg');

    assert.equal(out.includes(SECRET), false);
    // Rebuilt big-endian with one tag: Orientation (0x0112) = 6.
    assert.equal(out.includes(Buffer.from([0x01, 0x12, 0x00, 0x03, 0, 0, 0, 1, 0x00, 0x06])), true);
    assert.deepEqual(out.subarray(0, 2), Buffer.from([0xff, 0xd8]));
    assert.deepEqual(out.subarray(2, 4), Buffer.from([0xff, 0xe1]));
  }
});

test('an upright photo gets no EXIF back at all', () => {
  const out = stripImageMetadata(jpeg(exifPayload(1, false)), 'image/jpeg');

  assert.equal(out.includes(Buffer.from('Exif', 'latin1')), false);
});

/** What a Pixel or Samsung puts after the picture: an MPF second JPEG with its own EXIF, then a motion-photo MP4. */
function phoneTrailer(): Buffer {
  const second = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), SECRET])),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
    Buffer.from([0x55, 0xff, 0xd9]),
  ]);
  const xyz = Buffer.from('\xa9xyz+12.9716+077.5946/', 'latin1');
  return Buffer.concat([second, xyz]);
}

test('a JPEG loses what a phone appends after the picture, and its MPF index', () => {
  const mpf = segment(0xe2, Buffer.concat([Buffer.from('MPF\0', 'latin1'), SECRET]));
  const icc = segment(0xe2, Buffer.concat([Buffer.from('ICC_PROFILE\0', 'latin1'), Buffer.alloc(20, 7)]));
  const base = jpeg(null);
  const sofAt = base.indexOf(Buffer.from([0xff, 0xdb]));
  const input = Buffer.concat([base.subarray(0, sofAt), icc, mpf, base.subarray(sofAt), phoneTrailer()]);

  const out = stripImageMetadata(input, 'image/jpeg');

  assert.equal(out.includes(SECRET), false);
  assert.equal(out.includes(Buffer.from('MPF\0', 'latin1')), false);
  assert.equal(out.includes(Buffer.from('xyz', 'latin1')), false);
  assert.equal(out.includes(icc), true, 'the colour profile is needed to draw the picture');
  assert.deepEqual(out.subarray(out.length - SCAN_DATA.length), SCAN_DATA);
});

test('a real baseline and progressive JPEG still decode the same after a trailer is cut', async () => {
  for (const progressive of [false, true]) {
    const photo = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#a83' } })
      .withMetadata({ exif: { IFD0: { ImageDescription: SECRET.toString('latin1') } } })
      .jpeg({ progressive })
      .toBuffer();

    const out = stripImageMetadata(Buffer.concat([photo, phoneTrailer()]), 'image/jpeg');

    assert.equal(out.includes(SECRET), false);
    assert.deepEqual(out.subarray(out.length - 2), Buffer.from([0xff, 0xd9]));
    const decoded = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const original = await sharp(photo).raw().toBuffer();
    assert.equal(decoded.info.width, 64);
    assert.deepEqual(decoded.data, original);
  }
});

function pngChunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, data, Buffer.alloc(4)]);
}

test('a PNG loses its EXIF and text chunks', () => {
  const ihdr = pngChunk('IHDR', Buffer.alloc(13, 2));
  const idat = pngChunk('IDAT', Buffer.from([9, 9, 9]));
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ihdr,
    pngChunk('eXIf', SECRET),
    pngChunk('iTXt', SECRET),
    idat,
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  const out = stripImageMetadata(png, 'image/png');

  assert.equal(out.includes(SECRET), false);
  assert.equal(out.includes(ihdr), true);
  assert.equal(out.includes(idat), true);
});

function riffChunk(fourcc: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.write(fourcc, 0, 'latin1');
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
}

test('a WebP loses its EXIF and XMP, says so in its header, and stays a valid RIFF', () => {
  const vp8x = Buffer.alloc(10);
  vp8x[0] = 0x08 | 0x04; // EXIF and XMP present
  const picture = riffChunk('VP8 ', Buffer.from([1, 2, 3]));
  const body = Buffer.concat([
    riffChunk('VP8X', vp8x),
    picture,
    riffChunk('EXIF', SECRET),
    riffChunk('XMP ', SECRET),
  ]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  const input = Buffer.concat([header, body]);

  const out = stripImageMetadata(input, 'image/webp');

  assert.equal(out.includes(SECRET), false);
  assert.equal(out.includes(picture), true);
  assert.equal(out.readUInt32LE(4), out.length - 8);
  assert.equal(out[20]! & 0x0c, 0, 'VP8X still claims metadata it no longer has');
  // The caller's bytes are not modified in place.
  assert.equal(input[20], 0x0c);
});

test('a file that is not the type it claims is refused, not passed through', () => {
  for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
    assert.throws(() => stripImageMetadata(Buffer.from('not an image at all'), type), {
      code: 'IMAGE_UNREADABLE',
    });
  }
});

test('a picture is known by its first bytes, and anything else keeps the type it claims', async () => {
  const picture = sharp({ create: { width: 8, height: 8, channels: 3, background: '#a83' } });
  for (const format of ['jpeg', 'png', 'webp'] as const) {
    const bytes = await picture.clone().toFormat(format).toBuffer();
    assert.equal(pictureType(bytes, 'image/other'), `image/${format}`);
  }
  for (const other of ['', 'not an image at all', 'RIFF....WAVE'])
    assert.equal(pictureType(Buffer.from(other), 'image/png'), 'image/png');
});

test('a truncated JPEG is refused', () => {
  const whole = jpeg(exifPayload(6, true));

  assert.throws(() => stripImageMetadata(whole.subarray(0, 30), 'image/jpeg'), {
    code: 'IMAGE_UNREADABLE',
  });
});

test('a picture in more parts than any camera or editor writes is refused', () => {
  const pngPart = Buffer.from('\0\0\0\0IDAT\0\0\0\0', 'latin1');
  const wrap: Record<string, (parts: number) => Buffer> = {
    'image/jpeg': (parts) =>
      Buffer.concat([
        Buffer.from([0xff, 0xd8]),
        ...Array<Buffer>(parts).fill(segment(0xdb, Buffer.alloc(1))),
        Buffer.from([0xff, 0xd9]),
      ]),
    'image/png': (parts) =>
      Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        ...Array<Buffer>(parts).fill(pngPart),
        Buffer.from('\0\0\0\0IEND\0\0\0\0', 'latin1'),
      ]),
    'image/webp': (parts) =>
      Buffer.concat([
        Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'),
        ...Array<Buffer>(parts).fill(Buffer.from('VP8 \0\0\0\0', 'latin1')),
      ]),
  };

  for (const [type, build] of Object.entries(wrap)) {
    assert.doesNotThrow(() => stripImageMetadata(build(9_000), type), type);
    assert.throws(
      () => stripImageMetadata(build(10_001), type),
      { code: 'IMAGE_UNREADABLE' },
      type,
    );
  }
});

test('a JPEG drawn in more passes than any encoder makes is refused', () => {
  const ofScans = (scans: number) =>
    Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      ...Array<Buffer>(scans).fill(segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0]))),
      Buffer.from([0xff, 0xd9]),
    ]);
  assert.doesNotThrow(() => stripImageMetadata(ofScans(100), 'image/jpeg'));
  assert.throws(() => stripImageMetadata(ofScans(101), 'image/jpeg'), { code: 'IMAGE_UNREADABLE' });
});

for (const format of ['png', 'webp'] as const) {
  test(`a turned ${format} keeps its turn and loses the rest`, async () => {
    const marker = SECRET.toString('latin1');
    const photo = await sharp({ create: { width: 16, height: 8, channels: 3, background: '#a83' } })
      .composite([{ input: { create: { width: 4, height: 4, channels: 3, background: '#038' } }, left: 0, top: 0 }])
      .withMetadata({ orientation: 6, exif: { IFD0: { ImageDescription: marker } } })
      [format]({ lossless: true })
      .toBuffer();
    assert.equal(photo.includes(SECRET), true);

    const out = stripImageMetadata(photo, `image/${format}`);

    assert.equal(out.includes(SECRET), false);
    assert.equal((await sharp(out).metadata()).orientation, 6);
    const upright = (bytes: Buffer) => sharp(bytes).autoOrient().raw().toBuffer({ resolveWithObject: true });
    const [before, after] = [await upright(photo), await upright(out)];
    assert.deepEqual([after.info.width, after.info.height], [before.info.width, before.info.height]);
    assert.deepEqual(after.data, before.data);
    assert.deepEqual(stripImageMetadata(out, `image/${format}`), out);
  });
}

test('a private paper that is not a readable picture is kept byte for byte', () => {
  const pdf = Buffer.from('%PDF-1.4 ' + SECRET.toString('latin1'));
  const cut = jpeg(exifPayload(6, true)).subarray(0, 30);

  assert.equal(stripPaperMetadata(pdf, 'application/pdf'), pdf);
  assert.equal(stripPaperMetadata(cut, 'image/jpeg'), cut);
  assert.equal(stripPaperMetadata(pdf, 'image/gif'), pdf);
  assert.equal(stripPaperMetadata(jpeg(exifPayload(1, true)), 'Image/JPEG; q=1').includes(SECRET), false);
});
