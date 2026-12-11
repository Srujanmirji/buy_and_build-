import {
  boolean,
  index,
  jsonb,
  text,
  timestamp,
  uuid,
  integer,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tradesSchema, providers } from '../trades.schema.js';
import { serviceJobs } from '../work/services.schema.js';
import { users } from '../../identity/identity.schema.js';
import type { ExpertType, ProfessionalGender } from '@buybuild/contracts/types';
export const professionalProfiles = tradesSchema.table('professional_profiles', {
  providerId: uuid('provider_id')
    .primaryKey()
    .references(() => providers.id),
  isExpert: boolean('is_expert').notNull().default(false),
  headline: text('headline').notNull(),
  expertTypes: jsonb('expert_types').$type<ExpertType[]>().notNull().default([]),
  specializations: jsonb('specializations').$type<string[]>().notNull().default([]),
  languages: jsonb('languages').$type<string[]>().notNull().default([]),
  consultationModes: jsonb('consultation_modes')
    .$type<('video' | 'chat' | 'site_visit')[]>()
    .notNull()
    .default([]),
  gender: text('gender').$type<ProfessionalGender>(),
  credentials: text('credentials').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
});
export const professionalPortfolio = tradesSchema.table(
  'professional_portfolio',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    title: text('title').notNull(),
    description: text('description').notNull(),
    imageUrl: text('image_url').notNull().default(''),
    category: text('category').notNull(),
    year: integer('year').notNull(),
    city: text('city').notNull(),
  },
  (t) => [index('professional_portfolio_provider').on(t.providerId)],
);
export const providerEnquiries = tradesSchema.table(
  'provider_enquiries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull(),
    status: text('status').$type<'new' | 'contacted' | 'closed'>().notNull().default('new'),
    reviewReason: text('review_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('provider_enquiry_created').on(t.createdAt),
    uniqueIndex('provider_enquiry_phone').on(t.phone),
  ],
);
export const jobMessages = tradesSchema.table(
  'service_job_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id')
      .notNull()
      .references(() => serviceJobs.id),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('service_job_messages_job').on(t.jobId, t.createdAt),
    index('service_job_messages_sender').on(t.senderId),
  ],
);
export const jobMeetings = tradesSchema.table('service_job_meetings', {
  jobId: uuid('job_id')
    .primaryKey()
    .references(() => serviceJobs.id),
  meetingUrl: text('meeting_url').notNull(),
});
