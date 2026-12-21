import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import type { DescriptionSection } from '../description-sections';

interface ProductDescriptionProps {
  sections: DescriptionSection[];
}

const HEADING = 'font-heading text-base font-extrabold text-brand-ink';

/** Best for and Not the best choice for side by side, the tip in a box, the rest as text. */
export function ProductDescription({ sections }: ProductDescriptionProps) {
  const choices = sections.filter(({ kind }) => kind === 'best' || kind === 'avoid');

  return (
    <div
      className="mt-4 space-y-4 text-sm font-medium leading-7 text-on-surface-variant"
      data-testid="product-description"
    >
      {sections.map((section, index) => {
        if (section === choices[0]) {
          return (
            <div key={index} className="grid gap-3 sm:grid-cols-2">
              {choices.map((choice) => (
                <Choice key={choice.title} section={choice} />
              ))}
            </div>
          );
        }
        if (choices.includes(section)) return null;
        if (section.title === null) {
          return (
            <p key={index} className="whitespace-pre-line">
              {section.lines[0]}
            </p>
          );
        }
        return (
          <section key={index} className={section.kind === 'tip' ? 'rounded-xl bg-primary-fixed/60 p-4' : undefined}>
            <h3 className={HEADING}>{section.title}</h3>
            {section.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Choice({ section }: { section: DescriptionSection }) {
  const isBest = section.kind === 'best';
  return (
    <section
      className={`rounded-xl border p-4 ${isBest ? 'border-outline-variant bg-secondary-fixed/40' : 'border-outline-variant bg-surface-container-low'}`}
    >
      <h3 className={HEADING}>{section.title}</h3>
      <ul className="mt-2 space-y-2 leading-6">
        {section.lines.map((line) => (
          <li key={line} className="flex items-start gap-2 text-on-surface">
            <MarketplaceIcon
              name={isBest ? 'check' : 'close'}
              className={`mt-1 h-4 w-4 shrink-0 ${isBest ? 'text-brand-green' : 'text-error'}`}
            />
            {line}
          </li>
        ))}
      </ul>
    </section>
  );
}
