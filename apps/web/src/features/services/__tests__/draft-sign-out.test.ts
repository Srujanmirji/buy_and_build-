import { expect, test } from 'vitest';
import { clearSession, clearTabDrafts } from '../../../shared/stores/session.store';

test('sign-out removes a kept business sign-up draft', () => {
  sessionStorage.setItem('buybuild-professional-draft:user-1:provider', '{}');

  clearTabDrafts();

  expect(sessionStorage.getItem('buybuild-professional-draft:user-1:provider')).toBeNull();
});

test('a kept business form outlives an expired session and goes on sign-out', () => {
  const key = 'buybuild-professional-draft:user-1:provider';
  localStorage.setItem(key, '{}');

  clearSession({ keepSellerDraft: true });
  expect(localStorage.getItem(key)).toBe('{}');

  clearSession();
  expect(localStorage.getItem(key)).toBeNull();
});
