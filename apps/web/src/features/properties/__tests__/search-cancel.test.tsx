import { afterEach, expect, test, vi } from 'vitest';
import { act, render, renderHook } from '@testing-library/react';
import { EMPTY_DRAFT } from '@buybuild/utils/listing-form/post-property';
import * as listings from '../../../shared/api/listings-search.api';
import * as projects from '../../../shared/api/projects.api';
import { LocationStep } from '../components/post/LocationStep';
import { useListingSearch } from '../use-listing-search';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const never = () => new Promise<never>(() => undefined);

test('a newer listing search cancels the older one', () => {
  const search = vi.spyOn(listings, 'searchListings').mockImplementation(never);
  const { rerender } = renderHook(({ city }) => useListingSearch({ city }), {
    initialProps: { city: 'Hubballi' },
  });

  rerender({ city: 'Dharwad' });

  expect(search.mock.calls[0][2]?.aborted).toBe(true);
  expect(search.mock.calls[1][2]?.aborted).toBe(false);
});

test('typing on in the project name cancels the older search', () => {
  vi.useFakeTimers();
  const search = vi.spyOn(projects, 'searchProjects').mockImplementation(never);
  const step = (projectName: string) => (
    <LocationStep
      draft={{ ...EMPTY_DRAFT, city: 'Hubballi', projectName }}
      errors={{}}
      update={vi.fn()}
    />
  );
  const { rerender } = render(step('La'));
  act(() => vi.advanceTimersByTime(250));

  rerender(step('Lake'));

  expect(search.mock.calls[0][2]?.aborted).toBe(true);
});
