import { expect, test } from 'vitest';
import { clearTabDrafts } from '../../../shared/stores/session.store';

test('sign-out removes a kept business sign-up draft', () => {
  sessionStorage.setItem('buybuild-professional-draft:user-1:provider', '{}');

  clearTabDrafts();

  expect(sessionStorage.getItem('buybuild-professional-draft:user-1:provider')).toBeNull();
});
