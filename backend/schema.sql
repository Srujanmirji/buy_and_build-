-- Buy N Build — database schema
--
-- Step 1 of the build order in AGENTS.md:
--   schema.sql -> openapi.yaml -> packages/contracts -> api
--
-- SCOPE: the first vertical slice — identity, geo, listings (property +
-- service), and the referral ledger. Materials orders, ads, and subscriptions
-- are deliberately absent; they land once this slice is proven end to end.
--
-- CONVENTIONS (AGENTS.md):
--   * Money is integer paise. Never float, never NUMERIC, never rupees.
--   * Discounts are basis points (INTEGER), not percentages.
--   * Ratings store rating_sum + rating_count; the average is computed on read.
--   * Modules touch only their own schema. The single permitted cross-schema
--     FK target is identity.users.
--
-- ONE DELIBERATE EXCEPTION to that last rule: estate and trades carry an FK to
-- geo.pincodes. It is static reference data, not another module's state, and a
-- typo'd pincode silently breaks delivery pricing. Flagging it rather than
-- letting it read as an oversight.
--
-- This file creates the schema once. Every change after the first apply goes
-- through drizzle-kit migrations (`pnpm db:migrate`), not by editing this file.
--
-- Apply with:  psql "$DATABASE_URL" -f backend/schema.sql

BEGIN;

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------

-- None. gen_random_uuid() is core Postgres since 13.
--
-- Deliberately no PostGIS: coordinates are stored as plain lat/long, which any
-- Postgres can host. See the note on geo.pincodes for the upgrade path, and
-- DECISIONS.md 2026-08-14. Keeping the extension list empty also means the
-- PGlite test suite exercises this file exactly as written, with nothing
-- stubbed out.

-- ---------------------------------------------------------------------------
-- Schemas — one per domain module
-- ---------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS identity;   -- users, sessions, agent KYC
CREATE SCHEMA IF NOT EXISTS geo;        -- pincode reference data
CREATE SCHEMA IF NOT EXISTS estate;     -- property listings
CREATE SCHEMA IF NOT EXISTS trades;     -- local service providers
CREATE SCHEMA IF NOT EXISTS referral;   -- agent referral points + payouts

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ===========================================================================
-- identity
-- ===========================================================================

CREATE TYPE identity.user_role AS ENUM ('buyer', 'agent', 'admin');

CREATE TYPE identity.buyer_role AS ENUM (
  'home_builder', 'contractor_pro', 'property_investor', 'service_seeker'
);

CREATE TYPE identity.delivery_speed AS ENUM ('standard', 'express', 'scheduled');

CREATE TABLE identity.users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Phone is the primary credential: the app's main path is OTP, not password.
  -- E.164 so the country code is never ambiguous once we leave India.
  phone               TEXT NOT NULL UNIQUE
                        CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified_at   TIMESTAMPTZ,

  -- Stored lowercase, enforced by the CHECK, so a plain UNIQUE gives
  -- case-insensitive addresses without citext. Normalise on write.
  email               TEXT UNIQUE CHECK (email = lower(email)),
  email_verified_at   TIMESTAMPTZ,

  -- Nullable: OTP-only accounts never set one. Argon2id, never plaintext.
  password_hash       TEXT,

  role                identity.user_role NOT NULL DEFAULT 'buyer',

  -- Nullable: an OTP signup creates the row before the onboarding wizard has
  -- asked for a name. `is_onboarded` is what tracks whether it is complete.
  full_name           TEXT,
  buyer_role          identity.buyer_role,
  city                TEXT,
  pincode             TEXT CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  delivery_speed      identity.delivery_speed NOT NULL DEFAULT 'standard',
  interested_categories TEXT[] NOT NULL DEFAULT '{}',

  gstin               TEXT CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  whatsapp_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  is_onboarded        BOOLEAN NOT NULL DEFAULT FALSE,

  -- Soft delete: DPDP Act erasure requests still need the audit trail behind
  -- money movements to survive, so rows are retired rather than removed.
  disabled_at         TIMESTAMPTZ,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON identity.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE identity.sessions (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,

  -- SHA-256 of the bearer token. Storing the token itself would turn a read-only
  -- DB leak into full account takeover for every live session.
  token_hash    BYTEA NOT NULL UNIQUE,

  user_agent    TEXT,
  ip_address    INET,
  expires_at    TIMESTAMPTZ NOT NULL,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON identity.sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON identity.sessions (expires_at)
  WHERE revoked_at IS NULL;

-- One-time codes for the phone/email OTP flow.
CREATE TABLE identity.otp_challenges (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         TEXT NOT NULL,
  code_hash     BYTEA NOT NULL,          -- never store the code itself
  attempts      SMALLINT NOT NULL DEFAULT 0,
  consumed_at   TIMESTAMPTZ,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX otp_challenges_phone_idx ON identity.otp_challenges (phone, created_at DESC);

CREATE TYPE identity.application_status AS ENUM (
  'not_started', 'draft', 'submitted', 'identity_review', 'professional_review',
  'more_info_required', 'approved', 'rejected', 'temporarily_suspended',
  'reverification_required'
);

CREATE TYPE identity.agent_type AS ENUM (
  'independent_agent', 'agency_owner', 'agency_team_member',
  'property_consultant', 'developer_representative', 'builder_representative'
);

CREATE TYPE identity.rera_status AS ENUM (
  'not_provided', 'submitted', 'under_review', 'verified',
  'more_info_required', 'expired', 'rejected'
);

-- The onboarding wizard collects ~100 fields across seven steps. Only the ones
-- we filter, sort, or enforce rules on get their own column; the rest live in
-- `wizard_data` as submitted. Promoting all of them would be a hundred columns
-- that no query ever reads.
CREATE TABLE identity.agent_applications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL UNIQUE REFERENCES identity.users(id) ON DELETE CASCADE,

  reference_number    TEXT NOT NULL UNIQUE,          -- e.g. AGT-2026-4471
  agent_type          identity.agent_type NOT NULL,
  status              identity.application_status NOT NULL DEFAULT 'draft',

  -- Aadhaar: last four digits ONLY. Storing the full number brings the Aadhaar
  -- Act's storage and audit obligations onto this database for no product gain
  -- — we display it masked and never transmit it onward.
  aadhaar_last4       TEXT CHECK (aadhaar_last4 ~ '^[0-9]{4}$'),
  -- PAN is stored in full: TDS on referral commission (s.194H) is unavoidable
  -- once an agent crosses the annual threshold, and it needs the real number.
  pan_number          TEXT CHECK (pan_number ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),

  rera_status         identity.rera_status NOT NULL DEFAULT 'not_provided',
  rera_number         TEXT,
  rera_expiry_date    DATE,

  primary_city        TEXT,
  wizard_data         JSONB NOT NULL DEFAULT '{}'::jsonb,

  reviewer_feedback   TEXT,
  reviewed_by         UUID REFERENCES identity.users(id),
  submitted_at        TIMESTAMPTZ,
  reviewed_at         TIMESTAMPTZ,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX agent_applications_status_idx ON identity.agent_applications (status, submitted_at DESC);

CREATE TRIGGER agent_applications_set_updated_at
  BEFORE UPDATE ON identity.agent_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===========================================================================
-- geo — India Post reference data
-- ===========================================================================

-- Load target for `COPY ... FROM 'india_post_offices.csv' CSV HEADER`. Columns
-- are all TEXT and match the CSV's header order exactly, because the file uses
-- the literal string 'NA' for missing coordinates and would fail a direct cast.
CREATE TABLE geo.post_offices_raw (
  circlename    TEXT,
  regionname    TEXT,
  divisionname  TEXT,
  officename    TEXT,
  pincode       TEXT,
  officetype    TEXT,
  delivery      TEXT,
  district      TEXT,
  statename     TEXT,
  latitude      TEXT,
  longitude     TEXT
);

-- De-duplicated pincode -> district/state mapping. 165,627 post offices collapse
-- to ~19,586 pincodes, so this is what everything else should reference.
CREATE TABLE geo.pincodes (
  pincode       TEXT PRIMARY KEY CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  district      TEXT NOT NULL,
  state         TEXT NOT NULL,

  -- Centroid of the pincode's delivery post offices. Nullable: 12,613 source
  -- rows have no coordinates at all.
  --
  -- Plain lat/long rather than a PostGIS geography, because these two columns
  -- are the raw truth and a geography can be derived from them at any time.
  -- Nothing is lost by deferring: when listing volume makes seq scans hurt,
  -- add PostGIS (or cube/earthdistance) and backfill from these columns in one
  -- migration. Until then a bounding-box prefilter over 19,586 rows is fast.
  latitude      DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  longitude     DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),

  -- FALSE for the 7,726 non-delivery offices — real data behind "we don't
  -- serve this pincode" instead of a guess.
  is_deliverable BOOLEAN NOT NULL DEFAULT TRUE,

  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX pincodes_state_district_idx ON geo.pincodes (state, district);
CREATE INDEX pincodes_coords_idx ON geo.pincodes (latitude, longitude);

-- Per-pincode delivery pricing. Empty means "fall back to the flat rate" — the
-- client wants per-pincode charges but will not hand-fill 19,586 rows on day
-- one, so absence has to be a valid, cheap state.
CREATE TABLE geo.delivery_rates (
  pincode           TEXT PRIMARY KEY REFERENCES geo.pincodes(pincode) ON DELETE CASCADE,
  base_fee_paise    BIGINT NOT NULL CHECK (base_fee_paise >= 0),
  free_above_paise  BIGINT CHECK (free_above_paise >= 0),
  is_serviceable    BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===========================================================================
-- estate — property listings
-- ===========================================================================

CREATE TYPE estate.listing_status AS ENUM (
  'draft', 'pending_review', 'under_review', 'published', 'changes_required',
  'paused', 'unavailable', 'rejected', 'expired', 'archived'
);

CREATE TYPE estate.listing_purpose AS ENUM ('sale', 'rent');

CREATE TYPE estate.property_type AS ENUM (
  'apartment', 'villa', 'plot', 'commercial_office', 'commercial_shop',
  'warehouse', 'industrial', 'agricultural'
);

CREATE TYPE estate.furnishing AS ENUM ('unfurnished', 'semi_furnished', 'fully_furnished');

CREATE TYPE estate.owner_relationship AS ENUM (
  'owner', 'authorized_agent', 'exclusive_agent', 'developer_rep'
);

CREATE TABLE estate.listings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code          TEXT NOT NULL UNIQUE,          -- e.g. PROP-2026-9041
  posted_by_user_id     UUID NOT NULL REFERENCES identity.users(id),

  purpose               estate.listing_purpose NOT NULL,
  status                estate.listing_status NOT NULL DEFAULT 'draft',

  title                 TEXT NOT NULL,
  description           TEXT NOT NULL DEFAULT '',
  project_name          TEXT,

  -- Location. The exact address is never returned by a public endpoint —
  -- locality is the public granularity. Keeping them in separate columns is
  -- what makes that enforceable in a serializer instead of a code review.
  exact_address_private TEXT,
  locality_public       TEXT NOT NULL,
  city                  TEXT NOT NULL,
  state                 TEXT NOT NULL,
  pincode               TEXT REFERENCES geo.pincodes(pincode),
  landmark              TEXT,
  latitude              DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  longitude             DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),

  property_type         estate.property_type NOT NULL,
  bedrooms              SMALLINT CHECK (bedrooms >= 0),
  bathrooms             SMALLINT CHECK (bathrooms >= 0),
  balconies             SMALLINT CHECK (balconies >= 0),
  built_up_area_sqft    INTEGER CHECK (built_up_area_sqft > 0),
  carpet_area_sqft      INTEGER CHECK (carpet_area_sqft > 0),
  plot_area_sqft        INTEGER CHECK (plot_area_sqft > 0),
  furnishing            estate.furnishing NOT NULL DEFAULT 'unfurnished',
  property_age_years    SMALLINT CHECK (property_age_years >= 0),
  total_floors          SMALLINT,
  property_floor        SMALLINT,
  facing                TEXT,
  parking               TEXT,
  amenities             TEXT[] NOT NULL DEFAULT '{}',

  -- Money: BIGINT, not INTEGER. INTEGER paise tops out at ₹2.14 crore, which a
  -- Bangalore villa clears without trying. This is the one column type here
  -- that silently corrupts data instead of erroring if you get it wrong.
  sale_price_paise      BIGINT CHECK (sale_price_paise >= 0),
  monthly_rent_paise    BIGINT CHECK (monthly_rent_paise >= 0),
  maintenance_paise     BIGINT CHECK (maintenance_paise >= 0),
  security_deposit_paise BIGINT CHECK (security_deposit_paise >= 0),
  is_price_negotiable   BOOLEAN NOT NULL DEFAULT FALSE,
  available_from        DATE,

  relationship          estate.owner_relationship NOT NULL,
  is_verified           BOOLEAN NOT NULL DEFAULT FALSE,

  -- The code quoted while posting. Kept here as the durable record of what was
  -- claimed; whether it actually paid out is the ledger's business, not this
  -- table's. See referral.ledger_entries.
  referral_code         TEXT,

  reviewer_feedback     TEXT,                          -- customer-safe text only
  reviewed_by           UUID REFERENCES identity.users(id),
  reviewed_at           TIMESTAMPTZ,
  published_at          TIMESTAMPTZ,

  -- Counters, not derived: an events table would be more correct but these are
  -- read on every card render and nobody is auditing a view count.
  view_count            INTEGER NOT NULL DEFAULT 0,
  enquiry_count         INTEGER NOT NULL DEFAULT 0,
  phone_reveal_count    INTEGER NOT NULL DEFAULT 0,

  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A sale listing needs a sale price, a rental needs a rent. Exempting drafts
  -- is not a loophole — the wizard saves a half-filled listing on every step,
  -- and a draft that cannot be saved is a wizard that cannot be used.
  CONSTRAINT listing_has_a_price CHECK (
    status = 'draft'
    OR (purpose = 'sale' AND sale_price_paise IS NOT NULL)
    OR (purpose = 'rent' AND monthly_rent_paise IS NOT NULL)
  )
);

-- The main browse query: published listings in a city, newest first.
CREATE INDEX listings_browse_idx
  ON estate.listings (city, purpose, property_type, published_at DESC)
  WHERE status = 'published';

CREATE INDEX listings_posted_by_idx ON estate.listings (posted_by_user_id, updated_at DESC);
CREATE INDEX listings_moderation_idx ON estate.listings (status, created_at)
  WHERE status IN ('pending_review', 'under_review');

-- Bounding-box prefilter for radius search: narrow by latitude on the index,
-- then compute exact distances on the survivors. AGENTS.md warns that a missing
-- geo index turns 8ms into 2s — this is the no-extension version of that index,
-- and it is the thing to revisit first when listing volume grows.
CREATE INDEX listings_coords_idx ON estate.listings (latitude, longitude)
  WHERE status = 'published';

CREATE TRIGGER listings_set_updated_at
  BEFORE UPDATE ON estate.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE estate.listing_media (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id    UUID NOT NULL REFERENCES estate.listings(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('photo', 'floor_plan', 'video')),
  url           TEXT NOT NULL,
  caption       TEXT,
  is_cover      BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order    SMALLINT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX listing_media_listing_idx ON estate.listing_media (listing_id, sort_order);

-- At most one cover photo per listing — otherwise the card renders whichever
-- row came back first.
CREATE UNIQUE INDEX listing_media_one_cover_idx
  ON estate.listing_media (listing_id) WHERE is_cover;

-- Ownership proof and agent authorisation letters. Separate table because these
-- are strictly private: no endpoint that serves a listing should be able to
-- reach them by accident through a SELECT *.
CREATE TABLE estate.listing_documents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id    UUID NOT NULL REFERENCES estate.listings(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('ownership_proof', 'agent_authorization')),
  storage_key   TEXT NOT NULL,
  file_name     TEXT NOT NULL,
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX listing_documents_listing_idx ON estate.listing_documents (listing_id);

-- ===========================================================================
-- trades — local service providers
-- ===========================================================================

CREATE TYPE trades.service_category AS ENUM (
  'architects', 'plumbers', 'electricians', 'contractors'
);

-- Same values as estate.listing_status, deliberately duplicated rather than
-- shared. Reusing estate's type would couple this module to another one's
-- schema, and the two lifecycles are free to diverge later.
CREATE TYPE trades.listing_status AS ENUM (
  'draft', 'pending_review', 'under_review', 'published', 'changes_required',
  'paused', 'unavailable', 'rejected', 'expired', 'archived'
);

CREATE TABLE trades.providers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_code        TEXT NOT NULL UNIQUE,          -- e.g. SVC-2026-1180
  posted_by_user_id   UUID NOT NULL REFERENCES identity.users(id),

  status              trades.listing_status NOT NULL DEFAULT 'draft',

  business_name       TEXT NOT NULL,
  category            trades.service_category NOT NULL,
  about               TEXT NOT NULL DEFAULT '',

  locality            TEXT NOT NULL,
  city                TEXT NOT NULL,
  pincode             TEXT REFERENCES geo.pincodes(pincode),
  latitude            DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
  longitude           DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),

  experience_years    SMALLINT NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  projects_completed  INTEGER NOT NULL DEFAULT 0 CHECK (projects_completed >= 0),

  -- Sum + count, average computed on read (AGENTS.md). A stored average drifts
  -- the moment a review is edited or removed.
  rating_sum          INTEGER NOT NULL DEFAULT 0 CHECK (rating_sum >= 0),
  rating_count        INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),

  is_verified         BOOLEAN NOT NULL DEFAULT FALSE,
  referral_code       TEXT,

  reviewer_feedback   TEXT,
  reviewed_by         UUID REFERENCES identity.users(id),
  reviewed_at         TIMESTAMPTZ,
  published_at        TIMESTAMPTZ,

  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX providers_browse_idx
  ON trades.providers (city, category, published_at DESC)
  WHERE status = 'published';

CREATE INDEX providers_posted_by_idx ON trades.providers (posted_by_user_id, updated_at DESC);
CREATE INDEX providers_coords_idx ON trades.providers (latitude, longitude);

CREATE TRIGGER providers_set_updated_at
  BEFORE UPDATE ON trades.providers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===========================================================================
-- referral — agent points and payouts
--
-- This is the module where a bug costs real money. Every rule the frontend
-- service enforces is duplicated here as a constraint or trigger, because the
-- API is not the only thing that will ever write to these tables.
-- ===========================================================================

CREATE TYPE referral.ledger_entry_type AS ENUM ('earn', 'reversal', 'withdrawal');
CREATE TYPE referral.withdrawal_status AS ENUM ('requested', 'paid', 'rejected');

-- The listing being rewarded may live in estate or trades. There is no FK by
-- design: AGENTS.md forbids cross-schema references except to identity.users,
-- and referral learns about approvals through a service call, not a JOIN.
CREATE TYPE referral.listing_kind AS ENUM ('property', 'service');

CREATE TABLE referral.agents (
  code                    TEXT PRIMARY KEY CHECK (code ~ '^[A-Z0-9]{4,16}$'),
  user_id                 UUID NOT NULL UNIQUE REFERENCES identity.users(id),
  agent_name              TEXT NOT NULL,

  -- Only an approved agent earns; mirrors identity.agent_applications.status.
  is_approved             BOOLEAN NOT NULL DEFAULT FALSE,
  -- Removed by an admin: stops earning, balance freezes but is preserved.
  is_removed              BOOLEAN NOT NULL DEFAULT FALSE,
  -- Blocked from redeeming: keeps earning, cannot withdraw.
  is_redemption_blocked   BOOLEAN NOT NULL DEFAULT FALSE,

  -- Payout destination. Populated only when the agent requests their first
  -- withdrawal, so it stays NULL for most rows.
  -- TODO: encrypt account_number at the application layer before first payout.
  -- Plaintext bank details are fine to design against and not fine to ship.
  payout_account_name     TEXT,
  payout_account_number   TEXT,
  payout_ifsc             TEXT CHECK (payout_ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER agents_set_updated_at
  BEFORE UPDATE ON referral.agents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Single-row settings table. The CHECK is what keeps it single-row.
CREATE TABLE referral.settings (
  id                            BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  points_per_approved_listing   INTEGER NOT NULL DEFAULT 400 CHECK (points_per_approved_listing > 0),
  withdrawal_threshold_points   INTEGER NOT NULL DEFAULT 2000 CHECK (withdrawal_threshold_points >= 0),
  is_redemption_paused_globally BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by                    UUID REFERENCES identity.users(id),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO referral.settings (id) VALUES (TRUE) ON CONFLICT DO NOTHING;

CREATE TABLE referral.withdrawals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_code    TEXT NOT NULL REFERENCES referral.agents(code),
  points        INTEGER NOT NULL CHECK (points > 0),
  status        referral.withdrawal_status NOT NULL DEFAULT 'requested',
  note          TEXT,                                  -- admin's reason when rejected
  settled_by    UUID REFERENCES identity.users(id),
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  settled_at    TIMESTAMPTZ
);

CREATE INDEX withdrawals_agent_idx ON referral.withdrawals (agent_code, requested_at DESC);
CREATE INDEX withdrawals_queue_idx ON referral.withdrawals (requested_at)
  WHERE status = 'requested';

-- The ledger. Append-only, signed points, balance is always sum(points) and
-- never a stored column that can drift out of agreement with its own history.
CREATE TABLE referral.ledger_entries (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_code        TEXT NOT NULL REFERENCES referral.agents(code),
  entry_type        referral.ledger_entry_type NOT NULL,

  -- Signed: +400 to earn, -400 to reverse, negative for a withdrawal.
  points            INTEGER NOT NULL CHECK (points <> 0),

  listing_id        UUID,
  listing_kind      referral.listing_kind,
  referred_user_id  UUID REFERENCES identity.users(id),
  withdrawal_id     UUID REFERENCES referral.withdrawals(id),

  -- The award this entry reverses. Without it a listing could be reversed over
  -- and over, each time draining ₹400 that was earned somewhere else.
  reverses_entry_id UUID REFERENCES referral.ledger_entries(id),

  note              TEXT NOT NULL,
  created_by        UUID REFERENCES identity.users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT earn_is_positive CHECK (entry_type <> 'earn' OR points > 0),
  CONSTRAINT reversal_is_negative CHECK (entry_type <> 'reversal' OR points < 0),
  CONSTRAINT withdrawal_is_negative CHECK (entry_type <> 'withdrawal' OR points < 0),

  -- An award has to name the listing it paid for AND who posted it. The poster
  -- is not optional: the self-referral rule below compares against it, and a
  -- NULL would slip past the comparison rather than fail it.
  CONSTRAINT award_names_its_listing CHECK (
    entry_type <> 'earn'
    OR (listing_id IS NOT NULL AND listing_kind IS NOT NULL AND referred_user_id IS NOT NULL)
  ),
  CONSTRAINT reversal_names_its_award CHECK (
    entry_type <> 'reversal' OR reverses_entry_id IS NOT NULL
  ),
  CONSTRAINT withdrawal_names_its_request CHECK (
    entry_type <> 'withdrawal' OR withdrawal_id IS NOT NULL
  ),
  -- Only a reversal reverses something; only a withdrawal draws on a request.
  CONSTRAINT reverses_only_on_reversal CHECK (
    entry_type = 'reversal' OR reverses_entry_id IS NULL
  ),
  CONSTRAINT withdrawal_id_only_on_withdrawal CHECK (
    entry_type = 'withdrawal' OR withdrawal_id IS NULL
  )
);

-- An award can be reversed at most once.
CREATE UNIQUE INDEX ledger_one_reversal_per_award_idx
  ON referral.ledger_entries (reverses_entry_id)
  WHERE reverses_entry_id IS NOT NULL;

CREATE INDEX ledger_agent_idx ON referral.ledger_entries (agent_code, created_at DESC);

-- THE idempotency guarantee. A double-clicked Approve, or a listing re-approved
-- after an edit, cannot mint a second ₹400 — not because the service checks,
-- but because the database refuses the row.
CREATE UNIQUE INDEX ledger_one_award_per_listing_idx
  ON referral.ledger_entries (listing_id, listing_kind)
  WHERE entry_type = 'earn';

-- ---------------------------------------------------------------------------
-- Ledger guards
-- ---------------------------------------------------------------------------

-- Append-only, enforced. Reversing an award means appending a negative entry;
-- the record of what was paid and why has to survive, especially once real
-- money has moved against it.
CREATE OR REPLACE FUNCTION referral.reject_ledger_mutation()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION
    'referral.ledger_entries is append-only: append a reversal instead of %ing entry %',
    lower(TG_OP), COALESCE(OLD.id::text, '?');
END;
$$;

CREATE TRIGGER ledger_entries_append_only
  BEFORE UPDATE OR DELETE ON referral.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION referral.reject_ledger_mutation();

CREATE OR REPLACE FUNCTION referral.validate_ledger_entry()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  agent_row       referral.agents%ROWTYPE;
  config          referral.settings%ROWTYPE;
  original        referral.ledger_entries%ROWTYPE;
  request         referral.withdrawals%ROWTYPE;
  balance_before  BIGINT;
BEGIN
  -- FOR UPDATE serialises concurrent writes for this agent. Without it, two
  -- withdrawal requests submitted at the same instant both read the same
  -- balance, both pass the check below, and the agent is paid twice.
  SELECT * INTO agent_row
    FROM referral.agents
   WHERE code = NEW.agent_code
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'unknown referral code %', NEW.agent_code;
  END IF;

  SELECT * INTO config FROM referral.settings WHERE id;

  SELECT COALESCE(SUM(points), 0) INTO balance_before
    FROM referral.ledger_entries
   WHERE agent_code = NEW.agent_code;

  -- A removed agent is frozen in both directions: no new earnings, and no
  -- drawing the balance down. It is preserved for support to settle by hand.
  IF agent_row.is_removed THEN
    RAISE EXCEPTION 'agent % is removed', NEW.agent_code;
  END IF;

  IF NEW.entry_type = 'earn' THEN
    IF NOT agent_row.is_approved THEN
      RAISE EXCEPTION 'agent % is not approved and cannot earn', NEW.agent_code;
    END IF;
    -- Self-referral. The award constraint makes referred_user_id mandatory, so
    -- unlike the service-layer version of this rule there is no way to skip the
    -- comparison by leaving the field out.
    IF NEW.referred_user_id = agent_row.user_id THEN
      RAISE EXCEPTION 'agent % cannot earn on their own listing', NEW.agent_code;
    END IF;
    -- The award is the rate in settings, not whatever the caller passed.
    IF NEW.points <> config.points_per_approved_listing THEN
      RAISE EXCEPTION 'award must be % points, got %',
        config.points_per_approved_listing, NEW.points;
    END IF;

  ELSIF NEW.entry_type = 'reversal' THEN
    SELECT * INTO original
      FROM referral.ledger_entries
     WHERE id = NEW.reverses_entry_id;

    IF NOT FOUND OR original.entry_type <> 'earn' THEN
      RAISE EXCEPTION 'a reversal must point at an earn entry';
    END IF;
    IF original.agent_code <> NEW.agent_code THEN
      RAISE EXCEPTION 'cannot reverse agent %s entry against agent %',
        original.agent_code, NEW.agent_code;
    END IF;
    IF NEW.points <> -original.points THEN
      RAISE EXCEPTION 'reversal must be % points, got %', -original.points, NEW.points;
    END IF;

  ELSIF NEW.entry_type = 'withdrawal' THEN
    IF agent_row.is_redemption_blocked THEN
      RAISE EXCEPTION 'withdrawals are blocked on agent %', NEW.agent_code;
    END IF;
    IF config.is_redemption_paused_globally THEN
      RAISE EXCEPTION 'withdrawals are paused platform-wide';
    END IF;
    IF balance_before < config.withdrawal_threshold_points THEN
      RAISE EXCEPTION 'balance % is below the withdrawal threshold of %',
        balance_before, config.withdrawal_threshold_points;
    END IF;

    SELECT * INTO request
      FROM referral.withdrawals
     WHERE id = NEW.withdrawal_id;

    -- Without these two, a withdrawal entry could be booked against another
    -- agent's request, or for a different amount than the request approved.
    IF request.agent_code <> NEW.agent_code THEN
      RAISE EXCEPTION 'withdrawal request % belongs to agent %, not %',
        NEW.withdrawal_id, request.agent_code, NEW.agent_code;
    END IF;
    IF NEW.points <> -request.points THEN
      RAISE EXCEPTION 'withdrawal must be % points to match request %, got %',
        -request.points, NEW.withdrawal_id, NEW.points;
    END IF;
  END IF;

  IF balance_before + NEW.points < 0 THEN
    RAISE EXCEPTION 'entry would take agent % to a balance of % points',
      NEW.agent_code, balance_before + NEW.points;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER ledger_entries_validate
  BEFORE INSERT ON referral.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION referral.validate_ledger_entry();

-- Balances, so no caller hand-rolls the SUM and gets the sign wrong.
CREATE VIEW referral.agent_balances AS
SELECT
  a.code,
  a.agent_name,
  a.is_approved,
  a.is_removed,
  a.is_redemption_blocked,
  COALESCE(SUM(l.points), 0)::BIGINT                                   AS balance_points,
  COALESCE(SUM(l.points) FILTER (WHERE l.points > 0), 0)::BIGINT       AS lifetime_earned_points,
  COUNT(*) FILTER (WHERE l.entry_type = 'earn')                        AS approved_listings
FROM referral.agents a
LEFT JOIN referral.ledger_entries l ON l.agent_code = a.code
GROUP BY a.code;

COMMIT;
