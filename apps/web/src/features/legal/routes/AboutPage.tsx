import type { MetaFunction } from 'react-router';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Button } from '@buybuild/ui/Button';
import { type MarketplaceIconName, MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'About Us — Buy N Build',
    description:
      'Buy N Build brings property listings, construction materials and local services together in one marketplace.',
    url: pageUrl(matches, '/about'),
  });

interface Pillar {
  id: string;
  icon: MarketplaceIconName;
  title: string;
  description: string;
  to: string;
  linkLabel: string;
}

const PILLARS: Pillar[] = [
  {
    id: 'properties',
    icon: 'home',
    title: 'Property',
    description:
      'Homes, plots, and commercial space listed by owners, agents, and developers. Contact details stay gated until a genuine enquiry is made, which keeps listings free of broker spam.',
    to: '/properties',
    linkLabel: 'Browse properties',
  },
  {
    id: 'materials',
    icon: 'brick',
    title: 'Materials',
    description:
      'Cement, TMT steel, bricks, aggregates, electrical, and finishing materials from sellers near you, priced for your pincode.',
    to: '/materials',
    linkLabel: 'Browse materials',
  },
  {
    id: 'services',
    icon: 'tool',
    title: 'Services',
    description:
      'Architects, structural engineers, contractors, plumbers, electricians, and interior specialists — searchable by locality. A Verified badge means our team has checked them.',
    to: '/services',
    linkLabel: 'Find professionals',
  },
];

interface Principle {
  id: string;
  title: string;
  description: string;
}

const principles = (isOrdering: boolean): Principle[] => [
  {
    id: 'verified',
    title: 'Checked by our team',
    description:
      'Agents’ and builders’ listings, and material sellers, are approved by our team before they appear. Owners’ listings and business pages go live at once and our team checks them after. Aadhaar and PAN are masked everywhere in the interface and never used for anything but verification.',
  },
  {
    id: 'gated',
    title: 'Your number is not the product',
    description:
      'Contact details are withheld at the server until a reveal is deliberately requested. We do not sell contact data, and every reveal is logged and visible in your account.',
  },
  {
    id: 'honest-pricing',
    title: 'Honest pricing',
    description:
      isOrdering
        ? 'Material prices include applicable taxes, and delivery charges are shown before you confirm an order. No charges appear at checkout that were not visible on the listing.'
        : 'Material prices include GST.',
  },
  {
    id: 'accountable',
    title: 'Accountable listings',
    description:
      'Listings are moderated, and discriminatory or misrepresented listings are removed. When we act on a listing, we tell the owner why and what to fix.',
  },
];

export function AboutPage() {
  const isOrdering = useIsOrderingOpen();
  useEffect(() => {
    document.title = 'About Us — Buy N Build';
  }, []);

  return (
    <div className="bg-surface min-h-screen">
      <header className="bg-gradient-to-br from-brand-ink via-teal-900 to-slate-950 text-white px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-container-max mx-auto">
          <span className="inline-block bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-700">
            About Buy N Build
          </span>
          <h1 className="font-heading font-black text-3xl sm:text-5xl mt-4 max-w-3xl leading-tight">
            Building a home in India involves too many strangers.
          </h1>
          <p className="text-emerald-100/85 text-base mt-4 max-w-2xl leading-relaxed">
            We built Buy N Build so that finding a property, buying the materials to build on it,
            and hiring the people to do the work happen in one place — with real people on the other side of
            every conversation, and badges that show who we have checked.
          </p>
        </div>
      </header>

      <section
        aria-labelledby="pillars-heading"
        className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-12"
      >
        <h2
          id="pillars-heading"
          className="font-heading font-black text-2xl text-on-surface text-center"
        >
          Three marketplaces, one platform
        </h2>
        <p className="text-on-surface-variant text-sm text-center mt-2 max-w-2xl mx-auto">
          Most people juggle a broker, a hardware supplier, and a contractor found through word of
          mouth. Each is a separate negotiation with someone you cannot verify.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
          {PILLARS.map((pillar) => (
            <Card key={pillar.id} className="flex flex-col">
              <MarketplaceIcon name={pillar.icon} className="h-8 w-8 text-primary" />
              <h3 className="font-heading font-black text-lg text-on-surface mt-3">
                {pillar.title}
              </h3>
              <p className="text-on-surface-variant text-sm leading-relaxed mt-2 grow">
                {pillar.description}
              </p>
              <Link
                to={pillar.to}
                className="text-primary font-bold text-sm mt-4 hover:underline inline-block"
              >
                {pillar.linkLabel} →
              </Link>
            </Card>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="principles-heading"
        className="bg-surface-container-low border-y border-outline-variant px-4 sm:px-6 lg:px-8 py-12"
      >
        <div className="max-w-container-max mx-auto">
          <h2
            id="principles-heading"
            className="font-heading font-black text-2xl text-on-surface text-center"
          >
            What we hold ourselves to
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-8">
            {principles(isOrdering).map((principle) => (
              <Card key={principle.id} className="bg-surface-container-lowest">
                <h3 className="font-heading font-black text-base text-on-surface">
                  {principle.title}
                </h3>
                <p className="text-on-surface-variant text-sm leading-relaxed mt-2">
                  {principle.description}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-14 text-center">
        <h2 className="font-heading font-black text-2xl text-on-surface">
          Sell, list, or offer your services
        </h2>
        <p className="text-on-surface-variant text-sm mt-2 max-w-xl mx-auto">
          Property owners and trade professionals can list straight away, without documents. Material
          sellers and agents apply first, and our team checks them before they start.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
          <Link to="/seller">
            <Button variant="primary" size="lg">
              Become a Seller
            </Button>
          </Link>
          <Link to="/agent">
            <Button variant="outline" size="lg">
              Join as an Agent
            </Button>
          </Link>
          <Link to="/contact">
            <Button variant="ghost" size="lg">
              Contact Us
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AboutPage;
