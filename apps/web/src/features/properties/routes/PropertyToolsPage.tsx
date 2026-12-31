import { useState } from 'react';
import { Link } from 'react-router';
import type { MetaFunction } from 'react-router';
import { formatINR } from '@buybuild/utils/formatters';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import {
  AFFORDABLE_SHARE_OF_INCOME,
  affordability,
  monthlyEmiPaise,
  ratePerSqftRupees,
} from '../property-tools';
import { PropertyIcon } from '../components/PropertyIcon';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Home loan EMI, affordability and price per sq ft calculators — Buy N Build',
    description:
      'Work out a home loan EMI, how much home your income can carry, and the price per square foot of a listing.',
    url: pageUrl(matches, '/properties/tools'),
  });

/** Rupees typed by a person, as paise. Junk and negatives read as zero. */
function paise(rupees: string): number {
  const value = Number(rupees.replace(/,/g, ''));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 0;
}

function number(text: string): number {
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
}

function Field({ label, value, onChange, suffix }: FieldProps) {
  return (
    <label className="property-tool-field">
      <span>{label}</span>
      <span>
        <input
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </span>
    </label>
  );
}

function EmiCalculator() {
  const [loan, setLoan] = useState('5000000');
  const [rate, setRate] = useState('8.5');
  const [years, setYears] = useState('20');
  const emi = monthlyEmiPaise(paise(loan), number(rate), number(years));
  const months = Math.round(number(years) * 12);
  const interest = Math.max(0, emi * months - paise(loan));

  return (
    <section className="property-tool" id="emi" aria-labelledby="emi-title">
      <h2 id="emi-title">Home loan EMI</h2>
      <div className="property-tool-fields">
        <Field label="Loan amount (₹)" value={loan} onChange={setLoan} />
        <Field label="Interest rate" value={rate} onChange={setRate} suffix="% a year" />
        <Field label="Tenure" value={years} onChange={setYears} suffix="years" />
      </div>
      <output className="property-tool-result" aria-live="polite">
        <strong>{emi ? `${formatINR(emi)} a month` : 'Enter a loan, rate and tenure'}</strong>
        {emi > 0 && (
          <span>
            Total interest over {months} months: {formatINR(interest)}
          </span>
        )}
      </output>
    </section>
  );
}

function AffordabilityCalculator() {
  const [income, setIncome] = useState('100000');
  const [existing, setExisting] = useState('0');
  const [rate, setRate] = useState('8.5');
  const [years, setYears] = useState('20');
  const result = affordability(paise(income), paise(existing), number(rate), number(years));

  return (
    <section className="property-tool" id="affordability" aria-labelledby="afford-title">
      <h2 id="afford-title">How much home can I afford?</h2>
      <div className="property-tool-fields">
        <Field label="Monthly take-home pay (₹)" value={income} onChange={setIncome} />
        <Field label="EMIs you already pay (₹ a month)" value={existing} onChange={setExisting} />
        <Field label="Interest rate" value={rate} onChange={setRate} suffix="% a year" />
        <Field label="Tenure" value={years} onChange={setYears} suffix="years" />
      </div>
      <output className="property-tool-result" aria-live="polite">
        {result.pricePaise > 0 ? (
          <>
            <strong>Homes up to about {formatINR(result.pricePaise)}</strong>
            <span>
              A loan of {formatINR(result.loanPaise)} at {formatINR(result.emiPaise)} a month.
              Assumes all your EMIs stay within {AFFORDABLE_SHARE_OF_INCOME * 100}% of take-home
              pay, and RBI loan-to-value limits.
            </span>
          </>
        ) : (
          <strong>Your current EMIs already use the usual limit.</strong>
        )}
      </output>
    </section>
  );
}

function RateCalculator() {
  const [price, setPrice] = useState('7500000');
  const [area, setArea] = useState('1200');
  const rate = ratePerSqftRupees(paise(price), number(area));

  return (
    <section className="property-tool" id="price-per-sqft" aria-labelledby="rate-title">
      <h2 id="rate-title">Price per square foot</h2>
      <div className="property-tool-fields">
        <Field label="Price (₹)" value={price} onChange={setPrice} />
        <Field label="Area" value={area} onChange={setArea} suffix="sq ft" />
      </div>
      <output className="property-tool-result" aria-live="polite">
        <strong>
          {rate === null
            ? 'Enter a price and an area'
            : `₹${rate.toLocaleString('en-IN')} per sq ft`}
        </strong>
        <span>Compare like with like: built-up and carpet area give different rates.</span>
      </output>
    </section>
  );
}

export function PropertyToolsPage() {
  return (
    <div className="property-container property-tools-page">
      <header className="property-page-intro">
        <h1>Property calculators</h1>
        <p>
          Estimates to plan with, not offers. A lender&apos;s own rate, fees and rules decide the
          real figures.
        </p>
      </header>
      <div className="property-tools-grid">
        <EmiCalculator />
        <AffordabilityCalculator />
        <RateCalculator />
        <section
          className="property-tool property-tool-unavailable"
          id="nearby"
          aria-labelledby="nearby-title"
        >
          <h2 id="nearby-title">Map and nearby places</h2>
          <p>
            Not available yet. Listings carry a locality, not a map pin, so we cannot show what is
            nearby without guessing. Each listing links to its locality on a map instead.
          </p>
          <Link className="property-text-link" to="/properties/search">
            Browse properties
            <PropertyIcon name="arrow" />
          </Link>
        </section>
      </div>
    </div>
  );
}

export default PropertyToolsPage;

export { RouteErrorBoundary as ErrorBoundary };
