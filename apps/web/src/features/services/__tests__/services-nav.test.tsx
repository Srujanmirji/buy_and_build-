import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ReferenceServicesNav } from '../components/ReferenceServices';

const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ReferenceServicesNav />
    </MemoryRouter>,
  );

const providers = () => screen.getByRole('link', { name: 'Service providers' });
const experts = () => screen.getByRole('link', { name: 'Expert advisors' });

describe('services directory switch', () => {
  it('marks the directory itself as the current page', () => {
    at('/services/experts');
    expect(experts()).toHaveAttribute('aria-current', 'page');
    expect(providers()).not.toHaveAttribute('aria-current');
  });

  it('keeps Service providers highlighted on a provider profile', () => {
    at('/services/EXAMPLE-1');
    expect(providers()).toHaveClass('active');
    expect(providers()).toHaveAttribute('aria-current', 'true');
    expect(experts()).not.toHaveClass('active');
  });

  it('keeps Expert advisors highlighted on an expert profile', () => {
    at('/services/experts/EXAMPLE-E1');
    expect(experts()).toHaveClass('active');
    expect(providers()).not.toHaveClass('active');
  });
});
