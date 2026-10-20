import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDraft, getDraft, listDrafts, saveDraft } from '../agent-drafts.store';

describe('agent drafts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('treats a stored value that is not a list as no drafts, rather than crashing', () => {
    for (const value of ['{}', 'null', '"text"', '42']) {
      localStorage.setItem('buybuild_agent_drafts_v1', value);
      expect(listDrafts()).toEqual([]);
      expect(getDraft('anything')).toBeNull();
    }
  });

  it('says so when the browser refuses to keep a draft', () => {
    const draft = createDraft('sale');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    expect(() => saveDraft(draft)).toThrow('This browser would not save the draft.');
  });

  it('keeps a saved draft for the next visit', () => {
    const draft = createDraft('rent');
    saveDraft({ ...draft, basicDetails: { ...draft.basicDetails, title: 'Kept' } });

    expect(getDraft(draft.id)?.basicDetails.title).toBe('Kept');
  });
});
