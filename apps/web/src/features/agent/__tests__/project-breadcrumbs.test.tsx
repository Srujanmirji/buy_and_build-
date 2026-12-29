import { expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AgentProjectFormPage } from '../routes/AgentProjectFormPage';

vi.mock('../components/layout/AgentWorkspaceShell', () => ({
  AgentWorkspaceShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

test('the project page shows where it sits, with the current page marked', () => {
  render(<AgentProjectFormPage />, { wrapper: MemoryRouter });
  const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));

  expect(trail.getByRole('link', { name: 'Agent dashboard' })).toHaveAttribute(
    'href',
    '/agent/dashboard',
  );
  expect(trail.getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/agent/projects');
  expect(trail.getByText('New project')).toHaveAttribute('aria-current', 'page');
  expect(screen.queryByText('← All projects')).not.toBeInTheDocument();
});
