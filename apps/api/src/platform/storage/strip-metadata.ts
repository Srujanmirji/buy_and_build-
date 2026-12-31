import { crc32 } from 'node:zlib';

import { BadRequestError } from '../http/app-error.js';

/**
 * Removes what a phone writes into a photo besides the picture — above all, GPS.
 *
 * A listing keeps its exact address private and shows only the locality. A
 * photo taken in the living room carries the coordinates of that living room,
 * so publishing it unstripped publishes the address the listing hides.
 *
 * Done by walking the file's own structure rather than re-encoding it: no
 * image library, no quality loss, and the pixels are never touched. What goes:
 * EXIF, XMP, IPTC, MPF, text chunks, and anything after the end of the
 * picture (where phones append motion-photo video). What stays: everything needed to draw the
 * picture, colour profiles, and — rebuilt on its own — the EXIF orientation,
 * because without it a portrait phone photo lies on its side.
 *
 * Anything that does not parse as the type it claims is refused rather than
 * passed through: a file that hides its structure is a file whose metadata
 * cannot be vouched for. Private papers are the exception (stripPaperMetadata).
 */
export function stripImageMetadata(bytes: Buffer, contentType: string): Buffer {
  switch (contentType) {
    case 'image/jpeg':
      return stripJpeg(bytes);
    case 'image/png':
      return stripPng(bytes);
    case 'image/webp':
      return stripWebp(bytes);
    default:
      throw new BadRequestError('FILE_TYPE_NOT_ALLOWED', 'Photos must be JPEG, PNG or WebP.');
  }
}

function unreadable(): never {
  throw new BadRequestError('IMAGE_UNREADABLE', 'That photo could not be read. Try another one.');
}

/**
 * Far more parts than a real picture has: an 8MB PNG in the usual 8KB chunks
 * has a thousand, and a JPEG or WebP a few dozen.
 */
const MAX_PARTS = 10_000;
/** Each scan redraws the whole picture. A progressive JPEG has about ten. */
const MAX_SCANS = 100;

// ── JPEG ────────────────────────────────────────────────────────────────────

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0; // JFIF
const APP1 = 0xe1; // EXIF and XMP
const APP2 = 0xe2; // ICC profile, or MPF (the index of a second, GPS-tagged picture)
const APP14 = 0xee; // Adobe: says how CMYK/YCCK colours are to be read
const APP15 = 0xef;
const COM = 0xfe; // free-text comment

const ICC_PROFILE = Buffer.from('ICC_PROFILE\0', 'latin1');

/**
 * Whether a segment before the picture data is kept. APPn segments are on an
 * allowlist (JFIF, ICC colour, Adobe colour transform): the rest are EXIF, XMP,
 * MPF, IPTC and vendor blocks, any of which can carry a location.
 */
function keepsSegment(marker: number, payload: Buffer): boolean {
  if (marker === COM) return false;
  if (marker < APP0 || marker > APP15) return true;
  if (marker === APP2) return payload.subarray(0, ICC_PROFILE.length).equals(ICC_PROFILE);
  return marker === APP0 || marker === APP14;
}

/**
 * Where the entropy-coded data that starts at `from` ends: the next marker
 * that is not stuffing (FF00), a restart (FFD0-D7) or fill (FFFF).
 */
function scanEnd(bytes: Buffer, from: number): number {
  for (let at = from; at < bytes.length - 1; at += 1) {
    if (bytes[at] !== 0xff) continue;
    const following = bytes[at + 1] as number;
    if (following === 0x00 || following === 0xff || (following >= 0xd0 && following <= 0xd7))
      continue;
    return at;
  }
  return unreadable(); // no EOI: a cut-off file, or one hiding what follows
}

function stripJpeg(bytes: Buffer): Buffer {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) unreadable();

  const kept: Buffer[] = [bytes.subarray(0, 2)];
  let orientation: number | null = null;
  let offset = 2;
  let scans = 0;
  let sawEnd = false;

  for (let part = 0; offset < bytes.length; part += 1) {
    if (part >= MAX_PARTS) unreadable();
    if (bytes[offset] !== 0xff) unreadable();

    // Fill bytes: any number of 0xFF may precede a marker.
    let markerAt = offset;
    while (bytes[markerAt + 1] === 0xff) markerAt += 1;
    const marker = bytes[markerAt + 1];
    if (marker === undefined) unreadable();

    // Restart markers and TEM stand alone, with no length.
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(bytes.subarray(markerAt, markerAt + 2));
      offset = markerAt + 2;
      continue;
    }

    if (marker === EOI) {
      // The picture ends here. Phones append more after it — an MPF second
      // picture with its own EXIF, a motion-photo MP4 with a location atom.
      kept.push(bytes.subarray(markerAt, markerAt + 2));
      sawEnd = true;
      break;
    }

    if (markerAt + 4 > bytes.length) unreadable();
    const length = bytes.readUInt16BE(markerAt + 2);
    const end = markerAt + 2 + length;
    if (length < 2 || end > bytes.length) unreadable();

    if (marker === SOS) {
      scans += 1;
      if (scans > MAX_SCANS) unreadable();
      // The scan header and its compressed data. A progressive JPEG has
      // several scans, with tables between them, so the walk resumes after.
      const dataEnd = scanEnd(bytes, end);
      kept.push(bytes.subarray(markerAt, dataEnd));
      offset = dataEnd;
      continue;
    }

    const payload = bytes.subarray(markerAt + 4, end);
    if (marker === APP1) orientation ??= exifOrientation(payload);
    if (keepsSegment(marker, payload)) kept.push(bytes.subarray(markerAt, end));
    offset = end;
  }
  if (!sawEnd) unreadable();

  if (orientation !== null && orientation !== 1) {
    // Straight after SOI, where EXIF is expected to sit.
    kept.splice(1, 0, orientationOnlyExif(orientation));
  }

  return Buffer.concat(kept);
}

/** The orientation tag from an EXIF APP1 payload, or null if it has none. */
function exifOrientation(payload: Buffer): number | null {
  return payload.toString('latin1', 0, 6) === 'Exif\0\0'
    ? tiffOrientation(payload.subarray(6))
    : null;
}

/** The orientation tag from the TIFF block EXIF is written in, or null if it has none. */
function tiffOrientation(tiff: Buffer): number | null {
  if (tiff.length < 8) return null;
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;

  const little = order === 'II';
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));

  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return null;

  const entries = u16(ifd);
  for (let index = 0; index < entries; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** A complete APP1 segment holding one IFD with one tag: orientation. */
function orientationOnlyExif(orientation: number): Buffer {
  const payload = Buffer.concat([
    Buffer.from('Exif\0\0', 'latin1'),
    orientationOnlyTiff(orientation),
  ]);
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = APP1;
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

function orientationOnlyTiff(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1'); // big-endian
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 straight after the header
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14); // count
  tiff.writeUInt16BE(orientation, 18); // value, left-aligned in the 4-byte slot
  tiff.writeUInt32BE(0, 22); // no next IFD
  return tiff;
}

// ── PNG ─────────────────────────────────────────────────────────────────────

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Chunks that hold metadata rather than picture. Text chunks can carry XMP. */
const PNG_DROPPED = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(bytes: Buffer): Buffer {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) unreadable();

  const kept: Buffer[] = [PNG_SIGNATURE];
  let orientation: number | null = null;
  let offset = 8;
  let sawEnd = false;

  for (let part = 0; offset < bytes.length; part += 1) {
    if (part >= MAX_PARTS) unreadable();
    if (offset + 12 > bytes.length) unreadable();
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (end > bytes.length) unreadable();

    if (type === 'eXIf') orientation ??= tiffOrientation(bytes.subarray(offset + 8, end - 4));
    if (!PNG_DROPPED.has(type)) kept.push(bytes.subarray(offset, end));
    offset = end;
    if (type === 'IEND') {
      sawEnd = true;
      break;
    }
  }

  if (!sawEnd) unreadable();
  // Straight after IHDR: it must come before the picture data.
  if (orientation !== null && orientation !== 1)
    kept.splice(2, 0, pngChunk('eXIf', orientationOnlyTiff(orientation)));
  return Buffer.concat(kept);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 'latin1');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  return chunk;
}

// ── WebP ────────────────────────────────────────────────────────────────────

const VP8X_EXIF_FLAG = 0x08;
const VP8X_XMP_FLAG = 0x04;

function stripWebp(bytes: Buffer): Buffer {
  if (
    bytes.length < 12 ||
    bytes.toString('latin1', 0, 4) !== 'RIFF' ||
    bytes.toString('latin1', 8, 12) !== 'WEBP'
  ) {
    unreadable();
  }

  const kept: Buffer[] = [];
  let extended: Buffer | null = null;
  let orientation: number | null = null;
  let offset = 12;

  for (let part = 0; offset < bytes.length; part += 1) {
    if (part >= MAX_PARTS) unreadable();
    if (offset + 8 > bytes.length) unreadable();
    const fourcc = bytes.toString('latin1', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    // Chunks are padded to an even length; the pad byte is not in `size`.
    const end = offset + 8 + size + (size % 2);
    if (offset + 8 + size > bytes.length) unreadable();

    if (fourcc === 'VP8X') {
      // Copied, so the caller's buffer is left as it was.
      const chunk = Buffer.from(bytes.subarray(offset, Math.min(end, bytes.length)));
      chunk[8] = (chunk[8] ?? 0) & ~(VP8X_EXIF_FLAG | VP8X_XMP_FLAG);
      extended ??= chunk;
      kept.push(chunk);
    } else if (fourcc === 'EXIF') {
      const data = bytes.subarray(offset + 8, offset + 8 + size);
      // Written with or without the JPEG prefix.
      orientation ??= exifOrientation(data) ?? tiffOrientation(data);
    } else if (fourcc !== 'XMP ') {
      kept.push(bytes.subarray(offset, Math.min(end, bytes.length)));
    }
    offset = end;
  }

  if (extended && orientation !== null && orientation !== 1) {
    extended[8] = (extended[8] ?? 0) | VP8X_EXIF_FLAG;
    const tiff = orientationOnlyTiff(orientation);
    const head = Buffer.alloc(8);
    head.write('EXIF', 0, 'latin1');
    head.writeUInt32LE(tiff.length, 4);
    kept.push(head, tiff);
  }

  const body = Buffer.concat(kept);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}

/**
 * The type a picture's first bytes say it is, or the claimed one when they say
 * none. A browser takes the type from the file name, so a WebP renamed to .jpg
 * arrives as a JPEG. Only for photos that are re-encoded before storing: one
 * kept as sent is served under its claimed type, which has to be true.
 */
export function pictureType(bytes: Buffer, claimedType: string): string {
  if (bytes[0] === 0xff && bytes[1] === SOI) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  const isWebp =
    bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
  return isWebp ? 'image/webp' : claimedType;
}

/**
 * For private papers: a photo loses its hidden data; a PDF, or a picture that
 * cannot be read, is kept as sent.
 */
export function stripPaperMetadata(bytes: Buffer, contentType: string): Buffer {
  const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!type.startsWith('image/')) return bytes;
  try {
    return stripImageMetadata(bytes, type);
  } catch (error) {
    if (error instanceof BadRequestError) return bytes;
    throw error;
  }
}
