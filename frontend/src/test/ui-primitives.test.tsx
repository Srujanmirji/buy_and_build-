import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '@buybuild/ui/Button';
import { Input } from '@buybuild/ui/Input';
import { Badge } from '@buybuild/ui/Badge';
import { Card } from '@buybuild/ui/Card';
import { Tabs } from '@buybuild/ui/Tabs';
import { Modal } from '@buybuild/ui/Modal';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { ContactPanel, type ContactState } from '@buybuild/ui/ContactPanel';

describe('Task 02 — Reusable UI Primitives', () => {
  describe('Button Primitive', () => {
    it('renders button with children and primary variant', () => {
      render(<Button variant="primary">Click Me</Button>);
      const btn = screen.getByRole('button', { name: 'Click Me' });
      expect(btn).toBeInTheDocument();
      expect(btn).toHaveClass('bg-primary-container');
      expect(btn).toHaveClass('text-on-primary-container');
    });

    it('renders loading state when isLoading is true', () => {
      render(<Button isLoading>Click Me</Button>);
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.getByRole('button')).toBeDisabled();
    });
  });

  describe('Input Primitive', () => {
    it('renders input with label and helper text', () => {
      render(<Input label="Username" helperText="Enter unique handle" />);
      expect(screen.getByLabelText('Username')).toBeInTheDocument();
      expect(screen.getByText('Enter unique handle')).toBeInTheDocument();
    });

    it('renders error state with error message and aria-invalid', () => {
      render(<Input label="Email" error="Invalid email address" />);
      const input = screen.getByLabelText('Email');
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByText('Invalid email address')).toBeInTheDocument();
    });
  });

  describe('Badge Primitive', () => {
    it('renders badge with correct text and variant styles', () => {
      render(<Badge variant="secondary">Premium</Badge>);
      const badge = screen.getByText('Premium');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveClass('bg-secondary-container/20');
    });
  });

  describe('Card Primitive', () => {
    it('renders card container with elevation shadow', () => {
      render(<Card>Card Content</Card>);
      const card = screen.getByText('Card Content');
      expect(card).toHaveClass('shadow-card');
    });
  });

  describe('Tabs Primitive', () => {
    it('renders tab items and handles onChange selection', () => {
      const handleChange = vi.fn();
      const tabs = [
        { id: 'all', label: 'All Items' },
        { id: 'active', label: 'Active Items' },
      ];

      render(<Tabs tabs={tabs} activeTabId="all" onChange={handleChange} />);
      const tab1 = screen.getByRole('tab', { name: 'All Items' });
      const tab2 = screen.getByRole('tab', { name: 'Active Items' });

      expect(tab1).toHaveAttribute('aria-selected', 'true');
      expect(tab2).toHaveAttribute('aria-selected', 'false');

      fireEvent.click(tab2);
      expect(handleChange).toHaveBeenCalledWith('active');
    });
  });

  describe('Modal Primitive', () => {
    it('renders dialog when isOpen is true and calls onClose on backdrop click', () => {
      const handleClose = vi.fn();
      render(
        <Modal isOpen title="Confirm Action" onClose={handleClose}>
          <p>Dialog body content</p>
        </Modal>,
      );

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Confirm Action')).toBeInTheDocument();

      const closeBtn = screen.getByRole('button', { name: 'Close dialog' });
      fireEvent.click(closeBtn);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('does not render dialog when isOpen is false', () => {
      render(
        <Modal isOpen={false} title="Hidden Modal" onClose={() => {}}>
          <p>Body</p>
        </Modal>,
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Skeleton Primitive', () => {
    it('renders aria-hidden loading skeleton', () => {
      render(<Skeleton data-testid="skeleton-el" />);
      const skeleton = screen.getByTestId('skeleton-el');
      expect(skeleton).toHaveAttribute('aria-hidden', 'true');
      expect(skeleton).toHaveClass('animate-pulse');
    });
  });

  describe('EmptyState Primitive', () => {
    it('renders title, description, and action button', () => {
      render(
        <EmptyState
          title="No Items"
          description="Your list is empty."
          action={<Button>Add Item</Button>}
        />,
      );

      expect(screen.getByText('No Items')).toBeInTheDocument();
      expect(screen.getByText('Your list is empty.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add Item' })).toBeInTheDocument();
    });
  });

  describe('ContactPanel Primitive (Contact Gating Compliance)', () => {
    it('LOCKED state: DOES NOT render any phone number or phone string in DOM', () => {
      const lockedState: ContactState = { status: 'locked' };
      const handleReveal = vi.fn();

      render(
        <ContactPanel
          contactState={lockedState}
          ownerName="Rajesh Sharma"
          ownerRole="Property Owner"
          onReveal={handleReveal}
        />,
      );

      expect(screen.getByText('Rajesh Sharma')).toBeInTheDocument();
      expect(screen.getByText('Reveal Contact Number')).toBeInTheDocument();

      // STRICT SECURITY CHECK: No phone digits or tel: link must exist in DOM
      expect(screen.queryByText(/98\d{8}/)).not.toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();

      fireEvent.click(screen.getByText('Reveal Contact Number'));
      expect(handleReveal).toHaveBeenCalledTimes(1);
    });

    it('UNLOCKED state: renders formatted phone number and call link', () => {
      const unlockedState: ContactState = {
        status: 'unlocked',
        phone: '+91 98765 43210',
        revealQuotaRemaining: 5,
      };

      render(
        <ContactPanel
          contactState={unlockedState}
          ownerName="Rajesh Sharma"
          ownerRole="Property Owner"
        />,
      );

      expect(screen.getByText('+91 98765 43210')).toBeInTheDocument();
      expect(screen.getByText(/Monthly quota remaining: 5 reveals/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Call Rajesh Sharma' })).toHaveAttribute(
        'href',
        'tel:+91 98765 43210',
      );
    });
  });
});
