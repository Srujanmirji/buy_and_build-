import { describe, expect, test } from 'vitest';
import { asVoiceOver, voiceOverType } from '../lib/listing-video';

describe('voice-over files', () => {
  test('recorder and Mac names become the plain types the API takes', () => {
    expect(voiceOverType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(voiceOverType('audio/x-m4a')).toBe('audio/mp4');
    expect(voiceOverType('audio/mpeg')).toBe('audio/mpeg');
    expect(voiceOverType('video/mp4')).toBeNull();
  });

  test('a file is renamed to its plain type, or refused with a reason', () => {
    const m4a = asVoiceOver(new File(['a'], 'tour.m4a', { type: 'audio/x-m4a' }));
    expect(typeof m4a !== 'string' && m4a.type).toBe('audio/mp4');
    expect(asVoiceOver(new File(['a'], 'x.wav', { type: 'audio/wav' }))).toMatch(
      /MP3, M4A or WebM/,
    );
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'long.mp3', {
      type: 'audio/mpeg',
    });
    expect(asVoiceOver(big)).toMatch(/up to 10MB/);
  });
});
