import { Fragment } from 'react';
import { Link } from 'react-router';
import './services-touch.css';

/** Where this page sits under Services. A step with no address is the page itself. */
export function ServiceTrail({ steps }: { steps: { name: string; to?: string }[] }) {
  return (
    <nav className="svc-trail service-page-trail" aria-label="Breadcrumb">
      <Link to="/services">Services</Link>
      {steps.map((step) => (
        <Fragment key={step.name}>
          <span aria-hidden="true">›</span>
          {step.to ? (
            <Link to={step.to}>{step.name}</Link>
          ) : (
            <span aria-current="page">{step.name}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
