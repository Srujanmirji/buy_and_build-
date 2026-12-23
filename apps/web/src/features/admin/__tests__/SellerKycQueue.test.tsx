import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import * as client from '../admin.api';
import { SellerKycQueue } from '../components/SellerKycQueue';

const SELLER = {
  id: 'seller-1',
  referenceNumber: 'BNB-SELLER-2026-1',
  status: 'submitted',
  sellerTypes: ['materials'],
  businessName: 'Dharwad Traders',
  businessType: null,
  gstin: null,
  primaryCity: null,
  aadhaarLast4: null,
  bankAccountLast4: null,
  applicantName: 'Asha',
  applicantPhone: '+919845012345',
  submittedAt: null,
};
const AGENT = {
  id: 'agent-1',
  referenceNumber: 'BNB-AGENT-2026-1',
  agentType: 'independent_agent' as const,
  status: 'submitted',
  primaryCity: null,
  aadhaarLast4: null,
  panLast4: null,
  displayName: 'Deshpande Realty',
  applicantName: null,
  applicantPhone: '+919845012346',
  submittedAt: null,
};

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(client, 'fetchSellerApplications').mockResolvedValue([SELLER]);
  vi.spyOn(client, 'fetchAgentApplications').mockResolvedValue([AGENT]);
  vi.spyOn(client, 'fetchApplicationDocuments').mockResolvedValue([]);
  vi.spyOn(client, 'fetchAgentApplicationDocuments').mockResolvedValue([]);
});

const cardOf = async (name: string) => (await screen.findByText(name)).closest('li')!;

it.each([
  ['seller', 'Dharwad Traders', 'reviewSellerApplication'],
  ['agent', 'Deshpande Realty', 'reviewAgentApplication'],
] as const)('a refused %s decision is explained on that application', async (_kind, name, review) => {
  vi.spyOn(client, review).mockRejectedValue(
    new Error('This applicant has deleted their account. Reject the application to clear it.'),
  );
  render(<SellerKycQueue showDesignations={false} />);

  const card = await cardOf(name);
  fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));

  expect(await within(card).findByRole('alert')).toHaveTextContent('has deleted their account');
  expect(screen.getAllByRole('alert')).toHaveLength(1);
});

it('a list that could not load says so under its own heading', async () => {
  vi.spyOn(client, 'fetchSellerApplications').mockRejectedValue(new Error('Sellers are down.'));
  render(<SellerKycQueue showDesignations={false} />);

  const sellers = screen.getByTestId('seller-applications');
  expect(await within(sellers).findByRole('alert')).toHaveTextContent('Sellers are down.');
  expect(within(sellers).queryByText('Loading…')).not.toBeInTheDocument();
  expect(await screen.findByText('Deshpande Realty')).toBeInTheDocument();
  expect(screen.getAllByRole('alert')).toHaveLength(1);

  vi.spyOn(client, 'fetchSellerApplications').mockResolvedValue([SELLER]);
  fireEvent.click(within(sellers).getByRole('button', { name: 'Try again' }));
  expect(await within(sellers).findByText('Dharwad Traders')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('an empty queue says nothing is waiting, not that nobody ever applied', async () => {
  vi.spyOn(client, 'fetchSellerApplications').mockResolvedValue([]);
  render(<SellerKycQueue showDesignations={false} />);

  expect(await screen.findByTestId('sellers-empty')).toHaveTextContent('No seller applications waiting for review.');
});
