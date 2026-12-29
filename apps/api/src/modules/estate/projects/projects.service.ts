import { randomInt } from 'node:crypto';
import type {
  Builder,
  BuilderDirectoryResult,
  BuilderInput,
  ModerateProjectRequest,
  OwnProject,
  ProjectCard,
  ProjectConfiguration,
  ProjectInput,
  PublicProject,
  StaffRole,
  VerifyProjectReraRequest,
} from '@buybuild/contracts/types';
import {
  contactDetailsCode,
  hasContactDetails,
  listingContactMessage,
  listingFieldProblem,
  REMOVED,
  scrubContactDetails as clean,
} from '@buybuild/contracts/contact-details';

import { assertCleanText } from '../../../platform/content/word-filter.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../../platform/http/app-error.js';
import type { AuditRepository } from '../../admin/audit.repository.js';
import { hasAnyStaffRole } from '../../identity/staff-roles.js';
import type { NotificationsService } from '../../notifications/notifications.service.js';
import { projectReviewed } from '../../notifications/review-messages.js';
import { makePhotoSizes, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripImageMetadata } from '../../../platform/storage/strip-metadata.js';
import type {
  BuilderDirectorySearch,
  BuilderRow,
  ConfigurationRow,
  MediaRow,
  ProjectRow,
  ProjectSearch,
  ProjectSummaryRow,
  ProjectsRepository,
} from './projects.repository.js';

export const MAX_PROJECT_MEDIA = 30;
const MEDIA_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EDITABLE: ReadonlyArray<ProjectRow['status']> = ['draft', 'changes_required'];
const BEING_BUILT: ReadonlyArray<ProjectRow['constructionStatus']> = ['upcoming', 'under_construction'];

type Repository = Pick<ProjectsRepository, keyof ProjectsRepository>;
type Storage = Pick<StorageService, 'save' | 'saveSized' | 'read' | 'readSized' | 'remove'>;

/** "Prestige Group & Sons" → "prestige-group-sons". */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'builder'
  );
}

/**
 * Whether a project may go for review, and if not, the first thing missing,
 * in words the builder can act on. Decided 2026-11-04: nothing still being
 * built goes live without a RERA number.
 */
export function submitProblem(
  project: Pick<ProjectRow, 'constructionStatus' | 'reraNumber' | 'reraState'>,
  photoCount: number,
  configurationCount: number,
): string | null {
  if (BEING_BUILT.includes(project.constructionStatus) && (!project.reraNumber || !project.reraState)) {
    return 'A project still being built needs its RERA number and state before it can go live.';
  }
  if (configurationCount === 0) return 'Add at least one unit type, such as 2 BHK apartments.';
  if (photoCount === 0) return 'Add at least one photo.';
  return null;
}

// Chat links, and the shorteners and link-in-bio pages that hide one.
const CONTACT_HOSTS = [
  'wa.me', 'whatsapp.com', 'wa.link', 't.me', 'telegram.me', 'm.me', 'ig.me',
  'bit.ly', 'tinyurl.com', 'linktr.ee', 'cutt.ly', 'rb.gy', 'goo.gl',
];

/**
 * A chat link, or contact details inside the address: a way to the builder, not
 * their website. An address that cannot be read counts as one.
 */
function isContactLink(url: string): boolean {
  try {
    const { username, password, hostname, port, pathname, search, hash } = new URL(url);
    const host = hostname.replace(/\.+$/, '');
    // The port goes with the path, as a number can start in one and end in the other.
    const rest = decodeURIComponent(`${port}${pathname}${search}${hash}`.replaceAll('+', ' '));
    return (
      username !== '' ||
      password !== '' ||
      CONTACT_HOSTS.some((name) => host === name || host.endsWith(`.${name}`)) ||
      /(?:\d[-._]?){10}/.test(host) ||
      hasContactDetails(rest)
    );
  } catch {
    return true;
  }
}

function cleanWebsite(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (trimmed === '') return null;
  try {
    const url = new URL(trimmed);
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !isContactLink(url.href)) return url.href;
  } catch {
    // fall through to the refusal below
  }
  throw new BadRequestError(
    'INVALID_WEBSITE',
    'The website must be a full http:// or https:// address, not a chat or short link, and without a phone number or email.',
  );
}

/** The audit action each moderation decision is recorded as. */
const MODERATION_ACTIONS = {
  approve: 'project.approved',
  request_changes: 'project.changes_requested',
  reject: 'project.taken_down',
} as const satisfies Record<ModerateProjectRequest['decision'], string>;

/*
 * Guests read all of this, and the builder's number is given out only by a
 * reveal. Contact details are refused on save; `clean` covers rows saved
 * before that check.
 */
function toBuilder(row: BuilderRow): Builder {
  return {
    id: row.id,
    slug: row.slug,
    name: clean(row.name),
    description: row.description && clean(row.description),
    logoUrl: row.logoUrl,
    establishedYear: row.establishedYear,
    website: row.website !== null && isContactLink(row.website) ? null : row.website,
    isVerified: row.isVerified,
  };
}

function toConfiguration(row: ConfigurationRow): ProjectConfiguration {
  return {
    propertyType: row.propertyType,
    bedrooms: row.bedrooms,
    carpetAreaSqft: row.carpetAreaSqft,
    builtUpAreaSqft: row.builtUpAreaSqft,
    pricePaiseFrom: row.pricePaiseFrom,
    pricePaiseTo: row.pricePaiseTo,
  };
}

function toCard(summary: ProjectSummaryRow): ProjectCard {
  const { project, builder } = summary;
  return {
    projectCode: project.projectCode,
    name: clean(project.name),
    constructionStatus: project.constructionStatus,
    localityPublic: clean(project.localityPublic),
    city: clean(project.city),
    coverImageUrl: summary.coverUrl,
    pricePaiseFrom: summary.pricePaiseFrom,
    pricePaiseTo: summary.pricePaiseTo,
    bedrooms: summary.bedrooms,
    possessionDate: project.possessionDate,
    builderName: clean(builder.name),
    builderSlug: builder.slug,
    isReraVerified: project.reraVerifiedAt !== null,
  };
}

function toPublic(
  summary: ProjectSummaryRow,
  configurations: ConfigurationRow[],
  media: MediaRow[],
  listingCodes: string[],
): PublicProject {
  const { project, builder } = summary;
  return {
    ...toCard(summary),
    description: clean(project.description),
    launchDate: project.launchDate,
    state: clean(project.state),
    pincode: project.pincode,
    latitude: project.latitude,
    longitude: project.longitude,
    landAreaSqft: project.landAreaSqft,
    towerCount: project.towerCount,
    totalUnits: project.totalUnits,
    amenities: project.amenities.map(clean),
    reraNumber: project.reraNumber,
    reraState: project.reraState && clean(project.reraState),
    configurations: configurations.map(toConfiguration),
    media: media.map((row) => ({ id: row.id, kind: row.kind as 'photo' | 'floor_plan', url: row.url, isCover: row.isCover })),
    builder: toBuilder(builder),
    listingCodes,
    publishedAt: project.publishedAt?.toISOString() ?? null,
  };
}

/** A number typed into a project would reach every guest and skip the reveal, as in a listing. */
function assertNoContactDetails(input: ProjectInput): void {
  const texts = {
    projectName: input.name,
    description: input.description,
    localityPublic: input.localityPublic,
    city: input.city,
    state: input.state,
    reraNumber: input.reraNumber,
  };
  for (const field of Object.keys(texts) as (keyof typeof texts)[]) {
    const problem = listingFieldProblem(field, texts[field]);
    if (problem !== null) throw new BadRequestError(contactDetailsCode(field), problem);
  }
  if (hasContactDetails(input.reraState ?? ''))
    throw new BadRequestError(
      'RERA_STATE_HAS_CONTACT_DETAILS',
      'Remove phone numbers, emails and links from the RERA state; buyers reach you through Buy N Build.',
    );
  // The name and locality sit side by side, so a number split across them is still one.
  if (hasContactDetails(`${input.name}, ${input.localityPublic}`))
    throw new BadRequestError(contactDetailsCode('localityPublic'), listingContactMessage('localityPublic'));
  // Together too: a number split across two amenities is still a number.
  if (hasContactDetails((input.amenities ?? []).join(', ')))
    throw new BadRequestError(
      'AMENITIES_HAS_CONTACT_DETAILS',
      'Remove phone numbers, emails and links from the amenities; buyers reach you through Buy N Build.',
    );
}

/** What a project form sends, as columns: blanks become nulls, text is trimmed, blocked words and contact details refused. */
function projectColumns(input: ProjectInput) {
  assertNoContactDetails(input);
  assertCleanText({
    name: input.name,
    description: input.description,
    locality: input.localityPublic,
    city: input.city,
    state: input.state,
    amenities: input.amenities?.join(', '),
  });
  const text = (value: string | null | undefined) => {
    const trimmed = value?.trim() ?? '';
    return trimmed === '' ? null : trimmed;
  };
  return {
    name: input.name.trim(),
    description: input.description?.trim() ?? '',
    constructionStatus: input.constructionStatus,
    launchDate: input.launchDate ?? null,
    possessionDate: input.possessionDate ?? null,
    localityPublic: input.localityPublic.trim(),
    city: input.city.trim(),
    state: input.state.trim(),
    pincode: input.pincode ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    landAreaSqft: input.landAreaSqft ?? null,
    towerCount: input.towerCount ?? null,
    totalUnits: input.totalUnits ?? null,
    amenities: [...new Set((input.amenities ?? []).map((item) => item.trim()).filter(Boolean))],
    reraNumber: text(input.reraNumber)?.toUpperCase() ?? null,
    reraState: text(input.reraState),
  };
}

/**
 * New-build projects and the builders who post them.
 *
 * Only an approved builder or developer representative runs a builder and posts
 * its projects (decided 2026-11-04). A project goes through the same review as
 * a listing; enquiries go to the representative through the reveal flow, so no
 * phone number is ever in a project payload.
 */
export class ProjectsService {
  constructor(
    private readonly repository: Repository,
    private readonly storage: Storage,
    /** True for an approved agent application of builder or developer type. */
    private readonly isApprovedBuilder: (userId: string) => Promise<boolean>,
    private readonly notifications: Pick<NotificationsService, 'record'> | undefined,
    /** Staff decisions on projects and builders; written after each one, never before. */
    private readonly audit: Pick<AuditRepository, 'record'>,
  ) {}

  // --- builder profile ------------------------------------------------------

  private async requireBuilderRep(userId: string): Promise<void> {
    if (!(await this.isApprovedBuilder(userId))) {
      throw new ForbiddenError(
        'NOT_A_BUILDER',
        'Projects are posted by approved builder or developer representatives. Apply through the agent programme.',
      );
    }
  }

  async myBuilder(userId: string): Promise<Builder | null> {
    await this.requireBuilderRep(userId);
    const row = await this.repository.findBuilderByManager(userId);
    return row ? toBuilder(row) : null;
  }

  async saveMyBuilder(userId: string, input: BuilderInput): Promise<Builder> {
    await this.requireBuilderRep(userId);
    const name = input.name.trim();
    // Public at once: an approved builder's page is not reviewed again.
    assertCleanText({ name, description: input.description });
    if (hasContactDetails(name) || hasContactDetails(input.description ?? ''))
      throw new BadRequestError(
        'CONTACT_DETAILS_IN_BUILDER',
        'Remove phone numbers, emails and links from the name and about text; buyers reach you through Buy N Build.',
      );
    if (name.length < 2) throw new BadRequestError('INVALID_NAME', 'Give the builder’s name.');

    const existing = await this.repository.findBuilderByManager(userId);
    let slug = existing?.slug ?? slugify(name);
    if (!existing) {
      // Two builders may share a name; the second gets a short suffix.
      for (let attempt = 0; await this.repository.isSlugTaken(slug, userId); attempt += 1) {
        if (attempt > 5) throw new ConflictError('SLUG_TAKEN', 'Try a more specific builder name.');
        slug = `${slugify(name)}-${randomInt(100, 1000)}`;
      }
    }

    const row = await this.repository.saveBuilder({
      slug,
      name,
      description: input.description?.trim() ?? '',
      establishedYear: input.establishedYear ?? null,
      website: cleanWebsite(input.website),
      managedByUserId: userId,
      logoUrl: existing?.logoUrl ?? null,
    });
    return toBuilder(row);
  }

  // --- own projects ---------------------------------------------------------

  private async own(projectId: string, userId: string): Promise<ProjectRow> {
    const project = await this.repository.findOwn(projectId, userId);
    if (!project) throw new NotFoundError('PROJECT_NOT_FOUND', 'No such project on this account.');
    return project;
  }

  private async ownView(projectId: string): Promise<OwnProject> {
    const [view] = await this.views([projectId]);
    if (!view) throw new NotFoundError('PROJECT_NOT_FOUND', 'No such project.');
    return view;
  }

  /** Full views of several projects in three queries, whatever their status. */
  private async views(projectIds: string[]): Promise<OwnProject[]> {
    const [summaries, configurations, media] = await Promise.all([
      this.repository.listSummariesByIds(projectIds),
      this.repository.listConfigurations(projectIds),
      this.repository.listMedia(projectIds),
    ]);
    const order = new Map(projectIds.map((id, index) => [id, index]));
    return summaries
      .sort((a, b) => (order.get(a.project.id) ?? 0) - (order.get(b.project.id) ?? 0))
      .map((summary) => ({
        ...toPublic(
          summary,
          configurations.filter((row) => row.projectId === summary.project.id),
          media.filter((row) => row.projectId === summary.project.id),
          [],
        ),
        id: summary.project.id,
        status: summary.project.status,
        reviewerFeedback: summary.project.reviewerFeedback,
        updatedAt: summary.project.updatedAt.toISOString(),
      }));
  }

  async listMine(userId: string): Promise<OwnProject[]> {
    const rows = await this.repository.listOwn(userId);
    return this.views(rows.map((row) => row.id));
  }

  async getMine(projectId: string, userId: string): Promise<OwnProject> {
    await this.own(projectId, userId);
    return this.ownView(projectId);
  }

  async create(userId: string, input: ProjectInput): Promise<OwnProject> {
    await this.requireBuilderRep(userId);
    const builder = await this.repository.findBuilderByManager(userId);
    if (!builder) {
      throw new BadRequestError('BUILDER_PROFILE_REQUIRED', 'Set up your builder profile before adding a project.');
    }
    const project = await this.repository.create({
      ...projectColumns(input),
      projectCode: `PRJ-${new Date().getFullYear()}-${randomInt(100000, 1000000)}`,
      builderId: builder.id,
      postedByUserId: userId,
    });
    return this.ownView(project.id);
  }

  async update(projectId: string, userId: string, input: ProjectInput): Promise<OwnProject> {
    const updated = await this.repository.updateEditable(projectId, userId, projectColumns(input));
    if (!updated) {
      await this.own(projectId, userId);
      throw new ConflictError('PROJECT_LOCKED', 'This project is in review or live. It can be edited when it is sent back.');
    }
    return this.ownView(projectId);
  }

  async setConfigurations(projectId: string, userId: string, rows: ProjectConfiguration[]): Promise<OwnProject> {
    const project = await this.own(projectId, userId);
    if (!EDITABLE.includes(project.status)) {
      throw new ConflictError('PROJECT_LOCKED', 'This project is in review or live. It can be edited when it is sent back.');
    }
    for (const row of rows) {
      if (row.pricePaiseFrom != null && row.pricePaiseTo != null && row.pricePaiseTo < row.pricePaiseFrom) {
        throw new BadRequestError('INVALID_PRICE_RANGE', 'A unit type’s “to” price cannot be below its “from” price.');
      }
    }
    await this.repository.replaceConfigurations(
      projectId,
      rows.map((row) => ({
        propertyType: row.propertyType,
        bedrooms: row.bedrooms ?? null,
        carpetAreaSqft: row.carpetAreaSqft ?? null,
        builtUpAreaSqft: row.builtUpAreaSqft ?? null,
        pricePaiseFrom: row.pricePaiseFrom ?? null,
        pricePaiseTo: row.pricePaiseTo ?? null,
      })),
    );
    return this.ownView(projectId);
  }

  async addMedia(
    projectId: string,
    userId: string,
    kind: string,
    bytes: Buffer,
    contentType: string,
  ): Promise<OwnProject> {
    const project = await this.own(projectId, userId);
    if (!EDITABLE.includes(project.status)) {
      throw new ConflictError('PROJECT_LOCKED', 'This project is in review or live. It can be edited when it is sent back.');
    }
    if (kind !== 'photo' && kind !== 'floor_plan') {
      throw new BadRequestError('INVALID_KIND', 'Upload a photo or a floor plan.');
    }
    if (!MEDIA_TYPES.has(contentType) || bytes.length === 0) {
      throw new BadRequestError('INVALID_IMAGE', 'Upload a JPEG, PNG or WebP image.');
    }

    // Metadata is stripped: a photo's GPS would publish more than the project says.
    const clean = stripImageMetadata(bytes, contentType);
    // Before storage: a photo too large or broken to resize is refused, not kept.
    const sizes = await makePhotoSizes(clean);
    const stored = await this.storage.save('projects', clean, contentType);
    try {
      await Promise.all(sizes.map((size) => this.storage.saveSized(stored.key, size.width, size.bytes)));
      const added = await this.repository.addMedia(
        {
          projectId,
          kind,
          storageKey: stored.key,
          contentType: stored.contentType,
          sizeBytes: stored.sizeBytes,
        },
        MAX_PROJECT_MEDIA,
        (id) => `/v1/projects/media/${id}`,
      );
      if (!added) {
        throw new ConflictError('TOO_MANY_IMAGES', `A project can have ${MAX_PROJECT_MEDIA} images. Remove one to add another.`);
      }
    } catch (error) {
      // No row, no file.
      await this.storage.remove(stored.key);
      throw error;
    }
    return this.ownView(projectId);
  }

  async removeMedia(projectId: string, mediaId: string, userId: string): Promise<void> {
    const project = await this.own(projectId, userId);
    if (!EDITABLE.includes(project.status)) {
      throw new ConflictError('PROJECT_LOCKED', 'This project is in review or live. It can be edited when it is sent back.');
    }
    const removed = await this.repository.removeMedia(projectId, mediaId);
    if (removed) await this.storage.remove(removed.storageKey);
  }

  /** With a width, the smaller WebP copy; the original for a picture that has none. */
  async mediaFile(mediaId: string, viewer: { id: string; staffRoles: readonly StaffRole[] } | null, width?: PhotoWidth) {
    const file = await this.repository.findMediaFile(mediaId);
    // An unpublished project's images are the poster's and staff's (who review them);
    // anyone else gets "not found", not "forbidden".
    const isAllowed =
      file?.status === 'published' ||
      (viewer !== null && (viewer.id === file?.postedByUserId || hasAnyStaffRole(viewer.staffRoles, ['moderator'])));
    if (!file || !isAllowed) {
      throw new NotFoundError('NOT_FOUND', 'Not found.');
    }
    if (width !== undefined) {
      // A floor plan's labels do not survive the card size, so it is never served below 1600.
      const sized = await this.storage.readSized(file.storageKey, file.kind === 'floor_plan' ? 1600 : width);
      if (sized !== null) return sized;
    }
    return this.storage.read(file.storageKey);
  }

  async submit(projectId: string, userId: string): Promise<OwnProject> {
    const project = await this.own(projectId, userId);
    if (!EDITABLE.includes(project.status)) {
      throw new ConflictError('NOT_SUBMITTABLE', 'This project is already in review or live.');
    }
    const [configurations, media] = await Promise.all([
      this.repository.listConfigurations([projectId]),
      this.repository.listMedia([projectId]),
    ]);
    const problem = submitProblem(
      project,
      media.filter((row) => row.kind === 'photo').length,
      configurations.length,
    );
    if (problem) throw new BadRequestError('NOT_READY_FOR_REVIEW', problem);

    await this.repository.setStatus(projectId, EDITABLE, 'pending_review', { reviewerFeedback: null });
    return this.ownView(projectId);
  }

  // --- public ---------------------------------------------------------------

  async search(filters: ProjectSearch): Promise<{ items: ProjectCard[]; total: number }> {
    const { rows, total } = await this.repository.searchPublished(filters);
    return { items: rows.map(toCard), total };
  }

  async publicProject(projectCode: string): Promise<PublicProject> {
    const summary = await this.repository.findPublishedByCode(projectCode);
    if (!summary) throw new NotFoundError('PROJECT_NOT_FOUND', 'This project is not on Buy N Build.');
    const [configurations, media, listingCodes] = await Promise.all([
      this.repository.listConfigurations([summary.project.id]),
      this.repository.listMedia([summary.project.id]),
      this.repository.listLiveListingCodes(summary.project.id),
    ]);
    return toPublic(summary, configurations, media, listingCodes);
  }

  /** The builder directory: only builders with something live, and no contact field. */
  async listBuilders(filters: BuilderDirectorySearch): Promise<BuilderDirectoryResult> {
    const { rows, total } = await this.repository.listPublicBuilders(filters);
    return {
      items: rows.map((row) => ({
        ...toBuilder(row.builder),
        projectCount: row.projectCount,
        // A city that was only a number has no letter left once it is removed.
        cities: [...new Set(row.cities.map(clean))].filter((city) => /\p{L}/u.test(city.replaceAll(REMOVED, ''))),
      })),
      total,
    };
  }

  async builderPage(slug: string): Promise<{ builder: Builder; projects: ProjectCard[] }> {
    const builder = await this.repository.findBuilderBySlug(slug);
    if (!builder) throw new NotFoundError('BUILDER_NOT_FOUND', 'This builder is not on Buy N Build.');
    const { rows } = await this.repository.searchPublished({ builderSlug: slug, limit: 60, offset: 0 });
    return { builder: toBuilder(builder), projects: rows.map(toCard) };
  }

  /** The representative behind a builder's page and its name, for a block; never a phone. */
  async builderOwner(slug: string): Promise<{ userId: string; label: string } | null> {
    const builder = await this.repository.findBuilderBySlug(slug);
    return builder === null ? null : { userId: builder.managedByUserId, label: builder.name };
  }

  // --- staff ----------------------------------------------------------------

  async reviewQueue(): Promise<OwnProject[]> {
    return this.views(await this.repository.reviewQueueIds());
  }

  async moderate(projectId: string, body: ModerateProjectRequest, adminUserId: string): Promise<OwnProject> {
    const feedback = body.reviewerFeedback?.trim() ?? '';
    if (body.decision !== 'approve' && feedback === '') {
      throw new BadRequestError('FEEDBACK_REQUIRED', 'Tell the builder what to change or why it was taken down.');
    }
    const notifications = this.notifications;
    // The builder hears about it in the same transaction as the decision.
    const tell =
      notifications &&
      (async (tx: Parameters<typeof notifications.record>[0], row: ProjectRow) => {
        await notifications.record(tx, projectReviewed(row.status as 'published' | 'changes_required' | 'archived', row));
      });
    const outcome =
      body.decision === 'approve'
        ? await this.repository.setStatus(
            projectId,
            ['pending_review'],
            'published',
            { publishedAt: new Date(), reviewerFeedback: null },
            tell,
          )
        : await this.repository.setStatus(
            projectId,
            ['pending_review', 'published'],
            body.decision === 'request_changes' ? 'changes_required' : 'archived',
            { reviewerFeedback: feedback },
            tell,
          );
    if (!outcome) throw new NotFoundError('PROJECT_NOT_PENDING', 'No project in review with that id.');
    // Taking down a live project and turning down a submission differ only by where it came from.
    await this.audit.record({
      action: MODERATION_ACTIONS[body.decision],
      actorUserId: adminUserId,
      detail: {
        previousStatus: outcome.previousStatus,
        reviewerFeedback: body.decision === 'approve' ? null : feedback,
      },
      subjectType: 'project',
      subjectId: outcome.row.projectCode,
    });
    return this.ownView(projectId);
  }

  /** Verifying names the number and state staff checked, so one the builder changed meanwhile is refused. */
  async setReraVerified(
    projectId: string,
    body: VerifyProjectReraRequest,
    adminUserId: string,
  ): Promise<OwnProject> {
    const { isVerified } = body;
    // As `projectColumns` stores them.
    const number = body.reraNumber?.trim().toUpperCase() ?? '';
    if (isVerified && number === '') {
      throw new BadRequestError('INVALID_REQUEST_BODY', 'Say which RERA number you checked on the register.');
    }
    const project = await this.repository.findSummaryById(projectId);
    if (!project) throw new NotFoundError('PROJECT_NOT_FOUND', 'No such project.');
    if (isVerified && !project.project.reraNumber) {
      throw new BadRequestError('NO_RERA_NUMBER', 'This project has no RERA number to verify.');
    }
    const row = await this.repository.setReraVerified(
      projectId,
      isVerified ? new Date() : null,
      isVerified ? { number, state: body.reraState?.trim() || null } : null,
    );
    if (!row) {
      if (!isVerified) throw new NotFoundError('PROJECT_NOT_FOUND', 'No such project.');
      throw new ConflictError(
        'RERA_NUMBER_CHANGED',
        'The builder changed the RERA number or state since you opened it. Reload and check again.',
      );
    }
    await this.audit.record({
      action: isVerified ? 'project.rera_verified' : 'project.rera_unverified',
      actorUserId: adminUserId,
      detail: { reraNumber: row.reraNumber, reraState: row.reraState, wasVerified: project.project.reraVerifiedAt !== null },
      subjectType: 'project',
      subjectId: row.projectCode,
    });
    return this.ownView(projectId);
  }

  async setBuilderVerified(builderId: string, isVerified: boolean, adminUserId: string): Promise<Builder> {
    const row = await this.repository.setBuilderVerified(builderId, isVerified);
    if (!row) throw new NotFoundError('BUILDER_NOT_FOUND', 'No such builder.');
    await this.audit.record({
      action: isVerified ? 'builder.verified' : 'builder.unverified',
      actorUserId: adminUserId,
      detail: { name: row.name },
      subjectType: 'builder',
      subjectId: row.slug,
    });
    return toBuilder(row);
  }

  // --- for reveals ----------------------------------------------------------

  findContactSubject(projectCode: string) {
    return this.repository.findContactSubject(projectCode);
  }

  listCodesPostedBy(userId: string) {
    return this.repository.listCodesPostedBy(userId);
  }
}
