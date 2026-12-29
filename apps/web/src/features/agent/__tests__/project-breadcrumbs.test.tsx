import { expect, test, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import * as api from '../../../shared/api/projects.api';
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

test('a project that is still loading is not called a new one', () => {
  vi.spyOn(api, 'fetchMyProject').mockReturnValue(new Promise(() => {}));
  render(
    <MemoryRouter initialEntries={['/agent/projects/project-1']}>
      <Routes>
        <Route path="/agent/projects/:projectId" element={<AgentProjectFormPage />} />
      </Routes>
    </MemoryRouter>,
  );

  const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
  expect(trail.getByText('Project')).toHaveAttribute('aria-current', 'page');
});
