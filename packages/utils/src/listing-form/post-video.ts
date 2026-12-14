/** What a listing video may be; the API checks the same. */
export const LISTING_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;
export const LISTING_VIDEO_MAX_BYTES = 50 * 1024 * 1024;

/** What a voice-over may be: MP3, M4A or WebM audio, up to 10MB; the API checks the same. */
export const LISTING_VOICE_OVER_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/webm'] as const;
export const LISTING_VOICE_OVER_MAX_BYTES = 10 * 1024 * 1024;

const megabytes = (bytes: number) => Math.round(bytes / 1024 / 1024);

/** Why a picked video cannot go on a listing, or '' when it can. */
export function videoProblem(file: { type: string; size: number }): string {
  if (!(LISTING_VIDEO_TYPES as readonly string[]).includes(file.type)) return 'Choose an MP4 or WebM video.';
  if (file.size > LISTING_VIDEO_MAX_BYTES) {
    return `That video is ${megabytes(file.size)}MB. The limit is 50MB; a shorter clip will fit.`;
  }
  return '';
}

/** Why a picked voice-over cannot go on a listing, or '' when it can. */
export function voiceOverProblem(file: { type: string; size: number }): string {
  if (!(LISTING_VOICE_OVER_TYPES as readonly string[]).includes(file.type)) return 'Choose an MP3, M4A or WebM recording.';
  if (file.size > LISTING_VOICE_OVER_MAX_BYTES) {
    return `That recording is ${megabytes(file.size)}MB. The limit is 10MB; a shorter one will fit.`;
  }
  return '';
}
