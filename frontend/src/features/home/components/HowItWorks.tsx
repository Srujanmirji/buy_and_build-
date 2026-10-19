import { MarketplaceIcon } from './MarketplaceIcon';

const STEPS = [
  {
    number: '01',
    title: 'Search & Explore',
    description: 'Find properties, materials, and local professionals for your project.',
    icon: 'search',
  },
  {
    number: '02',
    title: 'Connect & Compare',
    description: 'Compare your options and contact eligible sellers directly.',
    icon: 'phone',
  },
  {
    number: '03',
    title: 'Build & Grow',
    description: 'Choose suitable products and professionals. Bring your plans to life.',
    icon: 'home',
  },
] as const;

export function HowItWorks() {
  return (
    <section className="marketplace-section marketplace-how" aria-labelledby="how-heading">
      <div className="marketplace-container">
        <div className="marketplace-section-heading marketplace-heading-centered">
          <div>
            <h2 id="how-heading">How Buy N Build works</h2>
            <p>From the first search to your next big step.</p>
          </div>
        </div>
        <ol className="marketplace-steps">
          {STEPS.map((step) => (
            <li key={step.number}>
              <div className="marketplace-step-icon">
                <MarketplaceIcon name={step.icon} />
                <span>{step.number}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
              <MarketplaceIcon className="marketplace-step-arrow" name="arrow" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
