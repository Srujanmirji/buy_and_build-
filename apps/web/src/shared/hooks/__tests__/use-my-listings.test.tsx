import { afterEach, expect, test, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import * as api from '../../api/listings.api';
import { useMyListings } from '../use-my-listings';

const ALL = Array.from({ length: 101 }, (_, index) => ({ id: `listing-${index}` }));

function Page() {
  const { listings, hasMore, reload, loadMore } = useMyListings();
  useEffect(() => void reload(), [reload]);
  return (
    <>
      <p>{listings?.length ?? 0} on screen</p>
      {hasMore && <button onClick={() => void loadMore()}>Show more</button>}
    </>
  );
}

const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
afterEach(() => {
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  vi.restoreAllMocks();
});

test('"Show more" pressed the moment it appears asks for the next page, not the first again', async () => {
  const fetchPage = vi
    .spyOn(api, 'fetchMyListingsPage')
    .mockImplementation(async (offset = 0) => ({ items: ALL.slice(offset, offset + 100) as never, total: ALL.length }));
  // As in a browser: React runs effects after the paint, not before the test looks.
  const { container } = render(<Page />);
  scope.IS_REACT_ACT_ENVIRONMENT = false;

  // Pressed as soon as the button is in the page, before any effect has run.
  const observer = new MutationObserver(() => {
    const button = container.querySelector('button');
    if (!button) return;
    observer.disconnect();
    button.click();
  });
  observer.observe(container, { childList: true, subtree: true });

  await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
  expect(fetchPage).toHaveBeenLastCalledWith(100);
  await waitFor(() => expect(container).toHaveTextContent('101 on screen'));
});
