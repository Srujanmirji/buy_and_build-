import { Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';

export function CategoryDiscovery() {
  const pillars = [
    {
      id: 'materials',
      title: 'Construction Materials',
      description: 'Order cement, TMT steel, plywood, paints, and hardware with site delivery.',
      badge: 'Order & Delivery',
      link: '/materials',
      icon: '📦',
      features: ['Verified Suppliers', 'Scheduled Site Delivery', 'Bulk Pricing'],
    },
    {
      id: 'properties',
      title: 'Property Discovery',
      description: 'Browse verified residential plots, apartments, villas, and commercial rentals.',
      badge: 'Discovery & Contact',
      link: '/properties',
      icon: '🏢',
      features: ['Verified Listings', 'Gated Owner Contact', 'Zero Broker Spams'],
    },
    {
      id: 'services',
      title: 'Local Services Directory',
      description: 'Find verified architects, contractors, plumbers, and electricians in Hubballi.',
      badge: 'Local Directory',
      link: '/services',
      icon: '🛠️',
      features: ['Identity Verified Pros', 'Gated Phone Contact', 'Local Portfolio'],
    },
  ];

  return (
    <section className="py-16 px-4 md:px-8 bg-surface">
      <div className="max-w-container-max mx-auto">
        <div className="text-center mb-12">
          <h2 className="font-heading text-2xl md:text-4xl font-bold text-on-surface mb-3">
            Three Marketplaces. One Platform.
          </h2>
          <p className="text-on-surface-variant text-sm md:text-base max-w-xl mx-auto">
            Everything homebuilders, buyers, and contractors in Indian cities need in one unified
            experience.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {pillars.map((pillar) => (
            <Card key={pillar.id} interactive className="flex flex-col h-full">
              <div className="flex items-center justify-between mb-4">
                <span className="text-3xl">{pillar.icon}</span>
                <Badge variant="primary">{pillar.badge}</Badge>
              </div>

              <h3 className="text-xl font-bold text-on-surface mb-2 font-heading">
                {pillar.title}
              </h3>
              <p className="text-sm text-on-surface-variant mb-6 leading-relaxed flex-1">
                {pillar.description}
              </p>

              <ul className="space-y-2 mb-6 border-t border-outline-variant pt-4 text-xs text-on-surface-variant">
                {pillar.features.map((feat) => (
                  <li key={feat} className="flex items-center gap-2 font-medium">
                    <span className="text-primary-container font-bold">✓</span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <Link to={pillar.link} className="mt-auto">
                <Button variant="outline" className="w-full">
                  Explore {pillar.title.split(' ')[0]}
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
