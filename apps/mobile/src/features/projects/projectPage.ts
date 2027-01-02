import type { ProjectConfiguration, PublicProject } from '@buybuild/contracts/types';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import { formatArea } from '../../lib/area.ts';
import { propertyTypeLabel } from '@buybuild/utils/listing-facts';
import { imageUri } from '../../lib/images.ts';
import { shortType } from '../estate/listingCard.ts';
import type { LabelledPhoto } from '../estate/listingDisplay';
import { LAST_FREE_REVEAL, type ContactState } from '../reveals/contactState.ts';
import type { IconName } from '../ui/Icon';
import { monthYear, roomCounts } from './projectWords.ts';

export interface Stage {
  title: string;
  /** "Mar 2026", "Now", or nothing when the builder gave no date. */
  when: string | null;
  state: 'past' | 'current' | 'next';
}

const AT = { upcoming: 0, under_construction: 1, ready: 2 } as const;

/** Launch, building and handover, with the one the project is at. */
export function buildingStages(
  project: Pick<PublicProject, 'constructionStatus' | 'launchDate' | 'possessionDate'>,
): Stage[] {
  const at = AT[project.constructionStatus];
  const stages: [string, string | null][] = [
    ['New launch', monthYear(project.launchDate)],
    // Once it is ready the building is over, so it is not "under" anything.
    [at === 2 ? 'Construction' : 'Under construction', null],
    [at === 2 ? 'Ready to move' : 'Possession', monthYear(project.possessionDate)],
  ];
  return stages.map(([title, date], index) => ({
    title,
    when: index === at ? 'Now' : date,
    state: index < at ? 'past' : index === at ? 'current' : 'next',
  }));
}

const list = (words: readonly string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '');

/** "2 and 3 BHK flats, Gokul Road, Hubballi". */
export function factsLine(
  project: Pick<PublicProject, 'bedrooms' | 'configurations' | 'localityPublic' | 'city'>,
): string {
  const { isStudio, rooms } = roomCounts(project.bedrooms);
  const sizes = [isStudio ? '1 RK' : null, rooms.length > 0 ? `${list(rooms)} BHK` : null]
    .filter(Boolean)
    .join(', ');
  const areFlats =
    project.configurations.length > 0 &&
    project.configurations.every((unit) => unit.propertyType === 'apartment');
  const what = sizes && areFlats ? `${sizes} flats` : sizes;
  return [what, project.localityPublic.trim(), project.city.trim()].filter(Boolean).join(', ');
}

export interface UnitRow {
  title: string;
  price: string;
  /** "1,050 sq ft carpet, 1,480 built-up", or '' when neither was given. */
  areas: string;
}

function unitTitle({ bedrooms, propertyType }: ProjectConfiguration): string {
  if (bedrooms == null) return propertyTypeLabel(propertyType);
  return `${bedrooms === 0 ? '1 RK' : `${bedrooms} BHK`} ${shortType(propertyType)}`;
}

function unitPrice({ pricePaiseFrom: from, pricePaiseTo: to }: ProjectConfiguration): string {
  if (from == null) return to == null ? 'Price on request' : `Up to ${formatPropertyPrice(to)}`;
  if (to == null) return `From ${formatPropertyPrice(from)}`;
  return to === from
    ? formatPropertyPrice(from)
    : `${formatPropertyPrice(from)} to ${formatPropertyPrice(to)}`;
}

const squareFeet = (sqft: number) => formatArea(sqft).replace(' sq ft', '');

export function unitRows(units: readonly ProjectConfiguration[]): UnitRow[] {
  return units.map((unit) => ({
    title: unitTitle(unit),
    price: unitPrice(unit),
    areas: [
      unit.carpetAreaSqft && `${squareFeet(unit.carpetAreaSqft)} sq ft carpet`,
      unit.builtUpAreaSqft &&
        `${squareFeet(unit.builtUpAreaSqft)} ${unit.carpetAreaSqft ? '' : 'sq ft '}built-up`,
    ]
      .filter(Boolean)
      .join(', '),
  }));
}

/** The project's size in figures; only what the builder gave. */
export function landAndUnits(
  project: Pick<PublicProject, 'totalUnits' | 'towerCount' | 'landAreaSqft'>,
): { icon: IconName; value: string; label: string }[] {
  const { totalUnits, towerCount, landAreaSqft } = project;
  return [
    ...(towerCount
      ? [
          {
            icon: 'building' as const,
            value: String(towerCount),
            label: towerCount === 1 ? 'Tower' : 'Towers',
          },
        ]
      : []),
    ...(totalUnits
      ? [
          {
            icon: 'home' as const,
            value: String(totalUnits),
            label: totalUnits === 1 ? 'Unit' : 'Units',
          },
        ]
      : []),
    // The unit is in the word under it.
    ...(landAreaSqft
      ? [{ icon: 'area' as const, value: squareFeet(landAreaSqft), label: 'Sq ft of land' }]
      : []),
  ];
}

/** A project's photos, the cover first, or its floor plans. */
export function projectPhotos(
  media: PublicProject['media'],
  kind: 'photo' | 'floor_plan',
  baseUrl: string,
): LabelledPhoto[] {
  return media
    .filter((item) => item.kind === kind)
    .sort((a, b) => (kind === 'photo' ? Number(b.isCover) - Number(a.isCover) : 0))
    .flatMap((item) => {
      const uri = imageUri(item.url, baseUrl);
      return uri ? [{ uri, label: null }] : [];
    });
}

/** As a home is shared (`estate/listingPage.ts`): the link is in the words, since Android shares only those. */
export function projectShareMessage(
  { name, projectCode }: { name: string; projectCode: string },
  siteUrl: string,
): string {
  return siteUrl
    ? `${name}: ${siteUrl.replace(/\/+$/, '')}/properties/projects/${encodeURIComponent(projectCode)}`
    : `${name} (${projectCode}) on Buy N Build`;
}

/** Under "Ask the builder": what revealing shares and costs, said before the tap. */
export function talkWords(state: ContactState, isRevealed: boolean): string {
  const free = 'Asking a question is free.';
  if (isRevealed) return `You have this number. ${free}`;
  if (state.kind === 'can_reveal' && state.isFree)
    return `You revealed this before, so it is free. ${free}`;
  const cost =
    state.kind === 'can_reveal'
      ? state.remaining === 1
        ? LAST_FREE_REVEAL
        : `This uses 1 of your ${state.remaining} free reveals.`
      : state.kind === 'quota_reached'
        ? 'You have no free reveals left this month.'
        : null;
  return [
    'Revealing shares your name and number with the builder, so they can call you back.',
    cost,
    free,
  ]
    .filter(Boolean)
    .join(' ');
}
