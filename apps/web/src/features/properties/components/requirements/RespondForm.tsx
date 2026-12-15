import { useRef, useState } from 'react';
import type { RequirementResponseResult } from '@buybuild/contracts/types';
import { ApiError } from '../../../../shared/api/problem';
import { respondToRequirement } from '../../../../shared/api/requirements.api';
import { TextArea, TextField } from '../post/PostFields';
import { LISTING_CODE_MAX, MESSAGE_MAX } from '../../requirement-form';

/** The problems a response can run into that mean the list is out of date, not that the text is wrong. */
export const STALE_CODES = ['ALREADY_RESPONDED', 'REQUIREMENT_NOT_FOUND'];

interface RespondFormProps {
  requirementId: string;
  onResponded: (result: RequirementResponseResult) => void;
  /** The requirement is gone or already answered: the list should be fetched again. */
  onStale: (message: string) => void;
  onCancel: () => void;
}

/** A lister's answer to one requirement: a message, and optionally one of their own live listings. */
export function RespondForm({ requirementId, onResponded, onStale, onCancel }: RespondFormProps) {
  const [message, setMessage] = useState('');
  const [listingCode, setListingCode] = useState('');
  const [error, setError] = useState('');
  const [failure, setFailure] = useState('');
  const [isSending, setIsSending] = useState(false);
  const sendingRef = useRef(false);

  const submit = async () => {
    if (sendingRef.current) return;
    setFailure('');
    const text = message.trim();
    if (!text) {
      setError('Write a message for the buyer.');
      return;
    }
    if (text.length > MESSAGE_MAX) {
      setError(`Keep the message under ${MESSAGE_MAX} characters.`);
      return;
    }
    setError('');
    sendingRef.current = true;
    setIsSending(true);
    try {
      const code = listingCode.trim();
      onResponded(await respondToRequirement(requirementId, { message: text, ...(code ? { listingCode: code } : {}) }));
    } catch (cause: unknown) {
      const text = cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
      if (cause instanceof ApiError && cause.code && STALE_CODES.includes(cause.code)) onStale(text);
      else setFailure(text);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const id = `respond-${requirementId}`;
  return (
    <form
      className="requirements-respond"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextArea
        id={`${id}-message`}
        label="Your message"
        rows={4}
        maxLength={MESSAGE_MAX}
        value={message}
        onChange={setMessage}
        error={error}
      />
      <TextField
        id={`${id}-listing`}
        label="One of your listings that fits (code)"
        optional
        maxLength={LISTING_CODE_MAX}
        value={listingCode}
        onChange={setListingCode}
        hint="It must be one of your own live listings."
      />
      <p className="property-post-hint">
        Phone numbers, emails and links in your message are removed. The buyer is told someone responded and sees your name and
        message. If they chose to share their number, you see it as soon as you respond.
      </p>
      {failure ? (
        <p className="property-post-error" role="alert">
          {failure}
        </p>
      ) : null}
      <div className="requirements-actions">
        <button type="submit" data-tone="primary" disabled={isSending} aria-disabled={isSending}>
          {isSending ? 'Sending…' : 'Send response'}
        </button>
        <button type="button" onClick={onCancel} disabled={isSending}>
          Cancel
        </button>
      </div>
    </form>
  );
}
