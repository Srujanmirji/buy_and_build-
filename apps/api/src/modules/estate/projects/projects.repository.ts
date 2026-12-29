import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import { inCity } from '../../geo/city-names.js';
import { isActiveAccount, lockActiveAccount } from '../../identity/account-lock.js';
import type { Executor } from '../../notifications/notifications.repository.js';
import { builders, listings, projectConfigurations, projectMedia, projects } from '../estate.schema.js';

export type ProjectRow = typeof projects.$inferSelect;
export type BuilderRow = typeof builders.$inferSelect;
export type ConfigurationRow = typeof projectConfigurations.$inferSelect;
export type MediaRow = typeof projectMedia.$inferSelect;
export type NewProject = Omit<typeof projects.$inferInsert, 'id' | 'status' | 'createdAt' | 'updatedAt'>;
export type ProjectChanges = Partial<
  Omit<typeof projects.$inferInsert, 'id' | 'projectCode' | 'builderId' | 'postedByUserId' | 'status'>
>;
export type ConfigurationInput = Omit<typeof projectConfigurations.$inferInsert, 'id' | 'projectId'>;

export interface ProjectSearch {
  city?: string;
  q?: string;
  construction?: Array<ProjectRow['constructionStatus']>;
  bedrooms?: number[];
  builderSlug?: string;
  limit: number;
  offset: number;
}

export interface BuilderDirectorySearch {
  q?: string;
  city?: string;
  verifiedOnly?: boolean;
  limit: number;
  offset: number;
}

/** A builder and what it has live: counted in the same query as the page of builders. */
export interface BuilderDirectoryRow {
  builder: BuilderRow;
  projectCount: number;
  cities: string[];
}

/** One card's worth: the project, its builder, and the unit mix summed up in the same query. */
export interface ProjectSummaryRow {
  project: ProjectRow;
  builder: BuilderRow;
  coverUrl: string | null;
  pricePaiseFrom: number | null;
  pricePaiseTo: number | null;
  bedrooms: number[];
}

const EDITABLE = ['draft', 'changes_required'] as const;

/**
 * Projects, builders, their unit mix and media: all in the estate schema.
 *
 * A page of results is one query. The price range, BHK list and cover come
 * from correlated subqueries rather than a query per project, because a list
 * that asks once per row is the slowest page on the site.
 */
/**
 * Every write to a project's images or status takes this lock first, as account deletion
 * does (account-lock.ts), so the two never deadlock. False when the account is gone.
 */
async function lockProjectOwner(tx: Executor, projectId: string): Promise<boolean> {
  const [project] = await tx
    .select({ ownerId: projects.postedByUserId })
    .from(projects)
    .where(eq(projects.id, projectId));
  return project !== undefined && lockActiveAccount(tx, project.ownerId);
}

export class ProjectsRepository {
  constructor(private readonly database: NodePgDatabase) {}

  // --- builders -----------------------------------------------------------

  async findBuilderByManager(userId: string): Promise<BuilderRow | null> {
    const [row] = await this.database
      .select()
      .from(builders)
      .where(eq(builders.managedByUserId, userId))
      .limit(1);
    return row ?? null;
  }

  /** Null too when its account is gone and nothing of its is live: a deleted account's page comes down. */
  async findBuilderBySlug(slug: string): Promise<BuilderRow | null> {
    const [builder] = await this.database.select().from(builders).where(eq(builders.slug, slug)).limit(1);
    if (!builder || (await isActiveAccount(this.database, builder.managedByUserId))) return builder ?? null;
    const [live] = await this.database
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.builderId, builder.id), eq(projects.status, 'published')))
      .limit(1);
    return live ? builder : null;
  }

  async isSlugTaken(slug: string, exceptUserId: string): Promise<boolean> {
    const [row] = await this.database
      .select({ id: builders.id })
      .from(builders)
      .where(and(eq(builders.slug, slug), sql`${builders.managedByUserId} <> ${exceptUserId}`))
      .limit(1);
    return Boolean(row);
  }

  /** One builder per representative: saving again updates it. The slug is kept once set. */
  async saveBuilder(input: Omit<typeof builders.$inferInsert, 'id' | 'isVerified' | 'createdAt' | 'updatedAt'>) {
    const [row] = await this.database
      .insert(builders)
      .values(input)
      .onConflictDoUpdate({
        target: builders.managedByUserId,
        set: {
          name: input.name,
          description: input.description,
          establishedYear: input.establishedYear,
          website: input.website,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  }

  async setBuilderVerified(builderId: string, isVerified: boolean): Promise<BuilderRow | null> {
    const [row] = await this.database
      .update(builders)
      .set({ isVerified, updatedAt: new Date() })
      .where(eq(builders.id, builderId))
      .returning();
    return row ?? null;
  }

  async findBuilderById(builderId: string): Promise<BuilderRow | null> {
    const [row] = await this.database.select().from(builders).where(eq(builders.id, builderId)).limit(1);
    return row ?? null;
  }

  // --- a representative's own projects ------------------------------------

  async create(input: NewProject): Promise<ProjectRow> {
    const [row] = await this.database.insert(projects).values(input).returning();
    return row;
  }

  async findOwn(projectId: string, userId: string): Promise<ProjectRow | null> {
    const [row] = await this.database
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.postedByUserId, userId)))
      .limit(1);
    return row ?? null;
  }

  async listOwn(userId: string): Promise<ProjectRow[]> {
    return this.database
      .select()
      .from(projects)
      .where(eq(projects.postedByUserId, userId))
      .orderBy(desc(projects.updatedAt))
      .limit(100);
  }

  /**
   * Changes only while it is a draft or sent back: a live page is changed through review, not around it.
   * The RERA mark belongs to the number and state staff checked, so changing either clears it. Compared in the
   * database against the stored values, so it holds whatever was read before.
   */
  async updateEditable(
    projectId: string,
    userId: string,
    changes: ProjectChanges & { reraNumber: string | null; reraState: string | null },
  ): Promise<ProjectRow | null> {
    const same = sql`(${projects.reraNumber} is not distinct from ${changes.reraNumber} and ${projects.reraState} is not distinct from ${changes.reraState})`;
    const [row] = await this.database
      .update(projects)
      .set({ ...changes, reraVerifiedAt: sql`case when ${same} then ${projects.reraVerifiedAt} end`, updatedAt: new Date() })
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.postedByUserId, userId),
          inArray(projects.status, [...EDITABLE]),
        ),
      )
      .returning();
    return row ?? null;
  }

  /**
   * Moves a project between states; `send` runs in the same transaction, so a notice is never sent for a change that
   * rolled back. Also returns the status it moved from, read under the same row lock, for the audit log.
   */
  async setStatus(
    projectId: string,
    from: ReadonlyArray<ProjectRow['status']>,
    to: ProjectRow['status'],
    extra: ProjectChanges = {},
    send?: (tx: Executor, row: ProjectRow) => Promise<void>,
  ): Promise<{ row: ProjectRow; previousStatus: ProjectRow['status'] } | null> {
    return this.database.transaction(async (tx) => {
      await lockProjectOwner(tx, projectId);
      const [before] = await tx
        .select({ status: projects.status })
        .from(projects)
        .where(and(eq(projects.id, projectId), inArray(projects.status, [...from])))
        .for('update');
      if (!before) return null;
      const [row] = await tx
        .update(projects)
        .set({ ...extra, status: to, updatedAt: new Date() })
        .where(eq(projects.id, projectId))
        .returning();
      if (send) await send(tx, row!);
      return { row: row!, previousStatus: before.status };
    });
  }

  /** `checked` is what staff saw on the register: the mark is written only while the row still says the same. */
  async setReraVerified(
    projectId: string,
    at: Date | null,
    checked: { number: string; state: string | null } | null,
  ): Promise<ProjectRow | null> {
    const [row] = await this.database
      .update(projects)
      .set({ reraVerifiedAt: at, updatedAt: new Date() })
      .where(
        and(
          eq(projects.id, projectId),
          checked
            ? and(eq(projects.reraNumber, checked.number), sql`${projects.reraState} is not distinct from ${checked.state}`)
            : undefined,
        ),
      )
      .returning();
    return row ?? null;
  }

  async listConfigurations(projectIds: string[]): Promise<ConfigurationRow[]> {
    if (projectIds.length === 0) return [];
    return this.database
      .select()
      .from(projectConfigurations)
      .where(inArray(projectConfigurations.projectId, projectIds))
      .orderBy(asc(projectConfigurations.sortOrder));
  }

  /** The whole unit mix at once, so a half-saved mix never shows. */
  async replaceConfigurations(projectId: string, rows: ConfigurationInput[]): Promise<void> {
    await this.database.transaction(async (tx) => {
      await tx.delete(projectConfigurations).where(eq(projectConfigurations.projectId, projectId));
      if (rows.length > 0) {
        await tx
          .insert(projectConfigurations)
          .values(rows.map((row, sortOrder) => ({ ...row, projectId, sortOrder })));
      }
    });
  }

  // --- media ----------------------------------------------------------------

  async listMedia(projectIds: string[]): Promise<MediaRow[]> {
    if (projectIds.length === 0) return [];
    return this.database
      .select()
      .from(projectMedia)
      .where(inArray(projectMedia.projectId, projectIds))
      .orderBy(desc(projectMedia.isCover), asc(projectMedia.sortOrder), asc(projectMedia.createdAt));
  }

  /**
   * Adds one image under the count limit, in a transaction so two uploads at
   * once cannot both slip under it. The first photo becomes the cover.
   */
  async addMedia(
    input: Omit<typeof projectMedia.$inferInsert, 'id' | 'isCover' | 'sortOrder' | 'createdAt' | 'url'>,
    limit: number,
    urlFor: (id: string) => string,
  ): Promise<MediaRow | null> {
    return this.database.transaction(async (tx) => {
      // Its owner's account was deleted while the image was uploading: keep nothing.
      if (!(await lockProjectOwner(tx, input.projectId))) return null;

      const existing = await tx
        .select({ kind: projectMedia.kind })
        .from(projectMedia)
        .where(eq(projectMedia.projectId, input.projectId))
        .for('update');
      if (existing.length >= limit) return null;

      const isCover = input.kind === 'photo' && !existing.some((row) => row.kind === 'photo');
      const [row] = await tx
        .insert(projectMedia)
        .values({ ...input, url: '', isCover, sortOrder: existing.length })
        .returning();
      const [withUrl] = await tx
        .update(projectMedia)
        .set({ url: urlFor(row.id) })
        .where(eq(projectMedia.id, row.id))
        .returning();
      return withUrl;
    });
  }

  /** Removes one image; if it was the cover, the next photo takes over. */
  async removeMedia(projectId: string, mediaId: string): Promise<MediaRow | null> {
    return this.database.transaction(async (tx) => {
      if (!(await lockProjectOwner(tx, projectId))) return null;
      const [removed] = await tx
        .delete(projectMedia)
        .where(and(eq(projectMedia.id, mediaId), eq(projectMedia.projectId, projectId)))
        .returning();
      if (!removed?.isCover) return removed ?? null;

      const [next] = await tx
        .select({ id: projectMedia.id })
        .from(projectMedia)
        .where(and(eq(projectMedia.projectId, projectId), eq(projectMedia.kind, 'photo')))
        .orderBy(asc(projectMedia.sortOrder))
        .limit(1);
      if (next) await tx.update(projectMedia).set({ isCover: true }).where(eq(projectMedia.id, next.id));
      return removed;
    });
  }

  /** The bytes' key, and who may see them: anyone once published, otherwise only the poster. */
  async findMediaFile(mediaId: string) {
    const [row] = await this.database
      .select({
        storageKey: projectMedia.storageKey,
        kind: projectMedia.kind,
        status: projects.status,
        postedByUserId: projects.postedByUserId,
      })
      .from(projectMedia)
      .innerJoin(projects, eq(projects.id, projectMedia.projectId))
      .where(eq(projectMedia.id, mediaId))
      .limit(1);
    return row ?? null;
  }

  // --- public reads -----------------------------------------------------------

  private summaryColumns() {
    return {
      project: projects,
      builder: builders,
      coverUrl: sql<string | null>`(
        select m.url from ${projectMedia} m
        where m.project_id = ${projects.id} and m.kind = 'photo'
        order by m.is_cover desc, m.sort_order asc limit 1)`,
      pricePaiseFrom: sql<number | null>`(
        select min(c.price_paise_from)::bigint from ${projectConfigurations} c where c.project_id = ${projects.id})`.mapWith(
        (value) => (value === null ? null : Number(value)),
      ),
      pricePaiseTo: sql<number | null>`(
        select max(coalesce(c.price_paise_to, c.price_paise_from))::bigint from ${projectConfigurations} c
        where c.project_id = ${projects.id})`.mapWith((value) => (value === null ? null : Number(value))),
      bedrooms: sql<number[]>`coalesce((
        select array_agg(distinct c.bedrooms order by c.bedrooms) from ${projectConfigurations} c
        where c.project_id = ${projects.id} and c.bedrooms is not null), '{}')`,
    };
  }

  async searchPublished(filters: ProjectSearch): Promise<{ rows: ProjectSummaryRow[]; total: number }> {
    const conditions: SQL[] = [eq(projects.status, 'published')];
    if (filters.city) conditions.push(inCity(projects.city, projects.pincode, filters.city));
    if (filters.q) {
      const like = `%${filters.q.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
      conditions.push(
        sql`(${projects.name} ilike ${like} or ${projects.localityPublic} ilike ${like} or ${builders.name} ilike ${like})`,
      );
    }
    if (filters.construction?.length) conditions.push(inArray(projects.constructionStatus, filters.construction));
    if (filters.builderSlug) conditions.push(eq(builders.slug, filters.builderSlug));
    if (filters.bedrooms?.length) {
      const exact = filters.bedrooms.filter((count) => count < 4);
      const fourPlus = filters.bedrooms.includes(4);
      conditions.push(sql`exists (
        select 1 from ${projectConfigurations} c where c.project_id = ${projects.id}
        and (${exact.length ? sql`c.bedrooms in (${sql.join(exact.map((n) => sql`${n}`), sql`, `)})` : sql`false`}
          or ${fourPlus ? sql`c.bedrooms >= 4` : sql`false`}))`);
    }
    const where = and(...conditions);

    const [rows, [counted]] = await Promise.all([
      this.database
        .select(this.summaryColumns())
        .from(projects)
        .innerJoin(builders, eq(builders.id, projects.builderId))
        .where(where)
        .orderBy(desc(projects.publishedAt))
        .limit(filters.limit)
        .offset(filters.offset),
      this.database
        .select({ total: sql<number>`count(*)::int` })
        .from(projects)
        .innerJoin(builders, eq(builders.id, projects.builderId))
        .where(where),
    ]);
    return { rows, total: counted?.total ?? 0 };
  }

  /**
   * Builders with at least one published project: one grouped query for the page and one for
   * the total. A builder with nothing live is not listed, so the directory never leads to an
   * empty profile.
   */
  async listPublicBuilders(
    filters: BuilderDirectorySearch,
  ): Promise<{ rows: BuilderDirectoryRow[]; total: number }> {
    const conditions: SQL[] = [eq(projects.status, 'published')];
    if (filters.q) {
      const like = `%${filters.q.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
      conditions.push(sql`${builders.name} ilike ${like}`);
    }
    if (filters.verifiedOnly) conditions.push(eq(builders.isVerified, true));
    // A builder matches a city when any live project is there; its card still lists every city.
    if (filters.city) {
      conditions.push(sql`exists (
        select 1 from ${projects} p where p.builder_id = ${builders.id}
        and p.status = 'published' and ${inCity(sql`p.city`, sql`p.pincode`, filters.city)})`);
    }
    const where = and(...conditions);
    const projectCount = sql<number>`count(${projects.id})::int`;

    const [rows, [counted]] = await Promise.all([
      this.database
        .select({
          builder: builders,
          projectCount,
          cities: sql<string[]>`array_agg(distinct ${projects.city} order by ${projects.city})`,
        })
        .from(builders)
        .innerJoin(projects, eq(projects.builderId, builders.id))
        .where(where)
        .groupBy(builders.id)
        .orderBy(desc(builders.isVerified), desc(projectCount), asc(builders.name))
        .limit(filters.limit)
        .offset(filters.offset),
      this.database
        .select({ total: sql<number>`count(distinct ${builders.id})::int` })
        .from(builders)
        .innerJoin(projects, eq(projects.builderId, builders.id))
        .where(where),
    ]);
    return { rows, total: counted?.total ?? 0 };
  }

  async findPublishedByCode(projectCode: string): Promise<ProjectSummaryRow | null> {
    const [row] = await this.database
      .select(this.summaryColumns())
      .from(projects)
      .innerJoin(builders, eq(builders.id, projects.builderId))
      .where(and(eq(projects.projectCode, projectCode), eq(projects.status, 'published')))
      .limit(1);
    return row ?? null;
  }

  /** The summary for a representative's own project or a staff review, in any state. */
  async findSummaryById(projectId: string): Promise<ProjectSummaryRow | null> {
    const [row] = await this.database
      .select(this.summaryColumns())
      .from(projects)
      .innerJoin(builders, eq(builders.id, projects.builderId))
      .where(eq(projects.id, projectId))
      .limit(1);
    return row ?? null;
  }

  async listSummariesByIds(projectIds: string[]): Promise<ProjectSummaryRow[]> {
    if (projectIds.length === 0) return [];
    return this.database
      .select(this.summaryColumns())
      .from(projects)
      .innerJoin(builders, eq(builders.id, projects.builderId))
      .where(inArray(projects.id, projectIds))
      .orderBy(desc(projects.updatedAt));
  }

  async reviewQueueIds(limit = 100): Promise<string[]> {
    const rows = await this.database
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.status, 'pending_review'))
      .orderBy(asc(projects.updatedAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  /** Live listings for units in this project. */
  async listLiveListingCodes(projectId: string): Promise<string[]> {
    const rows = await this.database
      .select({ code: listings.listingCode })
      .from(listings)
      .where(and(eq(listings.projectId, projectId), eq(listings.status, 'published')))
      .orderBy(desc(listings.publishedAt))
      .limit(50);
    return rows.map((row) => row.code);
  }

  // --- what reveals may ask -------------------------------------------------

  /** A published project's name and the representative who receives its enquiries; never a phone. */
  async findContactSubject(projectCode: string) {
    const [row] = await this.database
      .select({ code: projects.projectCode, name: projects.name, ownerUserId: projects.postedByUserId })
      .from(projects)
      .where(and(eq(projects.projectCode, projectCode), eq(projects.status, 'published')))
      .limit(1);
    return row ?? null;
  }

  async listCodesPostedBy(userId: string): Promise<string[]> {
    const rows = await this.database
      .select({ code: projects.projectCode })
      .from(projects)
      .where(eq(projects.postedByUserId, userId));
    return rows.map((row) => row.code);
  }
}
