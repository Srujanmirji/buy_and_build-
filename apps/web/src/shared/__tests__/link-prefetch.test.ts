import { renderHook } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as account from '../../features/account/routes/AccountLayout';
import * as accountOverview from '../../features/account/routes/AccountOverviewPage';
import * as auth from '../../features/auth/routes/AuthPage';
import * as materials from '../../features/materials/routes/MaterialsPage';
import * as premium from '../../features/premium/routes/PremiumPage';
import * as services from '../../features/services/routes/ServicesPage';
import * as support from '../../features/support/routes/SupportPage';
import { useLinkPrefetch } from '../lib/use-link-prefetch';

const prefetchWith = (connection?: object) => {
  vi.stubGlobal('navigator', { connection });
  return renderHook(() => useLinkPrefetch()).result.current;
};

describe('useLinkPrefetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches ahead on intent when the browser says nothing about the connection', () => {
    expect(prefetchWith(undefined)).toBe('intent');
    expect(prefetchWith({ saveData: false, effectiveType: '4g' })).toBe('intent');
  });

  it.each([{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }])(
    'does not fetch ahead for %o',
    (connection) => expect(prefetchWith(connection)).toBe('none'),
  );

  it('says none on the server', () => {
    function Probe() {
      return useLinkPrefetch();
    }
    expect(renderToString(createElement(Probe))).toBe('none');
  });

  it('has no data to fetch on the navigation pages that use it', () => {
    for (const page of [account, accountOverview, auth, materials, premium, services, support]) {
      expect(page).not.toHaveProperty('loader');
      expect(page).not.toHaveProperty('clientLoader');
    }
  });
});
