/** What a listing video may be; the API checks the same. */
export const LISTING_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;
export const LISTING_VIDEO_MAX_BYTES = 50 * 1024 * 1024;

/** What a voice-over may be: MP3, M4A or WebM audio, up to 10MB; the API checks the same. */
export const LISTING_VOICE_OVER_TYPES = ['audio/mpeg', 'audio/mp4', 'audio/webm'] as const;
export const LISTING_VOICE_OVER_MAX_BYTES = 10 * 1024 * 1024;
