import type { MetaFunction } from 'react-router';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import {
  SUPPORT_EMAIL,
  SUPPORT_PHONE,
  REGISTERED_ADDRESS,
  isPlaceholder,
} from '../legal-content';
import { COMPANY_CIN, COMPANY_GSTIN, COMPANY_NAME } from '../../../shared/lib/contact-details';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import type { SupportTopic } from '@buybuild/contracts/support-topics';
import { openSupportTicket } from '../../../shared/api/support.api';
import { useBillingTopic } from '../../../shared/hooks/use-billing-topic';
import { type MarketplaceIconName } from '../../../shared/components/MarketplaceIcon';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Contact Us — Buy N Build',
    description: 'How to reach the Buy N Build team.',
    url: pageUrl(matches, '/contact'),
  });

type EnquiryTopic =
  | 'material_order'
  | 'property_listing'
  | 'service_booking'
  | 'seller_verification'
  | 'billing'
  | 'privacy_grievance'
  | 'other';

/** `category` is the help-desk queue the server files it under. */
const TOPIC_OPTIONS: { value: EnquiryTopic; label: string; category: SupportTopic }[] = [
  { value: 'material_order', label: 'Materials or a seller', category: 'Materials & Sellers' },
  {
    value: 'property_listing',
    label: 'Property listing or enquiry',
    category: 'Property Listings',
  },
  { value: 'service_booking', label: 'Finding a service professional', category: 'Local Services' },
  { value: 'seller_verification', label: 'Seller / agent verification', category: 'Seller Help' },
  {
    value: 'billing',
    label: 'Billing, invoicing, or subscription',
    category: 'Payments & Pricing',
  },
  {
    value: 'privacy_grievance',
    label: 'Privacy or data grievance',
    category: 'Account & Security',
  },
  { value: 'other', label: 'Something else', category: 'General Query' },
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
  // Only once the client gives the real one, as with the phone.
  ...(isPlaceholder(REGISTERED_ADDRESS)
    ? []
    : [
        {
          id: 'address',
          icon: 'pin' as const,
          label: 'Registered address',
          value: REGISTERED_ADDRESS,
          detail: `${COMPANY_NAME} · CIN ${COMPANY_CIN} · GSTIN ${COMPANY_GSTIN}`,
        },
      ]),
];

interface FormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  message?: string;
}

/**
 * The reference shown after sending comes from the server, once the message is
 * stored. It used to be invented here, and the message thrown away.
 */

export function ContactPage() {
  const hasBillingTopic = useBillingTopic();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState<EnquiryTopic>('material_order');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [sendError, setSendError] = useState('');

  useEffect(() => {
    document.title = 'Contact Us — Buy N Build';
  }, []);

  const validate = (): FormErrors => {
    const next: FormErrors = {};

    if (!fullName.trim()) {
      next.fullName = 'Please enter your name';
    }

    // The help desk replies by email, so an address is required.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter an email address we can reply to';
    }

    const digits = phone.replace(/[-\s]/g, '');
    if (digits && !/^(\+91)?[6-9]\d{9}$/.test(digits)) {
      next.phone = 'Enter a 10-digit Indian mobile number, or leave it empty';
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
    setSendError('');

    void openSupportTicket({
      name: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      category: TOPIC_OPTIONS.find((option) => option.value === topic)?.category ?? 'General Query',
      priority: 'standard',
      message: message.trim(),
    })
      .then((receipt) => setReference(receipt.ticketCode))
      // What they wrote stays in the form, so they can try again.
      .catch((cause: unknown) =>
        setSendError(
          cause instanceof Error ? cause.message : 'Could not send your message. Please try again.',
        ),
      )
      .finally(() => setIsSubmitting(false));
  };

  const inputClass =
    'min-h-11 w-full px-4 py-2.5 rounded-xl border border-outline-variant text-sm bg-surface-container-lowest font-medium focus:outline-none focus:ring-2 focus:ring-primary-container';

  return (
    <div className="bg-surface min-h-screen">
      <header className="bg-gradient-to-br from-brand-ink via-teal-900 to-slate-950 text-white px-4 sm:px-6 lg:px-8 py-12">
        <div className="max-w-container-max mx-auto">
          <span className="inline-block bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-700">
            Contact
          </span>
          <h1 className="font-heading font-black text-3xl sm:text-4xl mt-3">Talk to us</h1>
          <p className="text-emerald-100/80 text-sm mt-2 max-w-2xl">
            Reach the Buy N Build help desk about materials, a listing, your verification, or a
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
                      className="relative -my-3 inline-block max-w-full py-3 text-sm font-bold text-primary hover:underline [overflow-wrap:anywhere]"
                    >
                      {channel.value}
                    </a>
                  ) : (
                    <p className="text-sm font-bold text-on-surface break-words">{channel.value}</p>
                  )}
                  <p className="break-words text-xs text-on-surface-variant mt-0.5">{channel.detail}</p>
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
                  Quote reference <strong>{reference}</strong> when you follow up. We will
                  reply by email.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setReference(null);
                    setFullName('');
                    setEmail('');
                    setPhone('');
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
                    htmlFor="contact-email"
                    className="block text-xs font-bold text-on-surface"
                  >
                    Email <span className="text-error">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'contact-email-error' : undefined}
                    className={inputClass}
                  />
                  {errors.email && (
                    <p id="contact-email-error" className="text-xs text-error font-semibold">
                      {errors.email}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-phone"
                    className="block text-xs font-bold text-on-surface"
                  >
                    Mobile number{' '}
                    <span className="font-medium text-on-surface-variant">(optional)</span>
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="98765 43210"
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'contact-phone-error' : undefined}
                    className={inputClass}
                  />
                  {errors.phone && (
                    <p id="contact-phone-error" className="text-xs text-error font-semibold">
                      {errors.phone}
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
                    {TOPIC_OPTIONS.filter(
                      ({ value }) => hasBillingTopic || value !== 'billing',
                    ).map((option) => (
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
                    placeholder="Include your listing reference if you have one."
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

                {sendError && (
                  <p role="alert" className="text-sm text-error font-semibold">
                    {sendError}
                  </p>
                )}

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
