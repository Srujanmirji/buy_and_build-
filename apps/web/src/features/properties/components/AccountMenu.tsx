import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signOut, type Session } from '../../../shared/stores/session.store';
import { PropertyIcon } from './PropertyIcon';

const ACCOUNT_LINKS = [
  { to: '/account', label: 'My account' },
  { to: '/account/listings', label: 'My listings' },
  { to: '/account/leads', label: 'Leads' },
  { to: '/account/profile', label: 'Profile' },
] as const;

const ACTIVITY_LINKS = [
  { to: '/account/saved', label: 'Saved properties' },
  { to: '/account/searches', label: 'Saved searches' },
  { to: '/account/contacts', label: 'Contacted properties' },
  { to: '/account/activity', label: 'Viewed properties' },
] as const;

/** "Srujan Mirji" → "SM"; one word gives one letter; no name gives none. */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}

/**
 * The signed-in person's avatar, and their account behind it: the pages they
 * use most, then what they have saved and looked at. A disclosure, not an
 * ARIA menu: Tab moves through it, Escape closes it and returns to the avatar.
 */
export function AccountMenu({ session }: { session: Session }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const name = session.user.name?.trim() ?? '';
  const initials = initialsOf(name);

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen]);

  const close = () => setIsOpen(false);

  return (
    <div className="property-account" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="property-account-trigger"
        aria-expanded={isOpen}
        aria-controls={id}
        aria-label={`Account menu for ${name || 'you'}`}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="property-avatar" aria-hidden="true">
          {initials || <PropertyIcon name="user" />}
        </span>
        <PropertyIcon name="chevron" />
      </button>
      {isOpen ? (
        <div id={id} className="property-account-menu">
          {name ? <p className="property-account-name">{name}</p> : null}
          <ul>
            <li>
              <Link to="/properties/post" onClick={close}>
                Post Property <span className="property-account-free">Free</span>
              </Link>
            </li>
            {ACCOUNT_LINKS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} onClick={close}>
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  close();
                  void signOut().then(() => navigate('/'));
                }}
              >
                Sign out
              </button>
            </li>
          </ul>
          <p className="property-account-heading" id={`${id}-activity`}>
            My activity
          </p>
          <ul aria-labelledby={`${id}-activity`}>
            {ACTIVITY_LINKS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} onClick={close}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
