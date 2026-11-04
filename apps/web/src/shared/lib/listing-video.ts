/** What a listing video may be; the API checks the same. */
export const LISTING_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;
export const LISTING_VIDEO_MAX_BYTES = 50 * 1024 * 1024;

/** What a voice-over may be; the API checks the same. */
export const VOICE_OVER_TYPES = ['audio/webm', 'audio/mp4', 'audio/mpeg'] as const;
export const VOICE_OVER_MAX_BYTES = 10 * 1024 * 1024;
/** A recording stops itself here: long enough to walk through a home, short enough to listen to. */
export const VOICE_OVER_MAX_SECONDS = 180;

/**
 * The type to send for an audio file or recording, or null if it cannot be a
 * voice-over. Recorders add codecs ("audio/webm;codecs=opus") and Macs call
 * M4A files "audio/x-m4a"; the API wants the plain names.
 */
export function voiceOverType(type: string): (typeof VOICE_OVER_TYPES)[number] | null {
  const plain = type.split(';')[0]!.trim().toLowerCase();
  const named = plain === 'audio/x-m4a' || plain === 'audio/m4a' ? 'audio/mp4' : plain === 'audio/mp3' ? 'audio/mpeg' : plain;
  return (VOICE_OVER_TYPES as readonly string[]).includes(named) ? (named as (typeof VOICE_OVER_TYPES)[number]) : null;
}

/** The file as the API will accept it, or a sentence saying why not. */
export function asVoiceOver(file: File): File | string {
  const type = voiceOverType(file.type);
  if (type === null) return 'Choose an MP3, M4A or WebM audio file.';
  if (file.size > VOICE_OVER_MAX_BYTES) return 'A voice-over can be up to 10MB. Try a shorter one.';
  return type === file.type ? file : new File([file], file.name, { type });
}
