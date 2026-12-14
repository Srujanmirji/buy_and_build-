import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { PRIVACY_POLICY } from '../legal-content';

/**
 * What we tell people about protecting their identity numbers must be true of
 * the code: PANs sealed, Aadhaar only ever its last four, every access to
 * documents logged. These claims were not, and must not come back.
 */
const policy = JSON.stringify(PRIVACY_POLICY);
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

describe('identity protection copy', () => {
  test('the privacy policy says what the code does, and nothing it does not', () => {
    expect(policy).toContain('Your PAN is stored encrypted');
    expect(policy).toContain('recorded in an audit log');
    expect(policy).not.toContain('restricted to the verification team');
    expect(policy).toContain('Uploaded documents show the numbers printed on them');
    expect(policy).not.toContain(
      'Full identity numbers and uploaded document scans are stored encrypted',
    );
    expect(policy).not.toContain('encryption in transit and at rest, role-based access controls');
  });

  test('the seller and agent sign-up screens make no claims we cannot back', () => {
    const seller = read('../../seller/components/steps/IdentityStep.tsx');
    const agent = read('../../agent/routes/AgentIntroPage.tsx');
    // Reviewers do see the PAN printed on the card they open.
    for (const claim of [
      '256-bit',
      'ISO 27001',
      'Never shared with 3rd parties',
      'Bank-Grade',
      'never see your full PAN',
    ]) {
      expect(seller).not.toContain(claim);
    }
    expect(agent).not.toContain('Sensitive numbers are encrypted');
  });
});
