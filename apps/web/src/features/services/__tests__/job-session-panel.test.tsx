import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ServiceJob } from '@buybuild/contracts/types';
import { JobSessionPanel } from '../components/JobSessionPanel';
import { mutateService, serviceCall } from '../services.api';

vi.mock('../services.api', () => ({
  serviceCall: vi.fn(),
  mutateService: vi.fn(),
  fieldClass: '',
}));

test('a send error stays through a reload until it is dismissed', async () => {
  vi.mocked(serviceCall).mockResolvedValue({ meetingUrl: null, messages: [] });
  vi.mocked(mutateService).mockRejectedValue(new Error('Message not sent.'));
  const user = userEvent.setup();
  render(
    <JobSessionPanel
      job={
        { id: 'job-1', niche: 'general', viewerRole: 'customer', status: 'accepted' } as ServiceJob
      }
    />,
  );

  await user.click(screen.getByText('Private job messages'));
  await user.type(await screen.findByLabelText('Message'), 'Hello');
  await user.click(screen.getByRole('button', { name: 'Send job message' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Message not sent.');

  const loads = vi.mocked(serviceCall).mock.calls.length;
  await user.click(screen.getByRole('button', { name: 'Refresh conversation' }));
  await vi.waitFor(() => expect(vi.mocked(serviceCall).mock.calls.length).toBeGreaterThan(loads));
  expect(screen.getByRole('alert')).toHaveTextContent('Message not sent.');

  await user.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
