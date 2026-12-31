/**
 * Takes the filming location out of a video or voice-over before it is
 * published, the way strip-metadata.ts does for photos.
 *
 * Phones write it into MP4/MOV files three ways: a `©xyz` box under udta, a
 * 3GPP `loci` box, and Apple's `com.apple.quicktime.location.ISO6709` entry
 * in a meta keys/ilst list. All sit in small boxes beside the picture.
 *
 * The file is never re-muxed and never loaded whole: only box headers and the
 * small metadata boxes are read, through bounded reads of the stored pieces.
 * A location box is neutralised where it lies — renamed `free` with its bytes
 * zeroed — so no byte moves and every chunk offset (stco/co64) stays right.
 *
 * WebM is left alone: its Matroska Tags are not inspected. WebM here is any
 * file the owner picked, so a tag such as RECORDING_LOCATION could survive;
 * phones film MP4/MOV, and WebM tools rarely write one.
 * MP3 keeps its ID3 tags in place but emptied: removing them would shift
 * every byte after, which means rewriting the whole file.
 */

import { BadRequestError } from '../http/app-error.js';

export interface MediaBytes {
  size: number;
  read(start: number, length: number): Promise<Buffer>;
  write(offset: number, bytes: Buffer): Promise<void>;
}

/** Where location was found and blanked, as [start, end) byte ranges. For tests and logs. */
export type Blanked = Array<[number, number]>;

export async function stripMediaLocation(media: MediaBytes, contentType: string): Promise<Blanked> {
  switch (contentType) {
    case 'video/mp4':
    case 'audio/mp4':
      return new BoxWalker(media).run();
    case 'audio/mpeg':
      return blankId3(media);
    default:
      return [];
  }
}

// ── ISO-BMFF (MP4, MOV, M4A) ────────────────────────────────────────────────

/** Boxes whose whole content is a location. */
const LOCATION_BOXES = new Set(['\xa9xyz', 'loci']);
/** Boxes that hold metadata boxes. Never mdia/stbl: those are the picture. */
const CONTAINERS = new Set(['moov', 'trak', 'udta']);
const APPLE_LOCATION_KEY = 'com.apple.quicktime.location';

/**
 * A box can cost a read from storage, and a location rewrites a stored piece.
 * A phone's video has a few dozen boxes and a handful of locations; a file over
 * either limit is refused, as one checked only in part could still say where.
 */
const MAX_BOXES = 512;
const MAX_LOCATIONS = 32;
const MAX_DEPTH = 8;
/** keys lists are a few hundred bytes; one bigger than this is not read. */
const MAX_KEYS_BYTES = 64 * 1024;
/**
 * Blanking is written in blocks aligned to the upload's 3MB pieces
 * (VIDEO_PIECE_BYTES), so on R2 each stored piece is fetched and put once.
 */
const WRITE_BLOCK = 3 * 1024 * 1024;
/** Boxes sit side by side and are small, so one read brings many. */
const READ_AHEAD = 64 * 1024;

function unreadable(): never {
  throw new BadRequestError('MEDIA_UNREADABLE', 'That file could not be read. Save a new copy of it and send that one.');
}

interface Box {
  start: number;
  end: number;
  type: string;
  /** Where the content starts, after the 8- or 16-byte header. */
  body: number;
}

class BoxWalker {
  private seen = 0;
  private readonly blanked: Blanked = [];
  private ahead: { start: number; bytes: Buffer } = { start: 0, bytes: Buffer.alloc(0) };

  constructor(private readonly media: MediaBytes) {}

  async run(): Promise<Blanked> {
    await this.walk(0, this.media.size, 0);
    return this.blanked;
  }

  /**
   * Bytes from the last read when they are in it. Blanking does not refresh
   * them: a blanked box is never read again.
   */
  private async read(start: number, length: number): Promise<Buffer> {
    const wanted = Math.min(length, this.media.size - start);
    const { ahead } = this;
    if (start < ahead.start || start + wanted > ahead.start + ahead.bytes.length) {
      const size = Math.min(Math.max(wanted, READ_AHEAD), this.media.size - start);
      this.ahead = { start, bytes: size > 0 ? await this.media.read(start, size) : Buffer.alloc(0) };
    }
    const from = start - this.ahead.start;
    return this.ahead.bytes.subarray(from, from + Math.max(wanted, 0));
  }

  /**
   * The boxes between `start` and `end`, read one at a time so the caller can
   * descend into each before the next sibling is read. A malformed one ends
   * the list: nothing past it can be trusted to be a box.
   */
  private async *children(start: number, end: number): AsyncGenerator<Box> {
    let at = start;
    while (at + 8 <= end) {
      this.seen += 1;
      if (this.seen > MAX_BOXES) unreadable();
      const head = await this.read(at, 16);
      if (head.length < 8) break;
      let size = head.readUInt32BE(0);
      const type = head.toString('latin1', 4, 8);
      let headerSize = 8;
      if (size === 1) {
        if (head.length < 16) break;
        size = Number(head.readBigUInt64BE(8));
        headerSize = 16;
      } else if (size === 0) {
        size = end - at; // runs to the end of its parent
      }
      if (size < headerSize || at + size > end) break;
      yield { start: at, end: at + size, type, body: at + headerSize };
      at += size;
    }
  }

  private async walk(start: number, end: number, depth: number): Promise<void> {
    if (depth > MAX_DEPTH) return;
    for await (const box of this.children(start, end)) {
      if (LOCATION_BOXES.has(box.type)) await this.free(box);
      else if (box.type === 'meta') await this.walkMeta(box, depth + 1);
      else if (CONTAINERS.has(box.type)) await this.walk(box.body, box.end, depth + 1);
      // A fragmented MP4 has thousands of moof/mdat boxes after moov, and they carry no location.
      if (depth === 0 && box.type === 'moov') return;
    }
  }

  /**
   * ISO meta is a full box (4 bytes of version and flags before its
   * children); QuickTime's is not. Its first child is always hdlr, which
   * tells them apart.
   */
  private async walkMeta(meta: Box, depth: number): Promise<void> {
    const peek = await this.read(meta.body, 8);
    const first = peek.toString('latin1', 4, 8) === 'hdlr' ? meta.body : meta.body + 4;
    const boxes: Box[] = [];
    for await (const box of this.children(first, meta.end)) boxes.push(box);

    const keys = boxes.find((box) => box.type === 'keys');
    const locationIndexes = keys ? await this.locationKeyIndexes(keys) : new Set<number>();

    for (const box of boxes) {
      if (LOCATION_BOXES.has(box.type)) await this.free(box);
      else if (box.type === 'ilst') await this.walkItems(box, locationIndexes);
      else if (CONTAINERS.has(box.type)) await this.walk(box.body, box.end, depth + 1);
    }
  }

  /** 1-based positions in an Apple keys list of every location key. */
  private async locationKeyIndexes(keys: Box): Promise<Set<number>> {
    const indexes = new Set<number>();
    if (keys.end - keys.body > MAX_KEYS_BYTES) return indexes;
    const body = await this.read(keys.body, keys.end - keys.body);
    if (body.length < 8) return indexes;

    const count = body.readUInt32BE(4);
    let at = 8;
    for (let index = 1; index <= count && at + 8 <= body.length; index += 1) {
      const size = body.readUInt32BE(at);
      if (size < 8 || at + size > body.length) break;
      if (body.toString('latin1', at + 8, at + size).startsWith(APPLE_LOCATION_KEY)) indexes.add(index);
      at += size;
    }
    return indexes;
  }

  /**
   * An ilst item is named by a key index (Apple) or a four-letter code
   * (iTunes). A location item's value is blanked; the item itself stays, so
   * the list still matches its keys.
   */
  private async walkItems(ilst: Box, locationIndexes: Set<number>): Promise<void> {
    for await (const item of this.children(ilst.body, ilst.end)) {
      const index = Buffer.from(item.type, 'latin1').readUInt32BE(0);
      if (LOCATION_BOXES.has(item.type)) {
        await this.free(item);
      } else if (locationIndexes.has(index)) {
        for await (const data of this.children(item.body, item.end)) {
          // data: 4 bytes of type, 4 of locale, then the value.
          if (data.type !== 'data') continue;
          if (this.blanked.length >= MAX_LOCATIONS) unreadable();
          const value = Math.min(data.body + 8, data.end);
          await blank(this.media, value, data.end);
          this.blanked.push([value, data.end]);
        }
      }
    }
  }

  /** Renamed `free` and emptied. Same size, so nothing after it moves. */
  private async free(box: Box): Promise<void> {
    if (this.blanked.length >= MAX_LOCATIONS) unreadable();
    const rename = Buffer.from('free', 'latin1');
    if (box.body === box.start + 8) {
      await blank(this.media, box.start + 4, box.end, rename);
    } else {
      // A 64-bit size sits between the type and the body and must stay.
      await this.media.write(box.start + 4, rename);
      await blank(this.media, box.body, box.end);
    }
    this.blanked.push([box.start, box.end]);
  }
}

/** Writes `head` at `start`, then zeros up to `end`, one aligned block per write. */
async function blank(media: MediaBytes, start: number, end: number, head = Buffer.alloc(0)): Promise<void> {
  for (let at = start; at < end; ) {
    const next = Math.min(end, (Math.floor(at / WRITE_BLOCK) + 1) * WRITE_BLOCK);
    const bytes = Buffer.alloc(next - at);
    if (at === start) head.copy(bytes, 0, 0, Math.min(head.length, bytes.length));
    await media.write(at, bytes);
    at = next;
  }
}

// ── MP3 ─────────────────────────────────────────────────────────────────────

const ID3V2_FOOTER_FLAG = 0x10;
const ID3V1_SIZE = 128;
const ID3V1_NO_GENRE = 0xff;

/**
 * An ID3v2 tag at the start keeps its header and becomes all padding (zero
 * bytes are valid padding); an ID3v1 tag at the end keeps "TAG" and loses its
 * fields. Players skip both as before; the comments, GEOB and
 * location-bearing frames are gone.
 */
async function blankId3(media: MediaBytes): Promise<Blanked> {
  const blanked: Blanked = [];
  const head = await media.read(0, 10);
  if (head.length === 10 && head.toString('latin1', 0, 3) === 'ID3') {
    // Sync-safe: seven bits per byte.
    const size = ((head[6]! & 0x7f) << 21) | ((head[7]! & 0x7f) << 14) | ((head[8]! & 0x7f) << 7) | (head[9]! & 0x7f);
    const end = Math.min(10 + size, media.size);
    // Flags cleared bar the footer's: no extended header, no unsynchronisation now. Size kept.
    await blank(media, 5, end, Buffer.from([head[5]! & ID3V2_FOOTER_FLAG, head[6]!, head[7]!, head[8]!, head[9]!]));
    blanked.push([10, end]);
  }

  if (media.size >= ID3V1_SIZE + 10) {
    const start = media.size - ID3V1_SIZE;
    if ((await media.read(start, 3)).toString('latin1') === 'TAG') {
      const fields = Buffer.alloc(ID3V1_SIZE - 3);
      fields[fields.length - 1] = ID3V1_NO_GENRE;
      await media.write(start + 3, fields);
      blanked.push([start + 3, media.size]);
    }
  }
  return blanked;
}
