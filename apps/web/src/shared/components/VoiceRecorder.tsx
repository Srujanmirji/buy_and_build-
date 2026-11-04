import { useEffect, useRef, useState } from 'react';
import { VOICE_OVER_MAX_SECONDS, asVoiceOver } from '../lib/listing-video';

type State = { state: 'idle' } | { state: 'asking' } | { state: 'recording'; seconds: number };

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Records a voice-over with the browser's own recorder. Hidden where the
 * browser has none, so the file picker beside it is the way in.
 */
export function VoiceRecorder({
  onRecorded,
  onProblem,
  disabled,
  className,
}: {
  onRecorded: (file: File) => void;
  onProblem: (message: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [status, setStatus] = useState<State>({ state: 'idle' });
  const [canRecord, setCanRecord] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);

  // After the first render: the server has no recorder, and the two must agree.
  useEffect(() => {
    setCanRecord(
      typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
    );
  }, []);

  // Release the microphone if the page closes mid-recording.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()), []);

  const isRecording = status.state === 'recording';
  useEffect(() => {
    if (!isRecording) return;
    let seconds = 0;
    const tick = setInterval(() => {
      seconds += 1;
      setStatus({ state: 'recording', seconds });
      if (seconds >= VOICE_OVER_MAX_SECONDS && recorder.current?.state === 'recording')
        recorder.current.stop();
    }, 1000);
    return () => clearInterval(tick);
  }, [isRecording]);

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };

  const start = async () => {
    onProblem('');
    setStatus({ state: 'asking' });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setStatus({ state: 'idle' });
      onProblem(
        'The microphone is blocked. Allow it for this site, or choose an audio file instead.',
      );
      return;
    }
    const next = new MediaRecorder(stream);
    const parts: Blob[] = [];
    next.ondataavailable = (event) => parts.push(event.data);
    next.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setStatus({ state: 'idle' });
      const type = next.mimeType || parts[0]?.type || 'audio/webm';
      const file = asVoiceOver(
        new File(parts, `voice-over.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }),
      );
      if (typeof file === 'string') onProblem(file);
      else onRecorded(file);
    };
    recorder.current = next;
    next.start();
    setStatus({ state: 'recording', seconds: 0 });
  };

  if (!canRecord) return null;

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={disabled || status.state === 'asking'}
        aria-pressed={isRecording}
        onClick={() => (isRecording ? stop() : void start())}
      >
        {isRecording ? `Stop recording (${clock(status.seconds)})` : 'Record a voice-over'}
      </button>
      {isRecording ? (
        <span role="status">Recording. It stops by itself at {clock(VOICE_OVER_MAX_SECONDS)}.</span>
      ) : null}
    </>
  );
}
