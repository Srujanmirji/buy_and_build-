import type { MetaFunction } from 'react-router';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { openSupportTicket } from '../../../shared/api/support.api';
import { SUPPORT_EMAIL, SUPPORT_PHONE } from '../../../shared/lib/contact-details';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { MATERIALS_ORDERING } from '../../../shared/lib/materials-ordering';

export const meta: MetaFunction = () => [
  { title: 'Help & Support Center — Buy N Build' },
  { name: 'description', content: 'Answers to common questions about properties, materials and services on Buy N Build.' },
];

interface FAQArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  readTime: string;
}

const FAQ_ARTICLES: FAQArticle[] = [
  {
    id: '1',
    title: 'How to upgrade to a Gold Verified Seller account',
    category: 'Seller Help',
    readTime: '3 min read',
    summary:
      'Learn about the benefits of the Gold tier and the step-by-step process required to submit your documentation for verification.',
    content:
      'To upgrade to a Gold Verified Seller account, navigate to Account Settings > Verification. Upload your Business Registration Certificate, GSTIN document, and Government-issued ID. Once submitted, our team reviews your documentation within 24-48 business hours. Gold sellers receive priority listing placement and a verified trust badge.',
  },
  {
    id: '2',
    title: "Payments we can't use, and refunds",
    category: 'Payments & Pricing',
    readTime: '1 min read',
    summary: 'What happens if you pay twice, pay the wrong amount, or pay for an order that was cancelled.',
    content:
      "If a payment can't be applied to your order (you paid twice, paid a different amount from the order total, or paid after the order was cancelled), we hold it and refund all of it to you. You don't need to ask. For any other question about a payment or a refund, use the form below and include your order number.",
  },
  {
    id: '3',
    title: 'Troubleshooting KYC Verification Failures',
    category: 'Account & Security',
    readTime: '2 min read',
    summary:
      'Common reasons why your KYC documents might have been rejected and how to re-submit them successfully for approval.',
    content:
      'Common rejection causes include blurry document scans, mismatched business names on PAN/GST cards, or expired licenses. Ensure all text is crisp and legible before re-uploading via your Seller Dashboard.',
  },
  {
    id: '5',
    title: 'Locked vs Unlocked Contact Details for Property Listings',
    category: 'Property Listings',
    readTime: '2 min read',
    summary:
      'Understand how phone number privacy and contact reveals work for buyers and sellers.',
    content:
      'Owner phone numbers stay hidden until a signed-in buyer asks for them, to prevent spam. Click "Reveal Contact Number" to see the number. Every account can reveal a set number of contacts each month for free, and opening a number you have already revealed does not count again.',
  },
  {
    id: '6',
    title: 'Requesting On-Site Material Sample Inspection',
    category: 'Materials',
    readTime: '3 min read',
    summary:
      'How to request test certificates or physical batch samples before buying cement or steel in bulk.',
    content:
      'For major residential or commercial projects, buyers can request NABL-accredited lab test certificates or physical brick/sand samples. Contact our Material Desk via the support form below with your project requirements.',
  },
  // Article 2 is about paying for an order: it comes back with ordering.
].filter((article) => MATERIALS_ORDERING || article.id !== '2');

export function SupportPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeArticleId, setActiveArticleId] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState('General Query');
  const [priority, setPriority] = useState<'Standard' | 'Urgent'>('Standard');
  /**
   * An enquiry from the materials page arrives as `?about=`.
   *
   * Most of the catalogue has no seller yet, so its only action is to ask —
   * and an enquiry that does not say which product it is about wastes the
   * call it generates.
   */
  const [params] = useSearchParams();
  const askingAbout = params.get('about');
  const [message, setMessage] = useState(
    askingAbout ? `I would like a quote for: ${askingAbout}` : '',
  );
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccess, setTicketSuccess] = useState<{
    id: string;
    submittedAt: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    document.title = 'Help & Support Center — Buy N Build';
    window.scrollTo(0, 0);
  }, []);

  const categories = [
    'All',
    'Materials',
    // Its only article is about paying for an order.
    ...(MATERIALS_ORDERING ? ['Payments & Pricing'] : []),
    'Seller Help',
    'Account & Security',
    'Property Listings',
  ];

  const quickSearchTags = [
    'KYC Verification',
    'GST Invoice',
    'Contact Reveal',
  ];

  const filteredArticles = FAQ_ARTICLES.filter((article) => {
    const matchesCategory = selectedCategory === 'All' || article.category === selectedCategory;
    const matchesSearch =
      searchQuery === '' ||
      article.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      article.summary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  /**
   * Sends the message, then shows the reference the server gave back.
   *
   * This used to wait 600ms, invent "#TICKET-483920" and throw the message
   * away — so someone with a payment problem was handed a number and left
   * waiting for a reply nobody could send. The reference now exists because a
   * row does.
   */
  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !message) return;

    setIsSubmitting(true);
    setTicketError('');

    void openSupportTicket({
      name,
      email,
      phone,
      category,
      priority: priority === 'Urgent' ? 'urgent' : 'standard',
      message,
    })
      .then((receipt) => {
        setTicketSuccess({
          id: receipt.ticketCode,
          submittedAt: new Date(receipt.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        });
        setName('');
        setEmail('');
        setPhone('');
        setMessage('');
      })
      .catch((cause: unknown) => {
        // Staying on the form with what they wrote still in it. Clearing the
        // message and claiming success is the bug this replaced.
        setTicketError(
          cause instanceof Error ? cause.message : 'Could not send your message. Please try again.',
        );
      })
      .finally(() => setIsSubmitting(false));
  };

  const handleCopyTicket = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <div className="bg-slate-50 min-h-screen pb-24" data-testid="support-page">
      <div className="relative bg-gradient-to-br from-brand-ink via-brand-green-dark to-slate-950 text-white py-20 px-4 md:px-8 border-b border-emerald-950 overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#F9F9F9_1px,transparent_1px)] opacity-10 [background-size:16px_16px]" />
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          <Badge
            variant="primary"
            className="bg-emerald-800/90 text-emerald-200 border-emerald-700/80 px-3.5 py-1 text-xs font-bold tracking-wide uppercase"
          >
            <MarketplaceIcon name="shield" className="inline h-3.5 w-3.5 align-text-bottom" /> 24/7 BUY N BUILD HELP DESK
          </Badge>
          <h1 className="font-heading font-black text-3xl sm:text-4xl md:text-5xl tracking-tight leading-tight">
            How can we assist your build today?
          </h1>
          <p className="text-emerald-100/80 text-xs sm:text-sm md:text-base max-w-2xl mx-auto font-medium">
            Search our verified knowledge base, explore topic guides, or submit a support ticket
            directly to our specialist team.
          </p>

          <div className="relative max-w-2xl mx-auto pt-4">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for articles, GST invoices, or listing help..."
                className="w-full pl-12 pr-24 py-4 rounded-xl text-slate-900 bg-white shadow-2xl focus:outline-none focus:ring-4 focus:ring-amber-500/40 font-medium text-sm md:text-base placeholder:text-slate-400 border border-emerald-800/40"
              />
              <MarketplaceIcon name="search" className="h-5 w-5 shrink-0 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 font-bold text-xs bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  Clear
                </button>
              ) : (
                <span className="hidden sm:block absolute right-4 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                  Search FAQs
                </span>
              )}
            </div>

            <div className="flex items-center justify-center gap-2 flex-wrap mt-4 text-xs">
              <span className="text-emerald-200/80 font-bold text-[11px]">Popular Tags:</span>
              {quickSearchTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSearchQuery(tag)}
                  className="bg-emerald-800/50 hover:bg-emerald-700/60 text-emerald-100 px-2.5 py-1 rounded-md text-[11px] font-medium border border-emerald-700/40 transition-colors cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 space-y-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
          {/* Hidden until there is a real number someone answers. */}
          {SUPPORT_PHONE && (
          <Card className="p-6 flex items-center gap-5 bg-white border border-slate-200 shadow-sm hover:shadow-md hover:border-amber-400 transition rounded-2xl group">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0 border border-amber-200/80 group-hover:scale-105 transition-transform"><MarketplaceIcon name="phone" className="h-8 w-8" /></div>
            <div className="space-y-0.5">
              <span className="text-xs font-bold text-amber-800">Phone</span>
              <p className="font-bold text-slate-900 text-base font-heading">{SUPPORT_PHONE}</p>
            </div>
          </Card>
          )}

          <Card className="p-6 flex items-center gap-5 bg-white border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-500 transition rounded-2xl group">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0 border border-emerald-200/80 group-hover:scale-105 transition-transform"><MarketplaceIcon name="mail" className="h-8 w-8" /></div>
            <div className="space-y-0.5">
              <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">
                EMAIL ASSISTANCE
              </span>
              <p className="font-bold text-slate-900 text-base font-heading">
                {SUPPORT_EMAIL}
              </p>
              <p className="text-xs text-slate-500 font-medium">We reply by email.</p>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-1">
            <h2 className="font-heading font-black text-2xl md:text-3xl text-slate-900 tracking-tight">
              Browse Support by Category
            </h2>
            <p className="text-slate-600 text-xs md:text-sm">
              Select a category to quickly find relevant help guides and documentation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <button
              type="button"
              onClick={() => setSelectedCategory('Materials')}
              className="text-left bg-white border border-slate-200 hover:border-emerald-500 rounded-2xl p-6 shadow-sm hover:shadow-md transition duration-200 group cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold border border-teal-200 group-hover:scale-110 transition-transform"><MarketplaceIcon name="box" className="h-7 w-7" /></div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-base font-heading group-hover:text-emerald-700 transition-colors">
                      {MATERIALS_ORDERING ? 'Orders & Logistics' : 'Buying materials'}
                    </h3>
                    <Badge variant="neutral" className="text-[10px] bg-teal-50/50">
                      14 Articles
                    </Badge>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    {MATERIALS_ORDERING
                      ? 'Delivery slots, delivery charges and receiving your order.'
                      : 'Comparing price ranges, enquiring with sellers and bulk prices.'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 mt-6 group-hover:translate-x-1 transition-transform">
                Explore Guides →
              </span>
            </button>

            {MATERIALS_ORDERING && (
            <button
              type="button"
              onClick={() => setSelectedCategory('Payments & Pricing')}
              className="text-left bg-white border border-slate-200 hover:border-amber-500 rounded-2xl p-6 shadow-sm hover:shadow-md transition duration-200 group cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold border border-amber-200 group-hover:scale-110 transition-transform"><MarketplaceIcon name="card" className="h-7 w-7" /></div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-base font-heading group-hover:text-amber-700 transition-colors">
                      Payments &amp; Billing
                    </h3>
                    <Badge variant="neutral" className="text-[10px] bg-amber-50/50">
                      18 Articles
                    </Badge>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    GST tax invoices, payment methods and refunds.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-amber-600 flex items-center gap-1 mt-6 group-hover:translate-x-1 transition-transform">
                Explore Guides →
              </span>
            </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedCategory('Seller Help')}
              className="text-left bg-white border border-slate-200 hover:border-sky-500 rounded-2xl p-6 shadow-sm hover:shadow-md transition duration-200 group cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center font-bold border border-sky-200 group-hover:scale-110 transition-transform"><MarketplaceIcon name="building" className="h-7 w-7" /></div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-base font-heading group-hover:text-sky-700 transition-colors">
                      Seller &amp; Dealer Hub
                    </h3>
                    <Badge variant="neutral" className="text-[10px] bg-sky-50/50">
                      22 Articles
                    </Badge>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    Listing properties, managing material inventory, leads console, and seller
                    badges.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-sky-600 flex items-center gap-1 mt-6 group-hover:translate-x-1 transition-transform">
                Explore Guides →
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory('Account & Security')}
              className="text-left bg-white border border-slate-200 hover:border-purple-500 rounded-2xl p-6 shadow-sm hover:shadow-md transition duration-200 group cursor-pointer flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold border border-purple-200 group-hover:scale-110 transition-transform"><MarketplaceIcon name="shield" className="h-7 w-7" /></div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="font-bold text-slate-900 text-base font-heading group-hover:text-purple-700 transition-colors">
                      Account &amp; Security
                    </h3>
                    <Badge variant="neutral" className="text-[10px] bg-purple-50/50">
                      11 Articles
                    </Badge>
                  </div>
                  <p className="text-slate-600 text-xs leading-relaxed">
                    KYC document verification, contact reveal security, profile, and settings.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-purple-600 flex items-center gap-1 mt-6 group-hover:translate-x-1 transition-transform">
                Explore Guides →
              </span>
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="font-heading font-bold text-2xl text-slate-900">
                Help Guides &amp; Knowledge Base
              </h2>
              <p className="text-slate-600 text-xs md:text-sm mt-1">
                Showing {filteredArticles.length} articles in category:{' '}
                <strong className="text-slate-900">{selectedCategory}</strong>
              </p>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredArticles.length > 0 ? (
              filteredArticles.map((article) => {
                const isOpen = activeArticleId === article.id;
                return (
                  <Card
                    key={article.id}
                    className={`p-6 bg-white border transition flex flex-col justify-between rounded-2xl ${
                      isOpen
                        ? 'border-amber-400 ring-2 ring-amber-400/20 shadow-md'
                        : 'border-slate-200 hover:border-amber-400/60 shadow-sm'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant="secondary"
                          className="text-[10px] bg-slate-100 text-slate-700"
                        >
                          {article.category}
                        </Badge>
                        <span className="text-[11px] font-semibold text-slate-400">
                          {article.readTime}
                        </span>
                      </div>

                      <h3 className="font-bold text-slate-900 text-base font-heading leading-snug">
                        {article.title}
                      </h3>
                      <p className="text-slate-600 text-xs leading-relaxed">{article.summary}</p>

                      {isOpen && (
                        <div className="mt-4 pt-4 border-t border-slate-100 text-slate-700 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200/80 leading-relaxed animate-in fade-in duration-200">
                          <strong className="block text-slate-900 font-bold mb-1.5 text-xs">
                            Full Guide Details:
                          </strong>
                          {article.content}
                        </div>
                      )}
                    </div>

                    <div className="mt-6 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setActiveArticleId(isOpen ? null : article.id)}
                        className="text-xs font-bold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isOpen ? 'Hide Details' : 'Read Full Guide'}</span>
                        <span>{isOpen ? '▲' : '→'}</span>
                      </button>
                    </div>
                  </Card>
                );
              })
            ) : (
              <div className="col-span-full py-16 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-3">
                <MarketplaceIcon name="search" className="h-8 w-8 shrink-0 mx-auto" />
                <p className="text-slate-600 text-sm font-bold">
                  No help articles found matching "{searchQuery}".
                </p>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Try searching for keywords like "orders", "KYC", "contact reveal", or reset your
                  category filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  className="inline-block bg-slate-900 text-white font-bold text-xs px-4 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Reset All Search Filters
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-lg max-w-4xl mx-auto space-y-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-40 h-40 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />

          <div className="border-b border-slate-100 pb-6 space-y-2">
            <div className="flex items-center gap-2">
              <Badge
                variant="primary"
                className="bg-amber-500 text-brand-ink font-black border-amber-600"
              >
                DIRECT SUPPORT TICKET
              </Badge>
              <span className="text-[11px] font-bold text-slate-400">
                Average Resolution: &lt; 2 Hours
              </span>
            </div>
            <h2 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
              Submit a Support Ticket
            </h2>
            <p className="text-slate-600 text-xs sm:text-sm">
              Have an issue with a property listing, a material enquiry, or a seller account? Fill
              in the details below.
            </p>
          </div>

          {ticketSuccess ? (
            <div className="bg-gradient-to-br from-emerald-50 to-teal-50/50 border border-emerald-200 rounded-2xl p-8 text-center space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 bg-emerald-500 text-white rounded-full flex items-center justify-center font-black mx-auto shadow-md"><MarketplaceIcon name="check" className="h-8 w-8" /></div>
              <div className="space-y-2">
                <Badge variant="primary" className="bg-emerald-600 text-white border-emerald-700">
                  TICKET CONFIRMED
                </Badge>
                <h3 className="font-bold text-slate-900 text-xl font-heading">
                  Support Ticket Generated
                </h3>
                <div className="inline-flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-emerald-200 shadow-sm">
                  <span className="text-xs text-slate-500 font-bold">Reference ID:</span>
                  <span className="text-sm font-black text-emerald-700 font-mono">
                    {ticketSuccess.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyTicket(ticketSuccess.id)}
                    className="text-[11px] font-bold bg-emerald-100 hover:bg-emerald-200 text-emerald-800 px-2 py-0.5 rounded transition-colors cursor-pointer ml-1"
                  >
                    {copiedId ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed pt-1">
                  Submitted at{' '}
                  <strong className="text-slate-900">{ticketSuccess.submittedAt}</strong>. A
                  dedicated Buy N Build support specialist has been assigned to your ticket.
                </p>
              </div>

              <div className="pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setTicketSuccess(null)}
                  className="text-xs font-bold border-slate-300 text-slate-700 hover:bg-white"
                >
                  Submit Another Ticket
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitTicket} className="space-y-6">
              {ticketError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
                >
                  {ticketError}
                </div>
              )}

              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-700">Ticket Priority:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPriority('Standard')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      priority === 'Standard'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriority('Urgent')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      priority === 'Urgent'
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Urgent (Site Delay)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label htmlFor="contact-name" className="block text-xs font-bold text-slate-800">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60 bg-slate-50/50 focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className="block text-xs font-bold text-slate-800">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60 bg-slate-50/50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label htmlFor="contact-phone" className="block text-xs font-bold text-slate-800">
                    Phone Number (Optional)
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60 bg-slate-50/50 focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-category"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Topic / Category
                  </label>
                  <select
                    id="contact-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60 bg-white"
                  >
                    <option value="General Query">General Query</option>
                    <option value="Property Listings">
                      Property Listings &amp; Contact Reveals
                    </option>
                    <option value="Material Orders">Materials &amp; Sellers</option>
                    <option value="Contractor Services">
                      Local Services &amp; Trade Professionals
                    </option>
                    <option value="Billing & Payouts">Billing, GST Invoices &amp; Payouts</option>
                    <option value="Seller Account">Seller &amp; Dealer Verification</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contact-message" className="block text-xs font-bold text-slate-800">
                  Message Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue, order number, or query in detail..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60 bg-slate-50/50 focus:bg-white"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  isLoading={isSubmitting}
                  className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black px-8 py-3 rounded-xl shadow-md transition hover:scale-102 cursor-pointer"
                >
                  Submit Support Ticket
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default SupportPage;
