import {
  professionalProfiles,
  professionalPortfolio,
  providerEnquiries,
  jobMessages,
  jobMeetings,
} from '../professionals/professionals.schema.js';
import { and, eq, gte, inArray, ne, or, desc, sql, count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { providers, serviceCategories } from '../trades.schema.js';
import {
  serviceDefinitions as definitions,
  serviceOfferings as offerings,
  serviceSlots as slots,
  serviceRequests as requests,
  requestRecipients as recipients,
  serviceQuotes as quotes,
  serviceJobs as jobs,
  serviceEvents as events,
  serviceMessages as messages,
  serviceReviews as reviews,
  serviceAttachments as attachments,
} from './services.schema.js';
import { ConflictError } from '../../../platform/http/app-error.js';
import { inCity } from '../../geo/city-names.js';
import { lockActiveAccounts } from '../../identity/account-lock.js';
import type { Executor } from '../../notifications/notifications.repository.js';

/** SQL stays here; the service owns transactions and permissions. */
/** Where our team may publish a business from. Pausing may also start from an owner's pause. */
const REVIEW_PUBLISH_FROM = ['published', 'paused', 'pending_review'] as const;

/**
 * Edited by its owner after our team last looked. Never-reviewed businesses
 * aren't "edited". Not `updatedAt`: a trigger stamps that on every update.
 */
const EDITED_SINCE_REVIEW = sql<boolean>`coalesce(${providers.editedAt} > ${providers.reviewedAt}, false)`;

/**
 * Evidence nobody has decided on. The outer id is written out in full: in a
 * single-table select Drizzle renders ${providers.id} as a bare "id", which
 * inside the subquery would mean the check's own.
 */
const PENDING_CHECK_COUNT = sql<number>`(select count(*)::int from trades.provider_verification_checks c where c.provider_id = "trades"."providers"."id" and c.status = 'pending')`;

export class ServicesRepository {
  constructor(private readonly db: NodePgDatabase) {}
  get executor(): Executor {
    return this.db;
  }
  /** Locks these accounts, before anything else in the transaction; says which are active. */
  async lockAccounts(userIds: string[]) {
    return lockActiveAccounts(this.db, userIds);
  }
  async lockProvider(id: string) {
    return (await this.db.select().from(providers).where(eq(providers.id, id)).for('update'))[0];
  }
  async appointments(providerId: string, excludeId: string) {
    return this.db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.providerId, providerId),
          sql`${jobs.id} <> ${excludeId}`,
          sql`${jobs.status} NOT IN ('cancelled','rejected','completed')`,
        ),
      );
  }
  async providerSlots(providerId: string) {
    return this.db
      .select({ startsAt: slots.startsAt, endsAt: slots.endsAt })
      .from(slots)
      .innerJoin(offerings, eq(offerings.id, slots.offeringId))
      .where(eq(offerings.providerId, providerId));
  }
  async createDefinition(input: {
    id: string;
    category: string;
    categoryName: string;
    group: string;
    name: string;
    mode: string;
    niche: string;
    description: string;
    isActive: boolean;
  }) {
    await this.db
      .insert(serviceCategories)
      .values({ slug: input.category, name: input.categoryName, group: input.group })
      .onConflictDoNothing();
    return (
      await this.db
        .insert(definitions)
        .values({
          id: input.id,
          category: input.category,
          name: input.name,
          mode: input.mode,
          niche: input.niche,
          description: input.description,
          isActive: input.isActive,
        })
        .returning({ id: definitions.id })
    )[0]!;
  }
  /**
   * Our team publishes or pauses a business, only from where that makes sense:
   * a publish can't undo an owner's pause or bring back an unlisted business,
   * and nothing touches an unlisted one. Undefined when the id doesn't exist;
   * a 409 when it's in the wrong state. Reviewed on the database's clock,
   * the one owner edits are stamped with.
   */
  async reviewProvider(
    id: string,
    adminId: string,
    input: { status: 'published' | 'paused'; reason: string },
  ) {
    const from =
      input.status === 'published'
        ? REVIEW_PUBLISH_FROM
        : ([...REVIEW_PUBLISH_FROM, 'unavailable'] as const);
    const [row] = await this.db
      .update(providers)
      .set({
        status: input.status,
        reviewerFeedback: input.reason,
        reviewedBy: adminId,
        reviewedAt: sql`now()`,
      })
      .where(and(eq(providers.id, id), inArray(providers.status, [...from])))
      .returning({ id: providers.id, listingCode: providers.listingCode });
    if (row) return row;
    const [exists] = await this.db
      .select({ id: providers.id })
      .from(providers)
      .where(eq(providers.id, id));
    if (exists)
      throw new ConflictError(
        'PROVIDER_STATE_CONFLICT',
        'The owner paused or unlisted this business, so it can’t be published now.',
      );
    return undefined;
  }
  async providerReviewList() {
    return this.db
      .select({
        id: providers.id,
        listingCode: providers.listingCode,
        businessName: providers.businessName,
        category: providers.category,
        city: providers.city,
        status: providers.status,
        isVerified: providers.isVerified,
        reviewerFeedback: providers.reviewerFeedback,
        editedSinceReview: EDITED_SINCE_REVIEW,
        pendingCheckCount: PENDING_CHECK_COUNT,
      })
      .from(providers)
      .where(ne(providers.status, 'archived'))
      .orderBy(
        desc(sql`${providers.status} = 'pending_review'`),
        desc(sql`${PENDING_CHECK_COUNT} > 0`),
        desc(EDITED_SINCE_REVIEW),
        desc(providers.createdAt),
      )
      .limit(200);
  }
  transaction<T>(fn: (store: ServicesRepository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => fn(new ServicesRepository(tx as unknown as NodePgDatabase)));
  }
  async catalogue(all = false) {
    return {
      categories: await this.db
        .select()
        .from(serviceCategories)
        .where(all ? undefined : eq(serviceCategories.isActive, true)),
      services: await this.db
        .select()
        .from(definitions)
        .where(all ? undefined : eq(definitions.isActive, true)),
    };
  }
  async definition(id: string) {
    return (await this.db.select().from(definitions).where(eq(definitions.id, id)))[0];
  }
  /**
   * With `share`, holds the business row until commit, so a business being
   * archived (its owner deleting their account, say) can't close its work
   * while this transaction adds to it: one waits for the other.
   */
  async provider(id: string, share = false) {
    const query = this.db.select().from(providers).where(eq(providers.id, id));
    return (await (share ? query.for('share') : query))[0];
  }
  async providersByCodes(codes: string[]) {
    return this.db.select().from(providers).where(inArray(providers.listingCode, codes));
  }
  async ownedProviders(userId: string) {
    return this.db.select().from(providers).where(eq(providers.postedByUserId, userId));
  }
  async offerings(
    all = false,
    filters: { providerCode?: string; serviceId?: string; providerIds?: string[] } = {},
  ) {
    return this.db
      .select({
        id: offerings.id,
        providerId: offerings.providerId,
        providerCode: providers.listingCode,
        providerName: providers.businessName,
        serviceId: offerings.serviceId,
        title: offerings.title,
        pricePaise: offerings.pricePaise,
        unit: offerings.unit,
        inclusions: offerings.inclusions,
        pincodes: offerings.pincodes,
        isActive: offerings.isActive,
      })
      .from(offerings)
      .innerJoin(providers, eq(providers.id, offerings.providerId))
      .innerJoin(definitions, eq(definitions.id, offerings.serviceId))
      .where(
        and(
          all
            ? undefined
            : and(
                eq(offerings.isActive, true),
                eq(providers.status, 'published'),
                eq(definitions.isActive, true),
              ),
          filters.providerCode ? eq(providers.listingCode, filters.providerCode) : undefined,
          filters.serviceId ? eq(offerings.serviceId, filters.serviceId) : undefined,
          filters.providerIds
            ? filters.providerIds.length
              ? inArray(offerings.providerId, filters.providerIds)
              : sql`false`
            : undefined,
        ),
      )
      .limit(500);
  }
  async offering(id: string) {
    return (await this.db.select().from(offerings).where(eq(offerings.id, id)))[0];
  }
  async insertOffering(input: typeof offerings.$inferInsert) {
    return (await this.db.insert(offerings).values(input).returning({ id: offerings.id }))[0]!;
  }
  async updateOffering(
    id: string,
    edit: Partial<
      Pick<
        typeof offerings.$inferInsert,
        'title' | 'pricePaise' | 'unit' | 'inclusions' | 'pincodes'
      >
    >,
  ) {
    await this.db.update(offerings).set(edit).where(eq(offerings.id, id));
  }
  async activeOffering(id: string, isActive: boolean) {
    await this.db.update(offerings).set({ isActive }).where(eq(offerings.id, id));
  }
  async slots(ids: string[]) {
    return ids.length ? this.db.select().from(slots).where(inArray(slots.offeringId, ids)) : [];
  }
  async lockOffering(id: string) {
    return (await this.db.select().from(offerings).where(eq(offerings.id, id)).for('update'))[0];
  }
  async lockSlot(id: string) {
    return (await this.db.select().from(slots).where(eq(slots.id, id)).for('update'))[0];
  }
  async insertSlot(input: typeof slots.$inferInsert) {
    return (await this.db.insert(slots).values(input).returning({ id: slots.id }))[0]!;
  }
  async reserveSlot(id: string, delta: number) {
    await this.db
      .update(slots)
      .set({ reserved: sql`${slots.reserved}+${delta}` })
      .where(eq(slots.id, id));
  }
  /** One customer's new requests wait for each other, so each counts the last. */
  async lockRequestsBy(userId: string) {
    await this.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`service-requests:${userId}`}, 0))`,
    );
  }
  async countRequestsSince(userId: string, since: Date) {
    const [row] = await this.db
      .select({ sent: count() })
      .from(requests)
      .where(and(eq(requests.customerId, userId), gte(requests.createdAt, since)));
    return Number(row?.sent ?? 0);
  }
  async existingRequest(userId: string, key: string) {
    return (
      await this.db
        .select()
        .from(requests)
        .where(and(eq(requests.customerId, userId), eq(requests.idempotencyKey, key)))
    )[0];
  }
  async insertRequest(input: typeof requests.$inferInsert, providerIds: string[]) {
    const row = (await this.db.insert(requests).values(input).returning({ id: requests.id }))[0]!;
    await this.db
      .insert(recipients)
      .values(providerIds.map((providerId) => ({ requestId: row.id, providerId })));
    return row;
  }
  async lockRequest(id: string) {
    return (await this.db.select().from(requests).where(eq(requests.id, id)).for('update'))[0];
  }
  async request(id: string) {
    return (await this.db.select().from(requests).where(eq(requests.id, id)))[0];
  }
  async recipients(id: string) {
    return this.db
      .select({
        id: providers.id,
        code: providers.listingCode,
        name: providers.businessName,
        ownerId: providers.postedByUserId,
      })
      .from(recipients)
      .innerJoin(providers, eq(providers.id, recipients.providerId))
      .where(eq(recipients.requestId, id));
  }
  async requests(userId: string, providerIds: string[], admin = false) {
    return this.db
      .selectDistinct({
        id: requests.id,
        customerId: requests.customerId,
        serviceId: requests.serviceId,
        brief: requests.brief,
        pincode: requests.pincode,
        address: requests.address,
        preferredDate: requests.preferredDate,
        status: requests.status,
        createdAt: requests.createdAt,
      })
      .from(requests)
      .leftJoin(recipients, eq(recipients.requestId, requests.id))
      .where(
        admin
          ? undefined
          : or(
              eq(requests.customerId, userId),
              providerIds.length ? inArray(recipients.providerId, providerIds) : undefined,
            ),
      )
      .orderBy(desc(requests.createdAt))
      .limit(100);
  }
  async quotes(id: string) {
    return this.db
      .select({
        id: quotes.id,
        requestId: quotes.requestId,
        providerId: quotes.providerId,
        providerName: providers.businessName,
        pricePaise: quotes.pricePaise,
        scope: quotes.scope,
        exclusions: quotes.exclusions,
        materials: quotes.materials,
        expiresAt: quotes.expiresAt,
        status: quotes.status,
      })
      .from(quotes)
      .innerJoin(providers, eq(providers.id, quotes.providerId))
      .where(eq(quotes.requestId, id));
  }
  async quote(id: string) {
    return (await this.db.select().from(quotes).where(eq(quotes.id, id)))[0];
  }
  async supersedeQuotes(requestId: string, providerId: string) {
    await this.db
      .update(quotes)
      .set({ status: 'superseded' })
      .where(
        and(
          eq(quotes.requestId, requestId),
          eq(quotes.providerId, providerId),
          eq(quotes.status, 'offered'),
        ),
      );
  }
  async insertQuote(input: typeof quotes.$inferInsert) {
    return (await this.db.insert(quotes).values(input).returning({ id: quotes.id }))[0]!;
  }
  async acceptQuote(requestId: string, quoteId: string) {
    await this.db.update(requests).set({ status: 'accepted' }).where(eq(requests.id, requestId));
    await this.db
      .update(quotes)
      .set({ status: 'declined' })
      .where(and(eq(quotes.requestId, requestId), eq(quotes.status, 'offered')));
    await this.db.update(quotes).set({ status: 'accepted' }).where(eq(quotes.id, quoteId));
  }
  async existingJob(userId: string, key: string) {
    return (
      await this.db
        .select()
        .from(jobs)
        .where(and(eq(jobs.customerId, userId), eq(jobs.idempotencyKey, key)))
    )[0];
  }
  async insertJob(input: typeof jobs.$inferInsert) {
    return (await this.db.insert(jobs).values(input).returning({ id: jobs.id }))[0]!;
  }
  async lockJob(id: string) {
    return (await this.db.select().from(jobs).where(eq(jobs.id, id)).for('update'))[0];
  }
  async jobs(userId: string, providerIds: string[], admin = false) {
    return this.db
      .select()
      .from(jobs)
      .where(
        admin
          ? undefined
          : or(
              eq(jobs.customerId, userId),
              providerIds.length ? inArray(jobs.providerId, providerIds) : undefined,
            ),
      )
      .orderBy(desc(jobs.createdAt))
      .limit(100);
  }
  async updateJob(id: string, patch: Partial<typeof jobs.$inferInsert>) {
    await this.db.update(jobs).set(patch).where(eq(jobs.id, id));
  }
  async event(jobId: string, actorId: string, action: string, detail = '') {
    await this.db.insert(events).values({ jobId, actorId, action, detail });
  }
  async events(jobId: string) {
    return this.db
      .select()
      .from(events)
      .where(eq(events.jobId, jobId))
      .orderBy(events.createdAt)
      .limit(200);
  }
  async messages(requestId: string) {
    return this.db
      .select()
      .from(messages)
      .where(eq(messages.requestId, requestId))
      .orderBy(messages.createdAt)
      .limit(200);
  }
  async message(input: typeof messages.$inferInsert) {
    return (await this.db.insert(messages).values(input).returning({ id: messages.id }))[0]!;
  }
  async review(jobId: string) {
    return (await this.db.select().from(reviews).where(eq(reviews.jobId, jobId)))[0];
  }
  async insertReview(input: typeof reviews.$inferInsert, providerId: string) {
    const row = (await this.db.insert(reviews).values(input).returning({ id: reviews.id }))[0]!;
    await this.db
      .update(providers)
      .set({
        ratingSum: sql`${providers.ratingSum}+${input.rating}`,
        ratingCount: sql`${providers.ratingCount}+1`,
      })
      .where(eq(providers.id, providerId));
    return row;
  }
  async updateDefinition(
    id: string,
    input: { name: string; description: string; isActive: boolean },
  ) {
    return (
      await this.db
        .update(definitions)
        .set(input)
        .where(eq(definitions.id, id))
        .returning({ id: definitions.id })
    )[0];
  }
  async attachments(id: string) {
    return this.db
      .select({ id: attachments.id, fileName: attachments.fileName })
      .from(attachments)
      .where(eq(attachments.requestId, id));
  }
  async attachment(id: string) {
    return (await this.db.select().from(attachments).where(eq(attachments.id, id)))[0];
  }
  async insertAttachment(input: typeof attachments.$inferInsert) {
    return (await this.db.insert(attachments).values(input).returning({ id: attachments.id }))[0]!;
  }
  async requestData(ids: string[]) {
    if (!ids.length) return { recipients: [], quotes: [], messages: [], attachments: [] };
    const [r, q, m, a] = await Promise.all([
      this.db
        .select({
          requestId: recipients.requestId,
          id: providers.id,
          code: providers.listingCode,
          name: providers.businessName,
          ownerId: providers.postedByUserId,
        })
        .from(recipients)
        .innerJoin(providers, eq(providers.id, recipients.providerId))
        .where(inArray(recipients.requestId, ids)),
      this.db
        .select({
          id: quotes.id,
          requestId: quotes.requestId,
          providerId: quotes.providerId,
          providerName: providers.businessName,
          pricePaise: quotes.pricePaise,
          scope: quotes.scope,
          exclusions: quotes.exclusions,
          materials: quotes.materials,
          expiresAt: quotes.expiresAt,
          status: quotes.status,
        })
        .from(quotes)
        .innerJoin(providers, eq(providers.id, quotes.providerId))
        .where(inArray(quotes.requestId, ids)),
      this.db
        .select()
        .from(messages)
        .where(inArray(messages.requestId, ids))
        .orderBy(messages.createdAt),
      this.db.select().from(attachments).where(inArray(attachments.requestId, ids)),
    ]);
    return { recipients: r, quotes: q, messages: m, attachments: a };
  }
  async jobData(ids: string[], providerIds: string[]) {
    const [e, r, p] = await Promise.all([
      ids.length
        ? this.db.select().from(events).where(inArray(events.jobId, ids)).orderBy(events.createdAt)
        : [],
      ids.length ? this.db.select().from(reviews).where(inArray(reviews.jobId, ids)) : [],
      providerIds.length
        ? this.db
            .select({ id: providers.id, name: providers.businessName })
            .from(providers)
            .where(inArray(providers.id, providerIds))
        : [],
    ]);
    return { events: e, reviews: r, providers: p };
  }

  async profile(id: string) {
    return (
      await this.db
        .select()
        .from(professionalProfiles)
        .where(eq(professionalProfiles.providerId, id))
    )[0];
  }
  async saveProfile(providerId: string, input: typeof professionalProfiles.$inferInsert) {
    return (
      await this.db
        .insert(professionalProfiles)
        .values({ ...input, providerId })
        .onConflictDoUpdate({
          target: professionalProfiles.providerId,
          set: { ...input, providerId },
        })
        .returning({ id: professionalProfiles.providerId })
    )[0]!;
  }
  async professionalByCode(code: string) {
    return (
      await this.db
        .select()
        .from(providers)
        .where(and(eq(providers.listingCode, code), eq(providers.status, 'published')))
    )[0];
  }

  async expertRows(filters: {
    type?: string;
    specialization?: string;
    city?: string;
    q?: string;
    minPricePaise?: number;
    maxPricePaise?: number;
    sort?: string;
    offset?: number;
  }) {
    const fee = sql<
      number | null
    >`(select min(o.price_paise) from trades.service_offerings o join trades.service_definitions d on d.id=o.service_id where o.provider_id=${providers.id} and o.is_active=true and d.is_active=true and d.niche='consultation')`;
    const where = and(
      eq(providers.status, 'published'),
      eq(professionalProfiles.isExpert, true),
      eq(professionalProfiles.isActive, true),
      filters.type
        ? sql`exists (
            select 1
            from jsonb_array_elements_text(
              ${professionalProfiles.expertTypes} || ${professionalProfiles.specializations}
            ) as types(label)
            where ${inArray(
              sql<string>`lower(trim(types.label))`,
              filters.type.split(',').map((type) => type.trim().toLowerCase()),
            )}
          )`
        : undefined,
      filters.specialization
        ? or(
            ...filters.specialization
              .split(',')
              .map((value) => sql`${professionalProfiles.specializations} ? ${value.trim()}`),
          )
        : undefined,
      // As in the provider directory: the header picks a district, an expert
      // typed a town, and a town sits inside a district.
      filters.city
        ? or(
            ...filters.city
              .split(',')
              .map((city) => inCity(providers.city, providers.pincode, city.trim())),
          )
        : undefined,
      filters.q
        ? sql`concat_ws(' ',${providers.businessName},${professionalProfiles.headline},${professionalProfiles.specializations}::text,${professionalProfiles.expertTypes}::text) ilike ${'%' + filters.q + '%'}`
        : undefined,
      filters.minPricePaise === undefined ? undefined : sql`${fee} >= ${filters.minPricePaise}`,
      filters.maxPricePaise === undefined ? undefined : sql`${fee} <= ${filters.maxPricePaise}`,
    );
    const rating = sql`${providers.ratingSum}::numeric/nullif(${providers.ratingCount},0)`;
    const sort =
      filters.sort === 'fee_asc'
        ? sql`${fee} asc nulls last`
        : filters.sort === 'fee_desc'
          ? sql`${fee} desc nulls last`
          : filters.sort === 'rating'
            ? sql`${rating} desc nulls last`
            : desc(providers.createdAt);
    const [rows, totals] = await Promise.all([
      this.db
        .select({ provider: providers, profile: professionalProfiles, consultationFeePaise: fee })
        .from(professionalProfiles)
        .innerJoin(providers, eq(providers.id, professionalProfiles.providerId))
        .where(where)
        .orderBy(sort, providers.id)
        .limit(12)
        .offset(Math.min(filters.offset ?? 0, 10000)),
      this.db
        .select({ total: count() })
        .from(professionalProfiles)
        .innerJoin(providers, eq(providers.id, professionalProfiles.providerId))
        .where(where),
    ]);
    return { rows, total: totals[0]?.total ?? 0 };
  }
  async portfolio(providerId: string) {
    return this.db
      .select()
      .from(professionalPortfolio)
      .where(eq(professionalPortfolio.providerId, providerId))
      .limit(50);
  }
  async portfolioItem(id: string) {
    return (
      await this.db.select().from(professionalPortfolio).where(eq(professionalPortfolio.id, id))
    )[0];
  }
  async addPortfolio(input: typeof professionalPortfolio.$inferInsert) {
    return (
      await this.db
        .insert(professionalPortfolio)
        .values(input)
        .returning({ id: professionalPortfolio.id })
    )[0]!;
  }
  async setPortfolioImage(id: string, imageUrl: string) {
    return (
      await this.db
        .update(professionalPortfolio)
        .set({ imageUrl })
        .where(eq(professionalPortfolio.id, id))
        .returning()
    )[0];
  }
  async removePortfolio(id: string) {
    await this.db.delete(professionalPortfolio).where(eq(professionalPortfolio.id, id));
    return { id };
  }
  async publicReviews(providerId: string) {
    return this.db
      .select({ id: reviews.id, rating: reviews.rating, body: reviews.body })
      .from(reviews)
      .innerJoin(jobs, eq(jobs.id, reviews.jobId))
      .where(and(eq(jobs.providerId, providerId), eq(jobs.status, 'completed')))
      .limit(100);
  }
  async job(id: string) {
    return (await this.db.select().from(jobs).where(eq(jobs.id, id)))[0];
  }
  async sessionMessages(id: string) {
    return this.db
      .select()
      .from(jobMessages)
      .where(eq(jobMessages.jobId, id))
      .orderBy(desc(jobMessages.createdAt))
      .limit(200);
  }
  async sessionMeeting(id: string) {
    return (await this.db.select().from(jobMeetings).where(eq(jobMeetings.jobId, id)))[0];
  }
  async insertJobMessage(jobId: string, senderId: string, body: string) {
    return (
      await this.db
        .insert(jobMessages)
        .values({ jobId, senderId, body })
        .returning({ id: jobMessages.id })
    )[0]!;
  }
  async saveMeeting(jobId: string, meetingUrl: string) {
    await this.db
      .insert(jobMeetings)
      .values({ jobId, meetingUrl })
      .onConflictDoUpdate({ target: jobMeetings.jobId, set: { meetingUrl } });
    return { id: jobId };
  }
  async existingEnquiry(phone: string) {
    return (
      await this.db.select().from(providerEnquiries).where(eq(providerEnquiries.phone, phone))
    )[0];
  }
  async insertEnquiry(input: typeof providerEnquiries.$inferInsert) {
    return (
      await this.db
        .insert(providerEnquiries)
        .values(input)
        .onConflictDoNothing()
        .returning({ id: providerEnquiries.id })
    )[0];
  }
  async enquiries() {
    return this.db
      .select({
        id: providerEnquiries.id,
        name: providerEnquiries.name,
        phone: providerEnquiries.phone,
        email: providerEnquiries.email,
        status: providerEnquiries.status,
        createdAt: providerEnquiries.createdAt,
      })
      .from(providerEnquiries)
      .orderBy(desc(providerEnquiries.createdAt))
      .limit(200);
  }
  async reviewEnquiry(id: string, status: 'new' | 'contacted' | 'closed', reviewReason: string) {
    return (
      await this.db
        .update(providerEnquiries)
        .set({ status, reviewReason })
        .where(eq(providerEnquiries.id, id))
        .returning({ id: providerEnquiries.id })
    )[0];
  }
}
