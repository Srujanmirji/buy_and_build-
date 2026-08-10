import { Card } from '@buybuild/ui/Card';

export function HowItWorks() {
  const steps = [
    {
      number: '01',
      title: 'Search Marketplace',
      description:
        'Explore verified construction materials, property listings, or local tradespeople in Hubballi–Dharwad.',
    },
    {
      number: '02',
      title: 'Reveal Verified Contact',
      description:
        'Unlock direct phone numbers via provider plan or buyer monthly reveal quota. Zero phone leakage for locked contacts.',
    },
    {
      number: '03',
      title: 'Deliver & Build',
      description:
        'Get construction materials delivered to your site or hire verified local pros to complete your project.',
    },
  ];

  return (
    <section className="py-16 px-4 md:px-8 bg-surface">
      <div className="max-w-container-max mx-auto">
        <div className="text-center mb-12">
          <span className="text-xs font-bold text-primary-container tracking-widest uppercase mb-2 inline-block">
            HOW BUY &amp; BUILD WORKS
          </span>
          <h2 className="font-heading text-2xl md:text-4xl font-bold text-on-surface">
            Simple 3-Step Process
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {steps.map((step) => (
            <Card key={step.number} className="relative overflow-hidden">
              <span className="text-5xl font-extrabold font-heading text-primary-container/10 absolute top-4 right-4 select-none">
                {step.number}
              </span>
              <h3 className="text-lg font-bold text-on-surface mb-2 font-heading relative z-10">
                {step.title}
              </h3>
              <p className="text-xs text-on-surface-variant leading-relaxed relative z-10">
                {step.description}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
