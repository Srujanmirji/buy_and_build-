import { Link } from 'react-router';
import type { ProjectCard as ProjectCardData } from '@buybuild/contracts/types';
import { PropertyIcon } from './PropertyIcon';
import { photoAt } from '../../../shared/lib/photo-size';
import { bhkSummary, constructionLabel, possessionLabel, priceRange } from '../project-display';

/**
 * One project in a list: photo, name, builder, where, the price range and BHK
 * mix from its unit types, and where it is in construction. No contact here;
 * enquiries happen on the project page, behind the reveal flow.
 */
export function ProjectCard({
  project,
  isFirstScreen,
}: {
  project: ProjectCardData;
  /** Set for the cards in view as the page opens, so their photo is not put off. */
  isFirstScreen?: boolean;
}) {
  const href = `/properties/projects/${project.projectCode}`;
  const possession = possessionLabel(project.possessionDate);

  return (
    <article className="project-card">
      <Link to={href} className="project-card-photo" tabIndex={-1} aria-hidden="true">
        {project.coverImageUrl ? (
          <img src={photoAt(project.coverImageUrl, 480)} alt="" loading={isFirstScreen ? 'eager' : 'lazy'} />
        ) : (
          <span className="property-card-placeholder">
            <PropertyIcon name="building" />
            No photo yet
          </span>
        )}
        <span className="project-status" data-status={project.constructionStatus}>
          {constructionLabel(project.constructionStatus)}
        </span>
      </Link>
      <div className="project-card-body">
        <h3>
          <Link to={href}>{project.name}</Link>
        </h3>
        <p className="project-card-by">
          by <Link to={`/properties/builders/${project.builderSlug}`}>{project.builderName}</Link>
        </p>
        <p className="project-card-place">
          <PropertyIcon name="pin" />
          {project.localityPublic}, {project.city}
        </p>
        <strong className="project-card-price">{priceRange(project.pricePaiseFrom, project.pricePaiseTo)}</strong>
        <p className="project-card-facts">
          {[bhkSummary(project.bedrooms), possession].filter(Boolean).join(' · ') || 'Unit details on the project page'}
        </p>
        {project.isReraVerified ? (
          <span className="project-rera">
            <PropertyIcon name="shield" />
            RERA verified
          </span>
        ) : null}
      </div>
    </article>
  );
}
