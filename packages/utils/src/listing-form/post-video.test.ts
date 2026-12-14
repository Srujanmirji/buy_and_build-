import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LISTING_VIDEO_MAX_BYTES, videoProblem, voiceOverProblem } from './post-video.ts';

test('a video must be MP4 or WebM, up to 50MB', () => {
  assert.equal(videoProblem({ type: 'video/mp4', size: 1024 }), '');
  assert.equal(videoProblem({ type: 'video/webm', size: LISTING_VIDEO_MAX_BYTES }), '');
  assert.equal(videoProblem({ type: 'video/quicktime', size: 1024 }), 'Choose an MP4 or WebM video.');
  assert.equal(
    videoProblem({ type: 'video/mp4', size: 60 * 1024 * 1024 }),
    'That video is 60MB. The limit is 50MB; a shorter clip will fit.',
  );
});

test('a voice-over must be MP3, M4A or WebM audio, up to 10MB', () => {
  assert.equal(voiceOverProblem({ type: 'audio/mpeg', size: 1024 }), '');
  assert.equal(voiceOverProblem({ type: 'audio/wav', size: 1024 }), 'Choose an MP3, M4A or WebM recording.');
  assert.equal(
    voiceOverProblem({ type: 'audio/mp4', size: 12 * 1024 * 1024 }),
    'That recording is 12MB. The limit is 10MB; a shorter one will fit.',
  );
});
