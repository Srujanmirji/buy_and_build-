/** Canonical IDs preserve existing providers and links when equivalent labels merge. */
const aliases: Record<string, string> = {
  civil_contractors: 'contractors',
  carpentry_contractors: 'carpenters',
  electrical_contractors: 'electricians',
  plumbing_contractors: 'plumbers',
  flooring_contractors: 'flooring',
  painting_contractors: 'painting',
  waterproofing_contractors: 'waterproofing',
  contractors_for_interior: 'interiors',
  roofing_contractors: 'roofing',
  cleaning_services: 'cleaning',
  pest_control: 'pest_control',
  cctv_camera: 'cctv',
  pop_contractors: 'pop_installers',
  pop_false_ceiling_contractors: 'pop_installers',
};

export function canonicalServiceType(value: string): string {
  return Object.hasOwn(aliases, value) ? aliases[value]! : value;
}

/** Both old and canonical IDs remain searchable without rewriting provider records. */
export function serviceTypeAliases(value: string): string[] {
  const canonical = canonicalServiceType(value);
  return [
    canonical,
    ...Object.keys(aliases).filter((key) => key !== canonical && aliases[key] === canonical),
  ];
}
