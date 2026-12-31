import { crc32 } from 'node:zlib';

import sharp from 'sharp';

/** The signature and the header chunk, which has to come first. */
const PNG_HEAD = 33;

/** A picture that opens, in more parts than any camera or editor writes. */
export async function pngInManyParts(): Promise<Buffer> {
  const png = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#336699' } })
    .png()
    .toBuffer();
  // A private chunk, which readers skip: no data, then its checksum.
  const part = Buffer.from('\0\0\0\0prVt\0\0\0\0', 'latin1');
  part.writeUInt32BE(crc32('prVt'), 8);
  return Buffer.concat([
    png.subarray(0, PNG_HEAD),
    ...Array<Buffer>(10_001).fill(part),
    png.subarray(PNG_HEAD),
  ]);
}
