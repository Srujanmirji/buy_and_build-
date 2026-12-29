import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OwnProject } from '@buybuild/contracts/types';
import { ProjectReviewQueue } from '../components/ProjectReviewQueue';

const RERA = 'PRM/KA/RERA/1251/309/PR/221018/005324';

const project = (changes: Partial<OwnProject> = {}): OwnProject => ({
  id: '11111111-1111-4111-8111-111111111111',
  projectCode: 'PRJ-2026-000001',
  status: 'pending_review',
  name: 'Sky Gardens',
  description: '',
  constructionStatus: 'under_construction',
  localityPublic: 'Vidyanagar',
  city: 'Hubballi',
  state: 'Karnataka',
  bedrooms: [2],
  builderName: 'Acme Homes',
  builderSlug: 'acme-homes',
  builder: {
    id: '22222222-2222-4222-8222-222222222222',
    slug: 'acme-homes',
    name: 'Acme Homes',
    description: '',
    isVerified: false,
  },
  amenities: [],
  configurations: [],
  media: [],
  listingCodes: [],
  reraNumber: RERA,
  reraState: 'Karnataka',
  isReraVerified: false,
  updatedAt: '2026-12-16T00:00:00.000Z',
  ...changes,
});

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers the queue with each list in turn (the last one repeats), and staff actions with `act`. */
function serve(queues: OwnProject[][], act: (url: string) => Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/admin/queue')) return answer(queues.length > 1 ? queues.shift() : queues[0]);
    return act(url);
  });
}

const box = (name: RegExp) => screen.getByRole('checkbox', { name });

afterEach(() => vi.restoreAllMocks());

it('sends the number and state that were on screen', async () => {
  const fetch = serve([[project()]], () => answer(project({ isReraVerified: true })));
  render(<ProjectReviewQueue />);

  await userEvent.click(await screen.findByRole('checkbox', { name: /checked on the register/i }));

  await waitFor(() => expect(box(/checked on the register/i)).toBeChecked());
  const [url, init] = fetch.mock.calls.at(-1)!;
  expect(String(url)).toBe('/v1/projects/admin/11111111-1111-4111-8111-111111111111/rera-verified');
  expect(JSON.parse(String(init?.body))).toEqual({
    isVerified: true,
    reraNumber: RERA,
    reraState: 'Karnataka',
  });
});

it('says why, and stays unticked, when the builder has changed the number', async () => {
  serve([[project()]], () =>
    answer(
      {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'RERA_NUMBER_CHANGED',
        detail:
          'The builder changed the RERA number or state since you opened it. Reload and check again.',
      },
      409,
    ),
  );
  render(<ProjectReviewQueue />);

  await userEvent.click(await screen.findByRole('checkbox', { name: /checked on the register/i }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Reload and check again');
  expect(box(/checked on the register/i)).not.toBeChecked();
});

it.each([
  ['number', { reraNumber: `${RERA}9` }],
  ['state', { reraState: 'Goa' }],
])('drops the tick when a refresh brings a changed %s', async (_what, change) => {
  const other = project({
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Lake View',
    reraNumber: 'LAKE/1',
  });
  serve([[other, project({ isReraVerified: true })], [project(change)]], () => answer(other));
  render(<ProjectReviewQueue />);
  expect(await screen.findByRole('checkbox', { name: new RegExp(RERA) })).toBeChecked();

  // Deciding on another project reloads the queue.
  await userEvent.click(screen.getAllByRole('button', { name: 'Approve and publish' })[0]!);

  await waitFor(() => expect(screen.queryByText('Lake View')).not.toBeInTheDocument());
  expect(box(/checked on the register/i)).not.toBeChecked();
});

it('leaves project photos until they are near the screen', async () => {
  const media: OwnProject['media'] = [
    { id: '44444444-4444-4444-8444-444444444444', kind: 'photo', url: '/photo.jpg', isCover: true },
  ];
  serve([[project({ media })]], () => answer(project()));
  const { container } = render(<ProjectReviewQueue />);

  await screen.findByRole('button', { name: 'Approve and publish' });
  expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');
});
