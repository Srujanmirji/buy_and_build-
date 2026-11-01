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
import { ConflictError, NotFoundError } from '../../../platform/http/app-error.js';
import { toPublicProvider } from '../trades.service.js';
import type { ServicesRepository } from '../work/services.repository.js';
import type { ServicesService } from '../work/services.service.js';
const missing = (): never => {
  throw new NotFoundError('PROFESSIONAL_NOT_FOUND', 'No such professional record.');
};
const refuse = (message: string): never => {
  throw new ConflictError('PROFESSIONAL_ACTION_REFUSED', message);
};
const clean = (text: string) => text.replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/g, '[removed]');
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
export class ProfessionalsService {
  constructor(
    private readonly store: ServicesRepository,
    private readonly work: ServicesService,
  ) {}
  private async own(userId: string, id: string) {
    const p = await this.store.provider(id);
    if (!p || p.postedByUserId !== userId) return missing();
    return p;
  }
  async saveProfile(userId: string, id: string, input: SaveProfessionalProfile) {
    const p = await this.own(userId, id);
    if (input.isExpert && p.category !== 'expert_advisory')
      refuse('List an expert advisory business before creating an expert profile.');
    if (input.isExpert && (!input.expertTypes.length || !input.consultationModes.length))
      refuse('Choose an expert type and at least one consultation mode.');
    return this.store.saveProfile(id, {
      providerId: id,
      ...input,
      headline: clean(input.headline),
      credentials: clean(input.credentials),
      specializations: input.specializations.map(clean),
      languages: input.languages.map(clean),
    });
  }
  async settings(userId: string, id: string) {
    await this.own(userId, id);
    return {
      profile: (await this.store.profile(id)) ?? null,
      portfolio: await this.store.portfolio(id),
    };
  }
  async search(filters: {
    type?: string;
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
        profile: row.profile,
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
      profile: profile?.isActive ? profile : null,
      portfolio,
      offerings,
      reviews,
    };
  }
  async addPortfolio(userId: string, id: string, input: SavePortfolioItem) {
    await this.own(userId, id);
    if ((await this.store.portfolio(id)).length >= 50)
      refuse('A portfolio can contain up to 50 projects.');
    return this.store.addPortfolio({
      providerId: id,
      ...input,
      title: clean(input.title),
      description: clean(input.description),
      imageUrl: safeImage(input.imageUrl),
      city: clean(input.city),
      category: clean(input.category),
    });
  }
  async removePortfolio(userId: string, id: string) {
    const item = await this.store.portfolioItem(id);
    if (!item) return missing();
    await this.own(userId, item.providerId);
    return this.store.removePortfolio(id);
  }
  async book(userId: string, input: BookExpertConsultation) {
    return this.work.book(
      userId,
      {
        offeringId: input.offeringId,
        slotId: input.slotId,
        idempotencyKey: input.idempotencyKey,
        quantity: 1,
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
