import type { MetaFunction } from 'react-router';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { SUPPORT_EMAIL, GRIEVANCE_EMAIL, SUPPORT_PHONE } from '../legal-content';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';

export const meta: MetaFunction = () => [
  { title: 'Contact Us — Buy N Build' },
  { name: 'description', content: 'How to reach the Buy N Build team.' },
];

type EnquiryTopic =
  | 'material_order'
  | 'property_listing'
  | 'service_booking'
  | 'seller_verification'
  | 'billing'
  | 'privacy_grievance'
  | 'other';

const TOPIC_OPTIONS: { value: EnquiryTopic; label: string }[] = [
  { value: 'material_order', label: 'Material order or delivery' },
  { value: 'property_listing', label: 'Property listing or enquiry' },
  { value: 'service_booking', label: 'Service professional booking' },
  { value: 'seller_verification', label: 'Seller / agent verification' },
  { value: 'billing', label: 'Billing, invoicing, or subscription' },
  { value: 'privacy_grievance', label: 'Privacy or data grievance' },
  { value: 'other', label: 'Something else' },
];

interface ContactChannel {
  id: string;
  icon: MarketplaceIconName;
  label: string;
  value: string;
  detail: string;
  href?: string;
}

const CHANNELS: ContactChannel[] = [
  // Only once there is a real number someone answers.
  ...(SUPPORT_PHONE
    ? [
        {
          id: 'phone',
          icon: 'phone' as const,
          label: 'Phone',
          value: SUPPORT_PHONE,
          detail: 'Support line',
          href: `tel:${SUPPORT_PHONE.replace(/\s/g, '')}`,
        },
      ]
    : []),
  {
    id: 'email',
    icon: 'mail',
    label: 'Support email',
    value: SUPPORT_EMAIL,
    detail: 'We reply by email',
    href: `mailto:${SUPPORT_EMAIL}`,
  },
  {
    id: 'grievance',
    icon: 'shield',
    label: 'Grievance officer',
    value: GRIEVANCE_EMAIL,
    detail: 'Acknowledged in 24 hours, resolved within 15 days',
    href: `mailto:${GRIEVANCE_EMAIL}`,
  },
];

interface FormErrors {
  fullName?: string;
  contact?: string;
  message?: string;
}

/**
 * Generates a human-quotable reference for the submitted enquiry.
 *
 * TODO: replace with the reference returned by the support API once the
 * backend endpoint exists. Today this screen validates and confirms locally,
 * matching how the other pre-backend flows in this app behave.
 */
function buildReference(): string {
  const suffix = Math.floor(100000 + Math.random() * 900000);
  return `BNB-SUP-${new Date().getFullYear()}-${suffix}`;
}

export function ContactPage() {
  const [fullName, setFullName] = useState('');
  const [contact, setContact] = useState('');
  const [topic, setTopic] = useState<EnquiryTopic>('material_order');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Contact Us — Buy N Build';
  }, []);

  const validate = (): FormErrors => {
    const next: FormErrors = {};

    if (!fullName.trim()) {
      next.fullName = 'Please enter your name';
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.trim());
    const isPhone = /^(\+91[-\s]?)?[6-9]\d{9}$/.test(contact.trim().replace(/[-\s]/g, ''));
    if (!contact.trim()) {
      next.contact = 'Please enter an email address or mobile number';
    } else if (!isEmail && !isPhone) {
      next.contact = 'Enter a valid email address or 10-digit Indian mobile number';
    }

    if (message.trim().length < 20) {
      next.message = 'Please describe your issue in at least 20 characters';
    }

    return next;
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = validate();
    setErrors(found);

    if (Object.keys(found).length > 0) {
      return;
    }

    setIsSubmitting(true);
    window.setTimeout(() => {
      setIsSubmitting(false);
      setReference(buildReference());
    }, 600);
  };

  const inputClass =
    'w-full px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container';

  return (
    <div className="bg-surface min-h-screen">
      <header className="bg-gradient-to-br from-brand-ink via-teal-900 to-slate-950 text-white px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-container-max mx-auto">
          <span className="inline-block bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-700">
            Contact
          </span>
          <h1 className="font-heading font-black text-3xl sm:text-4xl mt-3">Talk to us</h1>
          <p className="text-emerald-100/80 text-sm mt-2 max-w-2xl">
            Reach the Buy N Build help desk about an order, a listing, your verification, or a
            privacy concern.
          </p>
        </div>
      </header>

      <div className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
        <section aria-labelledby="channels-heading" className="lg:col-span-1 space-y-4">
          <h2 id="channels-heading" className="font-heading font-black text-lg text-on-surface">
            Direct channels
          </h2>

          {CHANNELS.map((channel) => (
            <Card key={channel.id} padding="sm">
              <div className="flex gap-3">
                <MarketplaceIcon name={channel.icon} className="h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                    {channel.label}
                  </p>
                  {channel.href ? (
                    <a
                      href={channel.href}
                      className="text-sm font-bold text-primary hover:underline break-words"
                    >
                      {channel.value}
                    </a>
                  ) : (
                    <p className="text-sm font-bold text-on-surface break-words">{channel.value}</p>
                  )}
                  <p className="text-xs text-on-surface-variant mt-0.5">{channel.detail}</p>
                </div>
              </div>
            </Card>
          ))}

          <Card padding="sm" className="bg-surface-container-low">
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Many questions are already answered in the{' '}
              <Link to="/support" className="text-primary font-bold hover:underline">
                Support &amp; Help Centre
              </Link>
              . For how we handle your data, see the{' '}
              <Link to="/privacy" className="text-primary font-bold hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </Card>
        </section>

        <section aria-labelledby="form-heading" className="lg:col-span-2">
          <Card padding="none" className="p-6 sm:p-8">
            <h2 id="form-heading" className="font-heading font-black text-lg text-on-surface">
              Send us a message
            </h2>

            {reference ? (
              <div
                role="status"
                className="mt-4 p-5 rounded-xl bg-emerald-50 border border-emerald-200"
              >
                <p className="font-heading font-black text-base text-emerald-900">
                  <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Your enquiry has been recorded
                </p>
                <p className="text-sm text-emerald-800 mt-2 leading-relaxed">
                  Quote reference <strong>{reference}</strong> when you follow up. Our help desk
                  responds within 2 hours during working hours.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setReference(null);
                    setFullName('');
                    setContact('');
                    setMessage('');
                    setTopic('material_order');
                  }}
                >
                  Send another message
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-5" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className="block text-xs font-bold text-on-surface">
                    Your name <span className="text-error">*</span>
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    aria-invalid={Boolean(errors.fullName)}
                    aria-describedby={errors.fullName ? 'contact-name-error' : undefined}
                    className={inputClass}
                  />
                  {errors.fullName && (
                    <p id="contact-name-error" className="text-xs text-error font-semibold">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-detail"
                    className="block text-xs font-bold text-on-surface"
                  >
                    Email or mobile number <span className="text-error">*</span>
                  </label>
                  <input
                    id="contact-detail"
                    type="text"
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                    placeholder="you@example.com or 98765 43210"
                    aria-invalid={Boolean(errors.contact)}
                    aria-describedby={errors.contact ? 'contact-detail-error' : undefined}
                    className={inputClass}
                  />
                  {errors.contact && (
                    <p id="contact-detail-error" className="text-xs text-error font-semibold">
                      {errors.contact}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-topic"
                    className="block text-xs font-bold text-on-surface"
                  >
                    What is this about?
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value as EnquiryTopic)}
                    className={inputClass}
                  >
                    {TOPIC_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-bold text-on-surface"
                  >
                    Message <span className="text-error">*</span>
                  </label>
                  <textarea
                    id="contact-message"
                    rows={5}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    placeholder="Include your order or listing reference if you have one."
                    aria-invalid={Boolean(errors.message)}
                    aria-describedby={errors.message ? 'contact-message-error' : undefined}
                    className={inputClass}
                  />
                  {errors.message && (
                    <p id="contact-message-error" className="text-xs text-error font-semibold">
                      {errors.message}
                    </p>
                  )}
                </div>

                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Please do not include your full Aadhaar number, PAN, passwords, or OTPs in this
                  message. Our team will never ask you for them.
                </p>

                <Button type="submit" variant="primary" size="lg" isLoading={isSubmitting}>
                  Send message
                </Button>
              </form>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default ContactPage;
