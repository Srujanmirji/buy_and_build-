import type { BuilderDirectoryEntry } from '@buybuild/contracts/types';
import { Link } from 'react-router';
import { PropertyIcon } from './PropertyIcon';
import { photoAt } from '../../../shared/lib/photo-size';

const MAX_CITIES = 3;

/** "Prestige Group & Sons" → "PG": the mark shown when a builder has no logo. */
export function builderInitials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

/** "Hubballi, Dharwad, Belagavi +2 more". */
export function citySummary(cities: string[]): string {
  const shown = cities.slice(0, MAX_CITIES).join(', ');
  const rest = cities.length - MAX_CITIES;
  return rest > 0 ? `${shown} +${rest} more` : shown;
}

type Props = {
  builder: BuilderDirectoryEntry;
};

/** One builder in the directory. The whole card opens the builder's page through its name link. */
export function BuilderCard({ builder }: Props) {
  const projects = builder.projectCount === 1 ? '1 live project' : `${builder.projectCount} live projects`;

  return (
    <article className="builder-card">
      <div className="builder-card-mark" aria-hidden="true">
        {builder.logoUrl ? <img src={photoAt(builder.logoUrl, 480)} alt="" width="56" height="56" loading="lazy" /> : builderInitials(builder.name)}
      </div>
      <div className="builder-card-body">
        <h3>
          <Link to={`/properties/builders/${builder.slug}`}>{builder.name}</Link>
        </h3>
        {builder.isVerified ? (
          <span className="project-verified">
            <PropertyIcon name="shield" /> Registration papers checked
          </span>
        ) : null}
        <p className="builder-card-facts">
          <span>{projects}</span>
          {builder.establishedYear ? <span>Since {builder.establishedYear}</span> : null}
        </p>
        {builder.cities.length > 0 ? (
          <p className="project-card-place">
            <PropertyIcon name="pin" />
            {citySummary(builder.cities)}
          </p>
        ) : null}
      </div>
    </article>
  );
}
