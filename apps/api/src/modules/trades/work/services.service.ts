import type { NotificationsService } from '../../notifications/notifications.service.js';
import type { AuditRepository } from '../../admin/audit.repository.js';
import type { SaveServiceDefinition, ServiceProviderReview } from '@buybuild/contracts/types';
import { randomInt } from 'node:crypto';
import type {
  CreateServiceRequest,
  CreateServiceQuote,
  BookServicePackage,
  SaveServiceOffering,
  UpdateServiceOffering,
  AddServiceSlot,
  ServiceJobAction,
  ReviewServiceJob,
  ServiceWorkspace,
  ServiceOffering,
  SendServiceMessage,
} from '@buybuild/contracts/types';
import {
  CONTACT_DETAILS_MESSAGE,
  hasContactDetails,
  scrubContactDetails as clean,
} from '@buybuild/contracts/contact-details';
import { BadRequestError, ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import type { ServicesRepository } from './services.repository.js';
import { assertCleanText } from '../../../platform/content/word-filter.js';

const refuse = (message: string): never => {
  throw new ConflictError('SERVICE_ACTION_REFUSED', message);
};
const missing = (): never => {
  throw new NotFoundError('SERVICE_NOT_FOUND', 'No such service record.');
};
/** A package as shown: rows saved before packages were checked may still hold a number. */
const shown = <T extends { title: string; unit: string; inclusions: string }>(o: T): T => ({
  ...o,
  title: clean(o.title),
  unit: clean(o.unit),
  inclusions: clean(o.inclusions),
});
const terminal = new Set(['completed', 'cancelled', 'rejected']);
/**
 * Where an owner can still manage a business's packages: live, paused by them
 * or by our team, or under review — fixing a price is often what a pause is
 * for. Not once unlisted. Customer-facing paths keep requiring `published`.
 */
export const OWNER_MANAGEABLE = new Set(['published', 'unavailable', 'paused', 'pending_review']);
/** Each request reaches up to five businesses. Withdrawn ones count too. */
const REQUEST_DAILY_CAP = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
/** One workflow domain, with transactions covering terms, capacity and state history. */
export class ServicesService {
  constructor(
    private readonly repository: ServicesRepository,
    private readonly notifications?: Pick<NotificationsService, 'record'>,
    private readonly audit?: Pick<AuditRepository, 'record'>,
    /** Drops the cached public page of a business our team reviewed. */
    private readonly forgetPublic?: (listingCode: string) => Promise<void>,
  ) {}
  async notify(store: ServicesRepository, userId: string, title: string) {
    await this.notifications?.record(store.executor, {
      userId,
      kind: 'service_update',
      title,
      body: 'Open your service workspace for details.',
      link: '/services/workspace',
    });
  }
  /**
   * Locks the accounts of everyone the transaction writes to or tells. Call it
   * before locking a business, request, slot or job: account deletion takes the
   * account first and those after, so the other way round the two deadlock.
   * Refuses someone whose own account was deleted while this was on its way.
   */
  private async lockPeople(store: ServicesRepository, userId: string, others: (string | undefined)[]) {
    const active = await store.lockAccounts([userId, ...others.filter((id) => id !== undefined)]);
    if (!active.has(userId)) missing();
  }
  private async event(
    store: ServicesRepository,
    id: string,
    userId: string,
    action: string,
    detail = '',
  ) {
    await store.event(id, userId, action, detail);
    const job = await store.lockJob(id);
    if (!job) return;
    const provider = await store.provider(job.providerId);
    const recipients = [job.customerId, provider?.postedByUserId].filter(
      (v): v is string => Boolean(v) && v !== userId,
    );
    for (const recipient of recipients)
      await this.notifications?.record(store.executor, {
        userId: recipient,
        kind: 'service_update',
        title: 'Service job updated',
        body: 'Your service job has an update. Open your service workspace for details.',
        link: '/services/workspace',
      });
  }
  async createDefinition(userId: string, input: SaveServiceDefinition) {
    const result = await this.repository.transaction((store) => store.createDefinition(input));
    await this.audit?.record({
      action: 'service.created',
      actorUserId: userId,
      subjectType: 'service',
      subjectId: result.id,
      detail: { name: input.name },
    });
    return result;
  }
  async reviewProvider(userId: string, id: string, input: ServiceProviderReview) {
    const result = await this.repository.reviewProvider(id, userId, input);
    if (!result) return missing();
    await this.forgetPublic?.(result.listingCode);
    await this.audit?.record({
      action: 'service.provider_reviewed',
      actorUserId: userId,
      subjectType: 'provider',
      subjectId: id,
      // Not the old isVerified field: it is ignored, and the log says what happened.
      detail: { status: input.status, reason: input.reason },
    });
    return { id: result.id };
  }
  providerReviewList() {
    return this.repository.providerReviewList();
  }
  catalogue(all = false) {
    return this.repository.catalogue(all);
  }
  private async provider(store: ServicesRepository, id: string, userId?: string, share = false) {
    const p = await store.provider(id, share);
    if (!p || p.status !== 'published' || (userId && p.postedByUserId !== userId)) missing();
    return p;
  }
  /** The owner's own business, in any state they can still manage it in. */
  private async ownProvider(store: ServicesRepository, id: string, userId: string) {
    const p = await store.provider(id);
    if (!p || !OWNER_MANAGEABLE.has(p.status) || p.postedByUserId !== userId) missing();
    return p;
  }
  private async definition(store: ServicesRepository, id: string) {
    const d = await store.definition(id);
    if (!d || !d.isActive) missing();
    return d;
  }
  async offerings(providerCode?: string, serviceId?: string): Promise<ServiceOffering[]> {
    const rows = await this.repository.offerings(false, { providerCode, serviceId });
    const slots = await this.repository.slots(rows.map((r) => r.id));
    return rows.map((r) => ({
      ...shown(r),
      slots: slots
        .filter((s) => s.offeringId === r.id && s.startsAt > new Date())
        .map((s) => ({ ...s, startsAt: s.startsAt.toISOString(), endsAt: s.endsAt.toISOString() })),
    }));
  }
  async offering(userId: string, input: SaveServiceOffering) {
    assertCleanText({ title: input.title, unit: input.unit, inclusions: input.inclusions });
    // A package is public, so a number in it would skip contact access, as one
    // in a business name would (TradesService.list refuses those the same way).
    if ([input.title, input.unit, input.inclusions].some(hasContactDetails))
      throw new BadRequestError('CONTACT_DETAILS_IN_LISTING', CONTACT_DETAILS_MESSAGE);
    await this.provider(this.repository, input.providerId, userId);
    const d = await this.definition(this.repository, input.serviceId);
    const p = await this.repository.provider(input.providerId);
    if (p!.category !== d.category)
      refuse('List a business in this category before offering the service.');
    return this.repository.insertOffering(input);
  }
  async setActive(userId: string, id: string, isActive: boolean) {
    const o = await this.repository.offering(id);
    if (!o) missing();
    await this.ownProvider(this.repository, o.providerId, userId);
    await this.repository.activeOffering(id, isActive);
    return { id };
  }
  /**
   * The owner edits a package in place, so its link survives a price change.
   * The edit is built field by field: the business and the service never
   * change, even if sent. Booked jobs copied their price and scope at booking.
   */
  async updateOffering(userId: string, id: string, input: UpdateServiceOffering) {
    const edit = {
      title: input.title,
      pricePaise: input.pricePaise,
      unit: input.unit,
      inclusions: input.inclusions,
      pincodes: input.pincodes,
    };
    if (Object.values(edit).every((value) => value === undefined))
      throw new BadRequestError(
        'INVALID_REQUEST_BODY',
        'Change at least one detail of the package.',
      );
    assertCleanText({ title: edit.title, unit: edit.unit, inclusions: edit.inclusions });
    // Refused as on create: a package is public, and a number in it would skip contact access.
    if ([edit.title, edit.unit, edit.inclusions].some((text) => text && hasContactDetails(text)))
      throw new BadRequestError('CONTACT_DETAILS_IN_LISTING', CONTACT_DETAILS_MESSAGE);
    const o = await this.repository.offering(id);
    if (!o) missing();
    await this.ownProvider(this.repository, o.providerId, userId);
    await this.repository.updateOffering(id, edit);
    return { id };
  }
  async slot(userId: string, id: string, input: AddServiceSlot) {
    return this.repository.transaction(async (store) => {
      const o = await store.lockOffering(id);
      if (!o) missing();
      await this.provider(store, o.providerId, userId);
      const start = new Date(input.startsAt),
        end = new Date(input.endsAt);
      if (start <= new Date() || end <= start)
        refuse('Choose a future slot with an end after its start.');
      await store.lockProvider(o.providerId);
      const existing = await store.providerSlots(o.providerId);
      const appointments = await store.appointments(
        o.providerId,
        '00000000-0000-0000-0000-000000000000',
      );
      if (
        appointments.some(
          (j) =>
            j.scheduledStart && j.scheduledEnd && j.scheduledStart < end && j.scheduledEnd > start,
        )
      )
        refuse('This slot overlaps a scheduled job.');
      if (existing.some((s) => s.startsAt < end && s.endsAt > start))
        refuse('This offering already has an overlapping slot.');
      return store.insertSlot({
        offeringId: id,
        startsAt: start,
        endsAt: end,
        capacity: input.capacity,
      });
    });
  }
  async request(userId: string, input: CreateServiceRequest) {
    assertCleanText({ brief: input.brief, address: input.address });
    return this.repository.transaction(async (store) => {
      // Before any account: lockPeople's lock is shared, so two sends at once
      // would both count nine.
      await store.lockRequestsBy(userId);
      // A retry whose first answer was lost. Looked up before every check that
      // could now refuse what was already saved, the daily cap among them.
      if (input.idempotencyKey) {
        const sent = await store.existingRequest(userId, input.idempotencyKey);
        if (sent) {
          const to = (await store.recipients(sent.id)).map((p) => p.code);
          if (
            sent.serviceId !== input.serviceId ||
            sent.brief !== clean(input.brief) ||
            sent.address !== input.address ||
            sent.pincode !== input.pincode ||
            sent.preferredDate !== (input.preferredDate ?? null) ||
            to.sort().join() !== [...input.providerCodes].sort().join()
          )
            refuse('Your earlier request was already saved. Open My requests to see it.');
          return { id: sent.id };
        }
      }
      const d = await this.definition(store, input.serviceId);
      if (d.niche === 'consultation')
        refuse('Choose an expert consultation and available appointment.');
      const asked = await store.providersByCodes(input.providerCodes);
      await this.lockPeople(store, userId, asked.map((p) => p.postedByUserId));
      if ((await store.countRequestsSince(userId, new Date(Date.now() - DAY_MS))) >= REQUEST_DAILY_CAP)
        refuse(`You can send ${REQUEST_DAILY_CAP} service requests a day. Try again tomorrow.`);
      const people = await store.providersByCodes(input.providerCodes);
      if (
        people.length !== input.providerCodes.length ||
        people.some(
          (p) =>
            p.status !== 'published' || p.category !== d.category || p.postedByUserId === userId,
        )
      )
        refuse('Choose published providers in this service category, other than yourself.');
      const result = await store.insertRequest(
        {
          customerId: userId,
          serviceId: input.serviceId,
          brief: clean(input.brief),
          address: input.address,
          pincode: input.pincode,
          preferredDate: input.preferredDate,
          idempotencyKey: input.idempotencyKey,
        },
        people.map((p) => p.id),
      );
      for (const owner of new Set(people.map((p) => p.postedByUserId)))
        await this.notify(store, owner, 'New service request');
      return result;
    });
  }
  async quote(userId: string, id: string, input: CreateServiceQuote) {
    const { scope, exclusions, materials } = input;
    assertCleanText({ scope, exclusions, materials });
    return this.repository.transaction(async (store) => {
      await this.lockPeople(store, userId, [(await store.request(id))?.customerId]);
      const r = await store.lockRequest(id);
      if (!r || r.status !== 'open') missing();
      await this.provider(store, input.providerId, userId, true);
      if (!(await store.recipients(id)).some((p) => p.id === input.providerId)) missing();
      const expires = new Date(input.expiresAt);
      if (expires <= new Date()) refuse('A quote must expire in the future.');
      await store.supersedeQuotes(id, input.providerId);
      const result = await store.insertQuote({
        ...input,
        requestId: id,
        expiresAt: expires,
        scope: clean(input.scope),
        exclusions: clean(input.exclusions),
        materials: clean(input.materials),
      });
      await this.notify(store, r.customerId, 'New service quote');
      return result;
    });
  }
  async acceptQuote(userId: string, id: string, key: string) {
    return this.repository.transaction(async (store) => {
      let q = await store.quote(id);
      if (!q) missing();
      await this.lockPeople(store, userId, [(await store.provider(q.providerId))?.postedByUserId]);
      const r = await store.lockRequest(q.requestId);
      if (!r || r.customerId !== userId) missing();
      q = await store.quote(id);
      if (!q) missing();
      const existing = await store.existingJob(userId, key);
      if (existing) {
        if (existing.quoteId !== id) refuse('This request key was already used.');
        return { id: existing.id };
      }
      if (r.status !== 'open' || q.status !== 'offered' || q.expiresAt <= new Date())
        refuse('This quote has expired or is no longer available.');
      await this.provider(store, q.providerId, undefined, true);
      const d = await this.definition(store, r.serviceId);
      await store.acceptQuote(r.id, id);
      const job = await store.insertJob({
        customerId: userId,
        providerId: q.providerId,
        serviceId: r.serviceId,
        requestId: r.id,
        quoteId: id,
        pricePaise: q.pricePaise,
        scope: `${q.scope}\nExclusions: ${q.exclusions}\nMaterials: ${q.materials}`,
        address: r.address,
        pincode: r.pincode,
        niche: d.niche,
        status: 'accepted',
        arrivalCode: String(randomInt(100000, 1000000)),
        idempotencyKey: key,
      });
      await this.event(store, job.id, userId, 'quote_accepted');
      return job;
    });
  }
  async book(
    userId: string,
    input: BookServicePackage,
    consultation?: { mode: 'video' | 'chat' | 'site_visit'; notes: string },
  ) {
    assertCleanText({ address: input.address });
    return this.repository.transaction(async (store) => {
      // The accounts, the business, then the slot: the order account erasure takes them in.
      const offered = await store.offering(input.offeringId);
      const business = offered && (await store.provider(offered.providerId));
      await this.lockPeople(store, userId, [business?.postedByUserId]);
      if (offered) await store.provider(offered.providerId, true);
      const slot = await store.lockSlot(input.slotId);
      if (!slot || slot.offeringId !== input.offeringId) missing();
      const existing = await store.existingJob(userId, input.idempotencyKey);
      if (existing) {
        if (
          existing.slotId !== input.slotId ||
          existing.quantity !== input.quantity ||
          (consultation && !existing.scope.includes(`Mode: ${consultation.mode}`))
        )
          refuse('This request key was already used for different booking details.');
        return { id: existing.id };
      }
      const o = await store.offering(input.offeringId);
      if (!o || !o.isActive) missing();
      // An owner can reprice a package while a customer is looking at it.
      if (input.expectedPricePaise !== undefined && input.expectedPricePaise !== o.pricePaise)
        throw new ConflictError(
          'PRICE_CHANGED',
          'This package’s price has changed. Check the new price and book again.',
        );
      const p = await this.provider(store, o.providerId);
      if (p.postedByUserId === userId) refuse('You cannot book your own business.');
      const d = await this.definition(store, o.serviceId);
      if (consultation) {
        const profile = await store.profile(p.id);
        if (
          d.niche !== 'consultation' ||
          !profile?.isExpert ||
          !profile.isActive ||
          !profile.consultationModes.includes(consultation.mode)
        )
          refuse('This expert does not offer that consultation mode.');
        if (
          consultation.mode === 'site_visit' &&
          (!/^[1-9][0-9]{5}$/.test(input.pincode) || input.address.trim().length < 5)
        )
          refuse('A site visit needs the service address and pincode.');
      } else if (d.niche === 'consultation') refuse('Use the expert consultation booking flow.');
      if (
        (!consultation || consultation.mode === 'site_visit') &&
        !o.pincodes.includes(input.pincode)
      )
        refuse('This provider does not serve that pincode.');
      if (slot.startsAt <= new Date() || slot.reserved >= slot.capacity)
        refuse('That slot is no longer available.');
      const price = o.pricePaise * input.quantity;
      if (!Number.isSafeInteger(price) || price > 2000000000)
        refuse('The total exceeds the supported order size.');
      await store.reserveSlot(slot.id, 1);
      const job = await store.insertJob({
        customerId: userId,
        providerId: p.id,
        serviceId: d.id,
        slotId: slot.id,
        quantity: input.quantity,
        scheduledStart: slot.startsAt,
        scheduledEnd: slot.endsAt,
        pricePaise: price,
        scope: `${clean(o.title)} · ${input.quantity} ${clean(o.unit)}\n${clean(o.inclusions)}${consultation ? `\nMode: ${consultation.mode}\nNotes: ${consultation.notes}` : ''}`,
        address:
          consultation && consultation.mode !== 'site_visit'
            ? 'Remote consultation'
            : input.address,
        pincode: consultation && consultation.mode !== 'site_visit' ? '' : input.pincode,
        niche: d.niche,
        arrivalCode: String(randomInt(100000, 1000000)),
        idempotencyKey: input.idempotencyKey,
      });
      await this.event(store, job.id, userId, 'requested');
      return job;
    });
  }
  async action(userId: string, id: string, input: ServiceJobAction, admin = false) {
    assertCleanText({ reason: input.reason, scope: input.scope });
    const result = await this.repository.transaction(async (store) => {
      const known = await store.job(id);
      if (!known) missing();
      await this.lockPeople(store, userId, [
        known.customerId,
        (await store.provider(known.providerId))?.postedByUserId,
      ]);
      // Scheduling locks the business; take it before the job, the order
      // unlisting and account deletion use, or the two can deadlock.
      if (input.action === 'schedule' || input.action === 'next_visit') {
        await store.lockProvider(known.providerId);
      }
      const j = await store.lockJob(id);
      if (!j) missing();
      const p = await store.provider(j.providerId);
      const customer = j.customerId === userId,
        provider = p?.postedByUserId === userId;
      if (!admin && !customer && !provider) missing();
      const a = input.action;
      let patch: Parameters<ServicesRepository['updateJob']>[1] = {};
      if (a === 'payment_reported') {
        if (!customer || j.status !== 'completed' || j.paymentStatus !== 'pay_provider_directly')
          refuse('Only the customer can report a payment on completed work.');
        patch.paymentStatus = 'customer_reported';
      } else if (a === 'payment_acknowledged') {
        if (!provider || j.paymentStatus !== 'customer_reported')
          refuse('Acknowledge a customer-reported direct payment.');
        patch.paymentStatus = 'provider_acknowledged';
      } else if (a === 'resolve') {
        if (!admin || j.status !== 'disputed' || !input.reason?.trim())
          refuse('An admin must record a dispute resolution.');
        if (!input.resolution) refuse('Choose whether to resume or cancel the disputed job.');
        patch.status = input.resolution === 'cancel' ? 'cancelled' : (j.disputedFrom ?? 'accepted');
        patch.disputedFrom = null;
        if (input.resolution === 'cancel' && j.slotId) await store.reserveSlot(j.slotId, -1);
      } else if (a === 'cancel' || a === 'reject' || a === 'dispute') {
        if (!input.reason?.trim()) refuse('Record a reason.');
        if (a === 'reject' && (!provider || j.status !== 'requested'))
          refuse('Only an unaccepted request can be rejected.');
        if (
          a === 'cancel' &&
          (terminal.has(j.status) || !['requested', 'accepted', 'scheduled'].includes(j.status))
        )
          refuse('Work already started needs a dispute, not cancellation.');
        if (a === 'dispute' && (!customer || terminal.has(j.status)))
          refuse('Only a customer can dispute active work.');
        if (a === 'dispute') {
          if (j.status === 'disputed') refuse('This job is already disputed.');
          patch.disputedFrom = j.status;
        }
        patch.status = a === 'cancel' ? 'cancelled' : a === 'reject' ? 'rejected' : 'disputed';
        if (j.slotId && (a === 'cancel' || a === 'reject')) await store.reserveSlot(j.slotId, -1);
      } else if (a === 'propose_variation') {
        if (!provider || j.status !== 'inspection' || !input.pricePaise || !input.scope)
          refuse('Propose complete revised terms after inspection.');
        patch = {
          status: 'awaiting_approval',
          pendingPricePaise: input.pricePaise,
          pendingScope: clean(input.scope!),
        };
      } else if (a === 'approve_variation') {
        if (!customer || j.status !== 'awaiting_approval' || !j.pendingPricePaise)
          refuse('Only the customer can approve revised terms.');
        patch = {
          status: 'inspection',
          pricePaise: j.pendingPricePaise!,
          scope: j.pendingScope!,
          pendingPricePaise: null,
          pendingScope: null,
        };
      } else if (a === 'approve_milestone') {
        if (!customer || j.niche !== 'project' || j.status !== 'milestone_review')
          refuse('Only the customer can approve a project milestone.');
        patch.status = 'milestone_approved';
      } else if (a === 'start_session') {
        if (
          !provider ||
          j.niche !== 'consultation' ||
          j.status !== 'scheduled' ||
          !j.scheduledStart ||
          !j.scheduledEnd ||
          Date.now() < j.scheduledStart.getTime() - 900000 ||
          Date.now() > j.scheduledEnd.getTime()
        )
          refuse('Start a scheduled consultation during its appointment window.');
        patch.status = 'in_progress';
      } else if (a === 'complete') {
        if (!customer || j.status !== 'completion_pending')
          refuse('Only the customer can complete work after the provider requests confirmation.');
        patch.status = 'completed';
      } else {
        if (!provider) refuse('This action belongs to the provider.');
        const transitions: Record<string, string[]> = {
          accept: ['requested'],
          schedule: ['accepted'],
          on_the_way: ['scheduled'],
          arrived: ['on_the_way'],
          start: ['arrived'],
          site_visit: ['accepted', 'scheduled'],
          planning: ['site_visit'],
          milestone_work: ['planning', 'milestone_approved'],
          milestone_review: ['milestone_work'],
          inspection: ['in_progress'],
          repairing: ['inspection'],
          testing: ['repairing'],
          next_visit: ['in_progress'],
          request_completion:
            j.niche === 'project'
              ? ['milestone_approved']
              : j.niche === 'repair'
                ? ['testing']
                : ['in_progress'],
        };
        if (!transitions[a]?.includes(j.status))
          refuse('That action does not follow the current job status.');
        if (
          ['site_visit', 'planning', 'milestone_work', 'milestone_review'].includes(a) &&
          j.niche !== 'project'
        )
          refuse('This is not a construction project.');
        if (['inspection', 'repairing', 'testing'].includes(a) && j.niche !== 'repair')
          refuse('This is not a repair.');
        if (a === 'next_visit' && j.niche !== 'recurring')
          refuse('Only recurring work has another visit.');
        if (
          j.niche === 'consultation' &&
          ['on_the_way', 'arrived', 'start', 'site_visit'].includes(a)
        )
          refuse('Use the consultation session workflow.');
        if (a === 'start') {
          if (j.codeLockedUntil && j.codeLockedUntil > new Date()) return { id, codeError: true };
          if (input.code !== j.arrivalCode) {
            const attempts = j.codeAttempts + 1;
            await store.updateJob(id, {
              codeAttempts: attempts,
              codeLockedUntil: attempts >= 5 ? new Date(Date.now() + 3600000) : null,
            });
            return { id, codeError: true };
          }
          patch.codeAttempts = 0;
          patch.codeLockedUntil = null;
        }
        if (a === 'schedule' || a === 'next_visit') {
          const start = input.startsAt
            ? new Date(input.startsAt)
            : a === 'schedule'
              ? j.scheduledStart
              : null;
          const end = input.endsAt
            ? new Date(input.endsAt)
            : a === 'schedule'
              ? j.scheduledEnd
              : null;
          if (!start || !end || end <= start || start <= new Date())
            return refuse('Choose a future appointment start and end.');
          if (
            j.slotId &&
            a === 'schedule' &&
            (start.getTime() !== j.scheduledStart?.getTime() ||
              end.getTime() !== j.scheduledEnd?.getTime())
          )
            refuse('Keep the booked package slot. Cancel and rebook to change it.');
          const appointments = await store.appointments(j.providerId, j.id);
          if (
            appointments.some(
              (other) =>
                other.scheduledStart &&
                other.scheduledEnd &&
                other.scheduledStart < end &&
                other.scheduledEnd > start &&
                (a === 'next_visit' || !j.slotId || other.slotId !== j.slotId),
            )
          )
            refuse('This appointment overlaps another job.');
          if (!j.slotId || a === 'next_visit') {
            const slots = await store.providerSlots(j.providerId);
            if (slots.some((slot) => slot.startsAt < end && slot.endsAt > start))
              refuse('This appointment overlaps published package availability.');
          }
          patch.scheduledStart = start;
          patch.scheduledEnd = end;
        }
        if (a === 'next_visit') {
          if (!input.reason?.trim()) refuse('Give the next visit date and time.');
          patch.arrivalCode = String(randomInt(100000, 1000000));
        }
        patch.status =
          a === 'accept'
            ? 'accepted'
            : a === 'start'
              ? 'in_progress'
              : a === 'request_completion'
                ? 'completion_pending'
                : a === 'schedule' || a === 'next_visit'
                  ? 'scheduled'
                  : a;
      }
      await store.updateJob(id, patch);
      // Only the user's words are scrubbed: the appointment line is the
      // server's own, and its ISO dates would read as digit runs.
      const detail = [
        clean(input.reason ?? input.scope ?? ''),
        patch.scheduledStart
          ? `Appointment: ${patch.scheduledStart.toISOString()} to ${patch.scheduledEnd!.toISOString()}`
          : '',
      ]
        .filter(Boolean)
        .join(' · ');
      await this.event(store, id, userId, a, detail);
      return { id };
    });
    if ('codeError' in result)
      refuse('The arrival code is wrong or temporarily locked. Ask the customer to confirm it.');
    return { id };
  }
  async message(userId: string, id: string, input: SendServiceMessage) {
    assertCleanText({ message: input.body });
    const r = await this.repository.request(id);
    if (!r) missing();
    const people = await this.repository.recipients(id);
    const recipient = people.find((p) => p.id === input.providerId);
    if (!recipient || (r.customerId !== userId && recipient.ownerId !== userId)) return missing();
    return this.repository.transaction(async (store) => {
      await this.lockPeople(store, userId, [r.customerId, recipient.ownerId]);
      const result = await store.message({
        requestId: id,
        providerId: input.providerId,
        senderId: userId,
        body: clean(input.body),
      });
      await this.notify(
        store,
        r.customerId === userId ? recipient.ownerId : r.customerId,
        'New service message',
      );
      return result;
    });
  }
  async review(userId: string, id: string, input: ReviewServiceJob) {
    assertCleanText({ review: input.body });
    return this.repository.transaction(async (store) => {
      const j = await store.lockJob(id);
      if (!j || j.customerId !== userId) missing();
      if (j.status !== 'completed' || (await store.review(id)))
        refuse('Review a completed job once.');
      return store.insertReview(
        { jobId: id, rating: input.rating, body: clean(input.body) },
        j.providerId,
      );
    });
  }
  async workspace(userId: string, admin = false): Promise<ServiceWorkspace> {
    const own = await this.repository.ownedProviders(userId);
    const ids = own.map((p) => p.id);
    const catalogue = await this.repository.catalogue(true);
    const name = (id: string) => catalogue.services.find((d) => d.id === id)?.name ?? id;
    const offerings = await this.repository.offerings(true, admin ? {} : { providerIds: ids });
    const slots = await this.repository.slots(
      offerings.filter((o) => admin || ids.includes(o.providerId)).map((o) => o.id),
    );
    const requestRows = await this.repository.requests(userId, ids, admin);
    const batch = await this.repository.requestData(requestRows.map((r) => r.id));
    const requests = requestRows.map((r) => {
      const people = batch.recipients.filter((p) => p.requestId === r.id);
      const customer = r.customerId === userId;
      const visible = people.filter((p) => customer || admin || p.ownerId === userId);
      return {
        id: r.id,
        serviceId: r.serviceId,
        serviceName: name(r.serviceId),
        brief: r.brief,
        pincode: r.pincode,
        address: customer || admin ? r.address : 'Shared after quote acceptance',
        preferredDate: r.preferredDate,
        status: r.status,
        viewerRole: customer
          ? ('customer' as const)
          : admin
            ? ('admin' as const)
            : ('provider' as const),
        recipients: visible.map((p) => ({ id: p.id, code: p.code, name: p.name })),
        quotes: batch.quotes
          .filter((q) => q.requestId === r.id)
          .filter((q) => customer || admin || visible.some((p) => p.id === q.providerId))
          .map((q) => ({ ...q, expiresAt: q.expiresAt.toISOString() })),
        messages: batch.messages
          .filter((m) => m.requestId === r.id)
          .filter((m) => customer || admin || visible.some((p) => p.id === m.providerId))
          .map((m) => ({
            id: m.id,
            providerId: m.providerId,
            senderRole: m.senderId === r.customerId ? ('customer' as const) : ('provider' as const),
            body: m.body,
            createdAt: m.createdAt.toISOString(),
          })),
        attachments: batch.attachments
          .filter((a) => a.requestId === r.id)
          .map((a) => ({ id: a.id, fileName: a.fileName })),
      };
    });
    const jobRows = await this.repository.jobs(userId, ids, admin);
    const jobData = await this.repository.jobData(
      jobRows.map((j) => j.id),
      [...new Set(jobRows.map((j) => j.providerId))],
    );
    const jobs = jobRows.map((j) => {
      const customer = j.customerId === userId;
      const p = jobData.providers.find((p) => p.id === j.providerId);
      const review = jobData.reviews.find((r) => r.jobId === j.id);
      return {
        id: j.id,
        serviceId: j.serviceId,
        providerId: j.providerId,
        requestId: j.requestId,
        quoteId: j.quoteId,
        slotId: j.slotId,
        scheduledStart: j.scheduledStart?.toISOString() ?? null,
        scheduledEnd: j.scheduledEnd?.toISOString() ?? null,
        quantity: j.quantity,
        pricePaise: j.pricePaise,
        scope: j.scope,
        address: j.address,
        pincode: j.pincode,
        niche: j.niche,
        status: j.status,
        paymentStatus: j.paymentStatus,
        pendingPricePaise: j.pendingPricePaise,
        pendingScope: j.pendingScope,
        serviceName: name(j.serviceId),
        providerName: p?.name ?? 'Provider',
        arrivalCode: customer && j.niche !== 'consultation' ? j.arrivalCode : null,
        viewerRole: customer
          ? ('customer' as const)
          : admin
            ? ('admin' as const)
            : ('provider' as const),
        events: jobData.events
          .filter((e) => e.jobId === j.id)
          .map((e) => ({
            id: e.id,
            action: e.action,
            detail: e.detail,
            createdAt: e.createdAt.toISOString(),
          })),
        review: review ? { rating: review.rating, body: review.body } : null,
      };
    });
    return {
      requests,
      jobs,
      offerings: offerings
        .filter((o) => admin || ids.includes(o.providerId))
        .map((o) => ({
          ...shown(o),
          slots: slots
            .filter((s) => s.offeringId === o.id)
            .map((s) => ({
              ...s,
              startsAt: s.startsAt.toISOString(),
              endsAt: s.endsAt.toISOString(),
            })),
        })),
    };
  }
  async updateDefinition(
    userId: string,
    id: string,
    input: { name: string; description: string; isActive: boolean },
  ) {
    const row = await this.repository.updateDefinition(id, input);
    if (!row) missing();
    await this.audit?.record({
      action: 'service.updated',
      actorUserId: userId,
      subjectType: 'service',
      subjectId: id,
      detail: input,
    });
    return row;
  }
  async professionalAudit(
    userId: string,
    id: string,
    action: string,
    detail: Record<string, unknown>,
  ) {
    await this.audit?.record({
      actorUserId: userId,
      subjectType: 'service_professional',
      subjectId: id,
      action,
      detail,
    });
  }
  async canReadRequest(userId: string, id: string, admin = false) {
    const r = await this.repository.request(id);
    if (
      !r ||
      (!admin &&
        r.customerId !== userId &&
        !(await this.repository.recipients(id)).some((p) => p.ownerId === userId))
    )
      missing();
    return r;
  }
}
