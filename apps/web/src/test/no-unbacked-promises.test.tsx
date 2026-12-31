import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AboutPage } from '../features/legal/routes/AboutPage';
import { SupportPage } from '../features/support/routes/SupportPage';
import { LoginForm } from '../features/auth/components/LoginForm';
import { ProfileForm } from '../features/account/components/ProfileForm';
import { MaterialProductDetailPage } from '../features/materials/routes/MaterialProductDetailPage';
import { SellerOnboardingLanding } from '../features/seller/components/SellerOnboardingLanding';
import { AgentIntroPage } from '../features/agent/routes/AgentIntroPage';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../features/legal/legal-content';

/**
 * Cashfree's review checks that the site matches its refund and shipping
 * policies. These claims have nothing behind them: there is no live tracking,
 * no bulk rebate, no 60-minute delivery, and who delivers is not decided.
 */
vi.mock('../shared/api/support.api');
vi.mock('../features/account/profile.api', () => ({
  fetchProfile: vi.fn().mockResolvedValue({
    id: 'user-1',
    phone: '+919845012345',
    fullName: 'Srujan',
    email: null,
    role: 'buyer',
    buyerRole: null,
    city: 'Hubballi',
    pincode: '580030',
    gstin: null,
    deliverySpeed: 'express',
    interestedCategories: [],
    whatsappNotifications: true,
    isOnboarded: true,
  }),
  updateProfile: vi.fn(),
}));
// The product page's delivery copy is shown with ordering on.
vi.mock('../shared/lib/materials-ordering', () => ({ MATERIALS_ORDERING: true }));
vi.mock('../shared/api/orders.api', async () => {
  const { facetsFrom, pagedFrom } = await import('./catalogue-page-mock');
  const fetchCatalogue = vi.fn().mockResolvedValue([
    {
      id: 'uuid-mat-101',
      skuCode: 'mat-101',
      name: 'OPC 53',
      category: 'cement',
      brand: 'UltraTech',
      specification: '50kg bag',
      pricePaise: 40000,
      mrpPaise: 44000,
      unit: 'bag',
      gstRateBp: 2800,
      inStock: true,
      minOrderQty: 5,
      imageUrl: null,
      badge: null,
      deliveryTime: null,
      isQrVerified: true,
      ratingCount: 10,
      averageRating: 4.8,
    },
  ]);
  return { fetchCatalogue, fetchCataloguePage: pagedFrom(fetchCatalogue), fetchCatalogueFacets: facetsFrom(fetchCatalogue) };
});

describe('claims the site cannot back', () => {
  it('help articles promise no live tracking and no bulk rebate', () => {
    render(
      <MemoryRouter>
        <SupportPage />
      </MemoryRouter>,
    );

    expect(
      screen.queryByText(/tracking|driver location|track (your )?material|orders & track/i),
    ).toBeNull();
    expect(screen.queryByText(/rebate|bulk discount/i)).toBeNull();
  });

  it('About does not say everyone is verified before they appear', () => {
    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Verified before visible/i)).toBeNull();
    expect(screen.queryByText(/after a one-time verification/i)).toBeNull();
    expect(
      screen.getByText(/owners and trade professionals can list straight away, without documents/i),
    ).toBeInTheDocument();
  });

  it('sign-in promises no 60-minute delivery', () => {
    render(<LoginForm onLoginSuccess={vi.fn()} />, { wrapper: MemoryRouter });

    expect(screen.queryByText(/60[\s-]?min/i)).toBeNull();
  });

  it('the profile still offers Express, without a time', async () => {
    render(<ProfileForm />);

    expect(await screen.findByRole('option', { name: 'Express' })).toBeInTheDocument();
    expect(screen.queryByText(/60[\s-]?min/i)).toBeNull();
  });

  it('a product does not say the seller delivers', async () => {
    render(
      <MemoryRouter initialEntries={['/materials/mat-101']}>
        <Routes>
          <Route path="/materials/:productId" element={<MaterialProductDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'OPC 53' })).toBeInTheDocument();
    expect(screen.queryByText(/by the seller|sellers who deliver/i)).toBeNull();
  });

  it('agent sign-in does not say listings go live on submit', () => {
    render(<LoginForm onLoginSuccess={vi.fn()} audience="agent" />, { wrapper: MemoryRouter });

    expect(screen.queryByText(/go live as soon as you submit/i)).toBeNull();
  });

  it('the seller landing makes no identity, Aadhaar or 24-hour promise for services', () => {
    render(
      <MemoryRouter>
        <SellerOnboardingLanding onStartSelling={vi.fn()} onContinueApplication={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Skill Verification|Aadhaar number|within 24/i)).toBeNull();
    expect(screen.getAllByText(/goes live as soon as you list/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/goes live as soon as you post/i)).toBeNull();
  });

  it('the seller landing and step state only what the form asks, and send services to Services', () => {
    const { container } = render(
      <MemoryRouter>
        <SellerOnboardingLanding onStartSelling={vi.fn()} onContinueApplication={vi.fn()} />
      </MemoryRouter>,
    );
    expect(container.textContent).not.toMatch(/cancelled cheque|Bank Proof|Professional Services|business PAN/i);
    expect(screen.getAllByRole('link', { name: /List it from Services/i })[0]).toHaveAttribute(
      'href',
      '/services/list-your-business',
    );
    expect(screen.getAllByText(/goes live as soon as you list/i).length).toBeGreaterThan(0);
  });

  it('the agent intro does not call buyers verified', () => {
    render(
      <MemoryRouter>
        <AgentIntroPage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/verified home buyers/i)).toBeNull();
  });

  it('the terms do not promise identity checks before every listing', () => {
    expect(JSON.stringify([PRIVACY_POLICY, TERMS_OF_SERVICE])).not.toMatch(
      /identity verification before listings are published/,
    );
  });
});
