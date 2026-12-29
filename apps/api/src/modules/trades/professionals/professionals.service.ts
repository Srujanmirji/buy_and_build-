import type {
  ExpertSearchResult,
  ProfessionalDetail,
  SaveProfessionalProfile,
  SavePortfolioItem,
  BookExpertConsultation,
  ProviderEnquiry,
  ReviewProviderEnquiry,
  ServiceSession,
} from '@buybuild/contracts/types';
import { hasExpertRoleSpecialization } from '@buybuild/contracts/expert-roles';
import { ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { makePhotoSizes, type PhotoWidth } from '../../../platform/storage/photo-sizes.js';
import type { StorageService } from '../../../platform/storage/storage.service.js';
import { stripImageMetadata } from '../../../platform/storage/strip-metadata.js';
import { scrubContactDetails as clean } from '@buybuild/contracts/contact-details';
import { toPublicProvider } from '../trades.service.js';
import { queueFileDeletion } from '../../files/file-deletions.js';
import { lockActiveAccount } from '../../identity/account-lock.js';
import type { ServicesRepository } from '../work/services.repository.js';
import type { ServicesService } from '../work/services.service.js';
import { VerificationRepository } from '../verification/verification.repository.js';
import { portfolioImageKey, portfolioImageUrl } from './portfolio-image.js';
import { assertCleanText } from '../../../platform/content/word-filter.js';
const missing = (): never => {
  throw new NotFoundError('PROFESSIONAL_NOT_FOUND', 'No such professional record.');
};
const refuse = (message: string): never => {
  throw new ConflictError('PROFESSIONAL_ACTION_REFUSED', message);
};
function safeImage(url: string) {
  if (!url) return '';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return refuse('Use an HTTPS image URL.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
    return refuse('Use an HTTPS image URL.');
  return parsed.href;
}
function publicProfile({
  gender: _gender,
  ...profile
}: NonNullable<Awaited<ReturnType<ServicesRepository['profile']>>>) {
  return profile;
}
export class ProfessionalsService {
  constructor(
    private readonly store: ServicesRepository,
    private readonly work: ServicesService,
    private readonly storage?: StorageService,
  ) {}
  private async own(userId: string, id: string) {
    const p = await this.store.provider(id);
    if (!p || p.postedByUserId !== userId) return missing();
    return p;
  }
  async saveProfile(userId: string, id: string, input: SaveProfessionalProfile) {
    assertCleanText({
      headline: input.headline,
      credentials: input.credentials,
      specializations: input.specializations.join(', '),
      languages: input.languages.join(', '),
    });
    const p = await this.own(userId, id);
    if (input.isExpert && p.category !== 'expert_advisory')
      refuse('List an expert advisory business before creating an expert profile.');
    // A role is required. The client's catalogue has roles beyond the
    // expert-type list (astrologer, tax consultant), which arrive as
    // specializations — the expert search matches those as roles too. Only
    // those roles count: a specialization is also free text, which is not a role.
    if (
      input.isExpert &&
      !input.expertTypes.length &&
      !hasExpertRoleSpecialization(input.specializations)
    )
      refuse('Choose an expert type.');
    return this.store.transaction(async (tx) => {
      await tx.lockProvider(id);
      const before = (await tx.profile(id))?.expertTypes ?? [];
      const saved = await tx.saveProfile(id, {
        providerId: id,
        ...input,
        headline: clean(input.headline),
        credentials: clean(input.credentials),
        specializations: input.specializations.map(clean),
        languages: input.languages.map(clean),
      });
      // Becoming an architect adds the Council of Architecture check, so the
      // badge is worked out again. Only then: a badge from before the checks
      // existed stays until something it depends on changes.
      const changed =
        before.length !== input.expertTypes.length ||
        before.some((type) => !input.expertTypes.includes(type));
      if (changed) await new VerificationRepository(tx.executor).refreshBadge(id);
      return saved;
    });
  }
  async settings(userId: string, id: string) {
    await this.own(userId, id);
    const profile = await this.store.profile(id);
    return {
      profile: profile ? publicProfile(profile) : null,
      ...(profile?.gender ? { gender: profile.gender } : {}),
      portfolio: await this.store.portfolio(id),
    };
  }
  async search(filters: {
    type?: string;
    specialization?: string;
    city?: string;
    q?: string;
    minPricePaise?: number;
    maxPricePaise?: number;
    sort?: string;
    offset?: number;
  }): Promise<ExpertSearchResult> {
    const result = await this.store.expertRows(filters);
    return {
      items: result.rows.map((row) => ({
        provider: toPublicProvider(row.provider),
        profile: publicProfile(row.profile),
        consultationFeePaise: row.consultationFeePaise,
      })),
      total: result.total,
    };
  }

  async detail(code: string): Promise<ProfessionalDetail> {
    const provider = await this.store.professionalByCode(code);
    if (!provider) return missing();
    const [profile, portfolio, offerings, reviews] = await Promise.all([
      this.store.profile(provider.id),
      this.store.portfolio(provider.id),
      this.work.offerings(code),
      this.store.publicReviews(provider.id),
    ]);
    return {
      provider: toPublicProvider(provider),
      profile: profile?.isActive ? publicProfile(profile) : null,
      portfolio,
      offerings,
      reviews,
    };
  }
  async addPortfolio(userId: string, id: string, input: SavePortfolioItem) {
    const { title, description, city, category } = input;
    assertCleanText({ title, description, city, category });
    await this.own(userId, id);
    if ((await this.store.portfolio(id)).length >= 50)
      refuse('A portfolio can contain up to 50 projects.');
    const item = {
      providerId: id,
      ...input,
      title: clean(input.title),
      description: clean(input.description),
      imageUrl: safeImage(input.imageUrl),
      city: clean(input.city),
      category: clean(input.category),
    };
    return this.store.transaction(async (store) => {
      // Their account was deleted while this was on its way: write nothing back.
      if (!(await lockActiveAccount(store.executor, userId))) return missing();
      return store.addPortfolio(item);
    });
  }
  async removePortfolio(userId: string, id: string) {
    const item = await this.store.portfolioItem(id);
    if (!item) return missing();
    await this.own(userId, item.providerId);
    const key = portfolioImageKey(item.imageUrl, id);
    const result = await this.store.transaction(async (store) => {
      await queueFileDeletion(store.executor, [key]);
      return store.removePortfolio(id);
    });
    if (key) await this.storage?.remove(key);
    return result;
  }
  /** With a width, the smaller WebP copy; the original for a picture that has none. */
  async portfolioImage(id: string, file: string, width?: PhotoWidth) {
    const item = await this.store.portfolioItem(id);
    if (!item || item.imageUrl !== portfolioImageUrl(id, file)) return missing();
    const provider = await this.store.provider(item.providerId);
    if (!provider || provider.status !== 'published') return missing();
    const key = `professional_portfolio/${file}`;
    const sized = width === undefined ? null : await this.storage!.readSized(key, width);
    return sized ?? this.storage!.read(key);
  }
  async uploadPortfolioImage(userId: string, id: string, bytes: Buffer, contentType: string) {
    const item = await this.store.portfolioItem(id);
    if (!item) return missing();
    await this.own(userId, item.providerId);
    const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
    const clean = stripImageMetadata(bytes, type);
    // Before storage: a photo too large or broken to resize is refused, not kept.
    const sizes = await makePhotoSizes(clean);
    const stored = await this.storage!.save('professional_portfolio', clean, type);
    const file = stored.key.split('/')[1]!;
    const oldKey = portfolioImageKey(item.imageUrl, id);
    try {
      await Promise.all(
        sizes.map((size) => this.storage!.saveSized(stored.key, size.width, size.bytes)),
      );
      await this.store.transaction(async (store) => {
        // Gone while the image was uploading: removed, or its owner's account deleted.
        if (!(await store.setPortfolioImage(id, portfolioImageUrl(id, file)))) missing();
        await queueFileDeletion(store.executor, [oldKey]);
      });
    } catch (error) {
      await this.storage!.remove(stored.key);
      throw error;
    }
    if (oldKey) await this.storage!.remove(oldKey);
    return { id, imageUrl: portfolioImageUrl(id, file) };
  }
  async book(userId: string, input: BookExpertConsultation) {
    assertCleanText({ notes: input.notes });
    return this.work.book(
      userId,
      {
        offeringId: input.offeringId,
        slotId: input.slotId,
        idempotencyKey: input.idempotencyKey,
        quantity: 1,
        expectedPricePaise: input.expectedPricePaise,
        pincode: input.pincode ?? '',
        address: input.address ?? '',
      },
      { mode: input.mode, notes: clean(input.notes ?? '') },
    );
  }
  private async participant(userId: string, id: string) {
    const job = await this.store.job(id);
    if (!job) return missing();
    const p = await this.store.provider(job.providerId);
    if (job.customerId !== userId && p?.postedByUserId !== userId) return missing();
    return { job, provider: p! };
  }
  async session(userId: string, id: string): Promise<ServiceSession> {
    const { job } = await this.participant(userId, id);
    const [messages, meeting] = await Promise.all([
      this.store.sessionMessages(id),
      this.store.sessionMeeting(id),
    ]);
    return {
      jobId: id,
      meetingUrl: ['cancelled', 'rejected'].includes(job.status)
        ? null
        : (meeting?.meetingUrl ?? null),
      messages: messages.reverse().map((m) => ({
        id: m.id,
        senderRole: m.senderId === job.customerId ? ('customer' as const) : ('provider' as const),
        body: m.body,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }
  async message(userId: string, id: string, body: string) {
    assertCleanText({ message: body });
    const { job, provider } = await this.participant(userId, id);
    if (['cancelled', 'rejected'].includes(job.status)) refuse('This job is closed.');
    return this.store.transaction(async (tx) => {
      const result = await tx.insertJobMessage(id, userId, clean(body));
      await this.work.notify(
        tx,
        userId === job.customerId ? provider.postedByUserId : job.customerId,
        'New service job message',
      );
      return result;
    });
  }
  async meeting(userId: string, id: string, url: string) {
    const { job, provider } = await this.participant(userId, id);
    if (
      provider.postedByUserId !== userId ||
      job.niche !== 'consultation' ||
      !job.scope.includes('Mode: video') ||
      ['cancelled', 'rejected', 'completed'].includes(job.status)
    )
      refuse('Only the booked expert can share a link for an active video consultation.');
    const meetingUrl = safeImage(url);
    return this.store.transaction(async (tx) => {
      const result = await tx.saveMeeting(id, meetingUrl);
      await this.work.notify(tx, job.customerId, 'Consultation link available');
      return result;
    });
  }
  async enquiry(input: ProviderEnquiry) {
    assertCleanText({ name: input.name });
    const phone = input.phone.replace(/^\+91/, '');
    const result = await this.store.insertEnquiry({
      ...input,
      phone,
      email: input.email.toLowerCase().trim(),
    });
    if (!result)
      return refuse('An enquiry for this number already exists. Contact support to update it.');
    return result;
  }
  async reviewEnquiry(userId: string, id: string, input: ReviewProviderEnquiry) {
    const result = await this.store.reviewEnquiry(id, input.status, input.reason);
    if (!result) return missing();
    await this.work.professionalAudit(userId, id, 'service.enquiry_reviewed', input);
    return result;
  }
}
