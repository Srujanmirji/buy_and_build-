/**
 * Expert roles the API has no expert type for, so they are saved as a specialization
 * (the expert search matches a role against expert types and specializations alike).
 *
 * They are the roles in Sheet1 beyond the `ExpertType` list. The onboarding form builds its
 * role picker from the same sheet, and a web test fails if the two drift apart, so a role
 * added there has to be added here.
 *
 * Why the API needs the list: a profile's specializations also hold whatever the expert types
 * freely ("Residential"), and that must not count as having chosen a role.
 */
export const EXPERT_ROLE_SPECIALIZATIONS = [
  'Legal / Compliance Consultant',
  'Geotechnical Engineer',
  'HVAC Specialist',
  'Space Planning & 3D Visualization',
  'Chartered Accountants',
  'Tax Consultants',
  'Astrologers',
] as const;

const ROLES = new Set(EXPERT_ROLE_SPECIALIZATIONS.map((role) => role.toLowerCase()));

/**
 * Whether any of these specializations is one of the roles above, however it is cased.
 *
 * Only the case is forgiven, because that is all the expert search forgives: it matches the
 * stored text, so a padded or re-spaced copy would count as a role here and never be found by it.
 */
export function hasExpertRoleSpecialization(specializations: readonly string[]): boolean {
  return specializations.some((value) => ROLES.has(value.toLowerCase()));
}
