/** Enough of a file's start to tell every signature below. */
export const SIGNATURE_BYTES = 12;

const startsWith = (head: Buffer, ...bytes: number[]) =>
  head.length >= bytes.length && bytes.every((byte, index) => head[index] === byte);

const isMp4 = (head: Buffer) => head.subarray(4, 8).toString('latin1') === 'ftyp';
const isWebm = (head: Buffer) => startsWith(head, 0x1a, 0x45, 0xdf, 0xa3);
/** An ID3 tag, or straight into an MPEG frame: eleven set bits. */
const isMp3 = (head: Buffer) =>
  startsWith(head, 0x49, 0x44, 0x33) || (head.length >= 2 && head[0] === 0xff && (head[1] & 0xe0) === 0xe0);

const SIGNATURES = new Map<string, (head: Buffer) => boolean>([
  ['video/mp4', isMp4],
  ['audio/mp4', isMp4],
  ['video/webm', isWebm],
  ['audio/webm', isWebm],
  ['audio/mpeg', isMp3],
]);

/** Whether a file beginning with `head` can be what its sender says it is. An unknown type never can. */
export function matchesSignature(contentType: string, head: Buffer): boolean {
  return SIGNATURES.get(contentType)?.(head) ?? false;
}
