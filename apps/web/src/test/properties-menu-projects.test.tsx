import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { PropertiesMegaMenu } from '../app/layouts/PropertiesMegaMenu';

function Address() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

describe('project links in the Properties menu', () => {
  it.each([
    ['New Projects', '/properties/projects'],
    ['Projects in Navi Mumbai', '/properties/projects?city=Navi%20Mumbai'],
  ])('%s opens the projects page', (name, address) => {
    render(
      <MemoryRouter>
        <PropertiesMegaMenu selectedCity="Navi Mumbai" isOpen onClose={() => undefined} />
        <Address />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name }));

    expect(screen.getByRole('status')).toHaveTextContent(address);
  });
});
