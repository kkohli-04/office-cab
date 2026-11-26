-- Bloop Commute · initial schema (PostgreSQL 13+; uses built-in gen_random_uuid()).
-- Money is stored in paise (integer). Service dates are IST calendar dates; times of day are minutes after midnight IST.
-- Enumerations are TEXT + CHECK so values can be added with a plain ALTER in later migrations.

-- ============================== identity & auth ==============================
CREATE TABLE users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone              varchar(10) NOT NULL,
  name               varchar(40),
  email              varchar(254),
  role               text NOT NULL DEFAULT 'rider',
  status             text NOT NULL DEFAULT 'active',
  terms_accepted_at  timestamptz,
  suspended_reason   text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  CONSTRAINT users_phone_format CHECK (phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT users_name_len CHECK (name IS NULL OR char_length(btrim(name)) BETWEEN 2 AND 40),
  CONSTRAINT users_email_format CHECK (email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT users_role CHECK (role IN ('rider', 'ops', 'admin')),
  CONSTRAINT users_status CHECK (status IN ('active', 'suspended', 'deleted')),
  CONSTRAINT users_deleted_consistent CHECK ((status = 'deleted') = (deleted_at IS NOT NULL))
);
-- A phone number belongs to one live account; a deleted account frees its number.
CREATE UNIQUE INDEX users_phone_live_uq ON users (phone) WHERE status <> 'deleted';

CREATE TABLE user_preferences (
  user_id              uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  notify_reminder      boolean NOT NULL DEFAULT true,
  notify_weekly        boolean NOT NULL DEFAULT true,
  notify_offers        boolean NOT NULL DEFAULT false,
  push_permission      text NOT NULL DEFAULT 'unknown',
  location_permission  text NOT NULL DEFAULT 'unknown',
  auto_renew           boolean NOT NULL DEFAULT true,
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prefs_push CHECK (push_permission IN ('unknown', 'granted', 'denied', 'skipped')),
  CONSTRAINT prefs_loc CHECK (location_permission IN ('unknown', 'granted', 'denied', 'skipped'))
);

CREATE TABLE emergency_contacts (
  user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  name        varchar(40) NOT NULL,
  phone       varchar(10) NOT NULL,
  relation    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ec_name_len CHECK (char_length(btrim(name)) >= 2),
  CONSTRAINT ec_phone_format CHECK (phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT ec_relation CHECK (relation IS NULL OR relation IN ('Parent', 'Partner', 'Sibling', 'Friend', 'Other'))
);

CREATE TABLE otp_challenges (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone        varchar(10) NOT NULL,
  purpose      text NOT NULL,
  user_id      uuid REFERENCES users(id) ON DELETE CASCADE,
  code_hash    char(64) NOT NULL,
  attempts     smallint NOT NULL DEFAULT 0,
  expires_at   timestamptz NOT NULL,
  consumed_at  timestamptz,
  created_ip   inet,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT otp_phone_format CHECK (phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT otp_purpose CHECK (purpose IN ('login', 'change_phone')),
  CONSTRAINT otp_attempts CHECK (attempts BETWEEN 0 AND 3),
  CONSTRAINT otp_change_needs_user CHECK (purpose <> 'change_phone' OR user_id IS NOT NULL)
);
CREATE INDEX otp_phone_recent_idx ON otp_challenges (phone, created_at DESC);

CREATE TABLE phone_lockouts (
  phone         varchar(10) PRIMARY KEY,
  locked_until  timestamptz NOT NULL,
  reason        text NOT NULL DEFAULT 'otp_attempts',
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    char(64) NOT NULL UNIQUE,
  user_agent    text,
  ip            inet,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  revoked_at    timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id) WHERE revoked_at IS NULL;

-- ============================== places & service area ==============================
CREATE TABLE service_zones (
  id          serial PRIMARY KEY,
  name        text NOT NULL UNIQUE,
  city        text NOT NULL,
  center_lat  numeric(9,6) NOT NULL,
  center_lng  numeric(9,6) NOT NULL,
  radius_km   numeric(5,2) NOT NULL,
  status      text NOT NULL DEFAULT 'live',
  launched_at timestamptz,
  CONSTRAINT zone_status CHECK (status IN ('live', 'waitlist')),
  CONSTRAINT zone_radius CHECK (radius_km > 0),
  CONSTRAINT zone_lat CHECK (center_lat BETWEEN -90 AND 90),
  CONSTRAINT zone_lng CHECK (center_lng BETWEEN -180 AND 180)
);

-- Searchable address catalogue (V1 uses a curated Bengaluru list; a maps provider can fill it later).
CREATE TABLE catalog_places (
  id      text PRIMARY KEY,
  name    text NOT NULL,
  address text NOT NULL,
  lat     numeric(9,6) NOT NULL,
  lng     numeric(9,6) NOT NULL,
  kind    text NOT NULL,
  CONSTRAINT cp_kind CHECK (kind IN ('home', 'office'))
);
CREATE INDEX catalog_places_name_idx ON catalog_places (lower(name) text_pattern_ops);

CREATE TABLE user_places (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind              text NOT NULL,
  name              varchar(80) NOT NULL,
  address           varchar(200) NOT NULL,
  lat               numeric(9,6) NOT NULL,
  lng               numeric(9,6) NOT NULL,
  catalog_place_id  text REFERENCES catalog_places(id) ON DELETE SET NULL,
  zone_id           integer REFERENCES service_zones(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT up_kind CHECK (kind IN ('home', 'work')),
  CONSTRAINT up_lat CHECK (lat BETWEEN -90 AND 90),
  CONSTRAINT up_lng CHECK (lng BETWEEN -180 AND 180),
  CONSTRAINT up_one_per_kind UNIQUE (user_id, kind)
);

CREATE TABLE waitlist_entries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  phone       varchar(10) NOT NULL,
  area        varchar(80) NOT NULL,
  city        varchar(40) NOT NULL DEFAULT 'Bengaluru',
  created_at  timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz,
  CONSTRAINT wl_phone_format CHECK (phone ~ '^[6-9][0-9]{9}$')
);
CREATE UNIQUE INDEX waitlist_once_uq ON waitlist_entries (phone, lower(area), lower(city));

-- ============================== fleet ==============================
CREATE TABLE vehicles (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type        text NOT NULL,
  model       varchar(60) NOT NULL,
  color       varchar(30) NOT NULL,
  plate       varchar(16) NOT NULL UNIQUE,
  seats       smallint NOT NULL,
  status      text NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT veh_type CHECK (type IN ('cab', 'auto')),
  CONSTRAINT veh_status CHECK (status IN ('active', 'spare', 'maintenance', 'retired')),
  CONSTRAINT veh_seats CHECK (seats BETWEEN 1 AND 8)
);

CREATE TABLE drivers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        varchar(40) NOT NULL,
  phone       varchar(10) NOT NULL UNIQUE,
  rating      numeric(3,2) NOT NULL DEFAULT 5.00,
  status      text NOT NULL DEFAULT 'active',
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT drv_phone_format CHECK (phone ~ '^[6-9][0-9]{9}$'),
  CONSTRAINT drv_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT drv_status CHECK (status IN ('active', 'off', 'inactive'))
);

-- ============================== money ==============================
CREATE TABLE payment_methods (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            text NOT NULL,
  label           varchar(60) NOT NULL,
  provider_token  text,
  is_default      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pm_type CHECK (type IN ('upi', 'card'))
);
CREATE UNIQUE INDEX payment_methods_one_default_uq ON payment_methods (user_id) WHERE is_default;

-- ============================== plans & rides ==============================
CREATE TABLE subscriptions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code              varchar(12) NOT NULL UNIQUE,
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status            text NOT NULL DEFAULT 'pending_payment',
  mode              text NOT NULL,
  pattern           text NOT NULL,
  min_days          smallint,
  plan_length       text NOT NULL,
  from_place_id     uuid REFERENCES user_places(id) ON DELETE SET NULL,
  to_place_id       uuid REFERENCES user_places(id) ON DELETE SET NULL,
  from_snapshot     jsonb NOT NULL,
  to_snapshot       jsonb NOT NULL,
  distance_km       smallint NOT NULL,
  per_ride_paise    integer NOT NULL,
  rides_total       smallint NOT NULL,
  gross_paise       integer NOT NULL,
  discount_paise    integer NOT NULL DEFAULT 0,
  total_paise       integer NOT NULL,
  start_date        date NOT NULL,
  end_date          date NOT NULL,
  auto_renew        boolean NOT NULL DEFAULT true,
  renewed_from_id   uuid REFERENCES subscriptions(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  activated_at      timestamptz,
  cancelled_at      timestamptz,
  ended_at          timestamptz,
  CONSTRAINT sub_status CHECK (status IN ('pending_payment', 'active', 'cancelled', 'ended', 'expired')),
  CONSTRAINT sub_mode CHECK (mode IN ('cab', 'auto')),
  CONSTRAINT sub_pattern CHECK (pattern IN ('daily', 'hybrid')),
  CONSTRAINT sub_min_days CHECK ((pattern = 'hybrid' AND min_days BETWEEN 2 AND 4) OR (pattern = 'daily' AND min_days IS NULL)),
  CONSTRAINT sub_length CHECK (plan_length IN ('week', 'month')),
  CONSTRAINT sub_hybrid_weekly CHECK (pattern = 'daily' OR plan_length = 'week'),
  CONSTRAINT sub_amounts CHECK (per_ride_paise > 0 AND gross_paise >= total_paise AND total_paise > 0 AND discount_paise >= 0),
  CONSTRAINT sub_rides CHECK (rides_total > 0),
  CONSTRAINT sub_dates CHECK (end_date > start_date),
  CONSTRAINT sub_distance CHECK (distance_km BETWEEN 1 AND 80)
);
-- At most one plan that is live or waiting for payment per rider.
CREATE UNIQUE INDEX subscriptions_one_open_uq ON subscriptions (user_id) WHERE status IN ('pending_payment', 'active');
CREATE INDEX subscriptions_renewal_idx ON subscriptions (end_date) WHERE status = 'active' AND auto_renew;

-- The weekly template: which days get a ride each way, and at what time.
CREATE TABLE subscription_slots (
  subscription_id  uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  weekday          smallint NOT NULL,
  direction        text NOT NULL,
  time_min         smallint NOT NULL,
  effective_from   date NOT NULL,
  PRIMARY KEY (subscription_id, weekday, direction, effective_from),
  CONSTRAINT slot_weekday CHECK (weekday BETWEEN 1 AND 6),
  CONSTRAINT slot_direction CHECK (direction IN ('am', 'pm')),
  CONSTRAINT slot_time_am CHECK (direction <> 'am' OR time_min BETWEEN 300 AND 720),
  CONSTRAINT slot_time_pm CHECK (direction <> 'pm' OR time_min BETWEEN 840 AND 1425)
);

CREATE TABLE hybrid_week_picks (
  subscription_id  uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  week_start       date NOT NULL,
  weekdays         smallint[] NOT NULL,
  charged_payment_id uuid,
  created_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subscription_id, week_start),
  CONSTRAINT hwp_monday CHECK (extract(isodow FROM week_start) = 1),
  CONSTRAINT hwp_days CHECK (cardinality(weekdays) BETWEEN 1 AND 6 AND weekdays <@ ARRAY[1,2,3,4,5,6]::smallint[])
);

CREATE TABLE holidays (
  holiday_date  date NOT NULL,
  city          text NOT NULL DEFAULT 'Bengaluru',
  name          text NOT NULL,
  PRIMARY KEY (holiday_date, city)
);

CREATE TABLE rides (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id    uuid NOT NULL REFERENCES subscriptions(id) ON DELETE RESTRICT,
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  service_date       date NOT NULL,
  direction          text NOT NULL,
  origin             text NOT NULL DEFAULT 'plan',
  target_min         smallint NOT NULL,
  pickup_at          timestamptz NOT NULL,
  status             text NOT NULL DEFAULT 'scheduled',
  shift_min          smallint NOT NULL DEFAULT 0,
  driver_id          uuid REFERENCES drivers(id),
  vehicle_id         uuid REFERENCES vehicles(id),
  start_pin          char(4) NOT NULL,
  end_pin            char(4) NOT NULL,
  price_paise        integer NOT NULL,
  skip_refund        text,
  assigned_at        timestamptz,
  arrived_at         timestamptz,
  started_at         timestamptz,
  completed_at       timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  version            integer NOT NULL DEFAULT 1,
  CONSTRAINT ride_direction CHECK (direction IN ('am', 'pm')),
  CONSTRAINT ride_origin CHECK (origin IN ('plan', 'extra', 'hybrid_pick')),
  CONSTRAINT ride_status CHECK (status IN ('scheduled', 'assigned', 'on_the_way', 'arrived', 'in_progress', 'completed', 'skipped', 'failed', 'no_show', 'holiday', 'cancelled')),
  CONSTRAINT ride_shift CHECK (shift_min BETWEEN -120 AND 60),
  CONSTRAINT ride_skip_refund CHECK (skip_refund IS NULL OR skip_refund IN ('cash', 'wallet')),
  CONSTRAINT ride_pin CHECK (start_pin ~ '^[0-9]{4}$' AND end_pin ~ '^[0-9]{4}$'),
  CONSTRAINT ride_weekday CHECK (extract(isodow FROM service_date) BETWEEN 1 AND 6),
  CONSTRAINT ride_price CHECK (price_paise > 0),
  CONSTRAINT ride_driver_when_assigned CHECK (status NOT IN ('assigned', 'on_the_way', 'arrived', 'in_progress', 'completed') OR driver_id IS NOT NULL),
  CONSTRAINT ride_one_per_leg UNIQUE (subscription_id, service_date, direction)
);
CREATE INDEX rides_user_date_idx ON rides (user_id, service_date);
CREATE INDEX rides_dispatch_idx ON rides (service_date, status) WHERE status IN ('scheduled', 'assigned', 'on_the_way', 'arrived', 'in_progress');
CREATE INDEX rides_driver_idx ON rides (driver_id, pickup_at) WHERE driver_id IS NOT NULL;

CREATE TABLE payments (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_no           varchar(16) NOT NULL UNIQUE,
  user_id              uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subscription_id      uuid REFERENCES subscriptions(id) ON DELETE RESTRICT,
  ride_id              uuid REFERENCES rides(id) ON DELETE RESTRICT,
  purpose              text NOT NULL,
  description          varchar(120) NOT NULL,
  amount_paise         integer NOT NULL,
  wallet_paise         integer NOT NULL DEFAULT 0,
  method_type          text,
  provider             text NOT NULL,
  provider_order_id    text UNIQUE,
  provider_payment_id  text UNIQUE,
  status               text NOT NULL DEFAULT 'created',
  failure_reason       text,
  idempotency_key      varchar(64),
  meta                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at           timestamptz NOT NULL DEFAULT now(),
  paid_at              timestamptz,
  CONSTRAINT pay_purpose CHECK (purpose IN ('plan', 'renewal', 'extra_ride', 'hybrid_week')),
  CONSTRAINT pay_status CHECK (status IN ('created', 'paid', 'failed', 'refunded')),
  CONSTRAINT pay_amounts CHECK (amount_paise >= 0 AND wallet_paise >= 0 AND amount_paise + wallet_paise > 0),
  CONSTRAINT pay_provider CHECK (provider IN ('razorpay', 'dev', 'wallet')),
  CONSTRAINT pay_method CHECK (method_type IS NULL OR method_type IN ('upi', 'card', 'wallet')),
  CONSTRAINT pay_paid_at CHECK ((status = 'paid') <= (paid_at IS NOT NULL))
);
CREATE UNIQUE INDEX payments_idem_uq ON payments (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX payments_user_idx ON payments (user_id, created_at DESC);

CREATE TABLE refunds (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  ride_id            uuid NOT NULL UNIQUE REFERENCES rides(id) ON DELETE RESTRICT,
  payment_id         uuid REFERENCES payments(id) ON DELETE RESTRICT,
  reason             text NOT NULL,
  amount_paise       integer NOT NULL,
  counts_to_limit    boolean NOT NULL DEFAULT true,
  status             text NOT NULL DEFAULT 'pending',
  provider_refund_id text UNIQUE,
  created_at         timestamptz NOT NULL DEFAULT now(),
  processed_at       timestamptz,
  CONSTRAINT refund_reason CHECK (reason IN ('skip', 'no_car', 'goodwill')),
  CONSTRAINT refund_status CHECK (status IN ('pending', 'processed', 'failed')),
  CONSTRAINT refund_amount CHECK (amount_paise > 0)
);
CREATE INDEX refunds_user_month_idx ON refunds (user_id, created_at) WHERE counts_to_limit;

-- Append-only ledger; balance = latest balance_after_paise (also equals SUM(amount_paise)).
CREATE TABLE wallet_transactions (
  id                   bigserial PRIMARY KEY,
  user_id              uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount_paise         integer NOT NULL,
  balance_after_paise  integer NOT NULL,
  kind                 text NOT NULL,
  description          varchar(120) NOT NULL,
  ride_id              uuid REFERENCES rides(id) ON DELETE RESTRICT,
  payment_id           uuid REFERENCES payments(id) ON DELETE RESTRICT,
  subscription_id      uuid REFERENCES subscriptions(id) ON DELETE RESTRICT,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wt_nonzero CHECK (amount_paise <> 0),
  CONSTRAINT wt_balance CHECK (balance_after_paise >= 0),
  CONSTRAINT wt_kind CHECK (kind IN ('skip_credit', 'holiday_credit', 'cancel_credit', 'unskip_debit', 'payment_debit', 'payment_reversal', 'adjustment'))
);
CREATE INDEX wallet_user_idx ON wallet_transactions (user_id, id DESC);
-- Double credits are prevented by locking the ride row and checking its status before posting.
CREATE INDEX wallet_ride_idx ON wallet_transactions (ride_id) WHERE ride_id IS NOT NULL;

-- ============================== support & safety ==============================
CREATE TABLE support_tickets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_no    varchar(12) NOT NULL UNIQUE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ride_id      uuid REFERENCES rides(id) ON DELETE SET NULL,
  type         text NOT NULL,
  description  varchar(600) NOT NULL,
  status       text NOT NULL DEFAULT 'open',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz,
  CONSTRAINT st_type CHECK (type IN ('Driver was late', 'Driver didn''t come', 'Driver behaviour', 'Car condition', 'Charged wrongly', 'Lost an item', 'App problem', 'Something else')),
  CONSTRAINT st_desc CHECK (char_length(btrim(description)) >= 10),
  CONSTRAINT st_status CHECK (status IN ('open', 'in_progress', 'resolved'))
);
CREATE INDEX support_tickets_user_idx ON support_tickets (user_id, created_at DESC);
CREATE INDEX support_tickets_queue_idx ON support_tickets (status, created_at) WHERE status <> 'resolved';

CREATE TABLE messages (
  id              bigserial PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel         text NOT NULL,
  ride_id         uuid REFERENCES rides(id) ON DELETE CASCADE,
  sender          text NOT NULL,
  sender_user_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  body            varchar(300) NOT NULL,
  client_msg_id   varchar(40),
  created_at      timestamptz NOT NULL DEFAULT now(),
  read_at         timestamptz,
  CONSTRAINT msg_channel CHECK (channel IN ('support', 'driver')),
  CONSTRAINT msg_sender CHECK (sender IN ('rider', 'agent', 'driver', 'system')),
  CONSTRAINT msg_driver_ride CHECK (channel <> 'driver' OR ride_id IS NOT NULL),
  CONSTRAINT msg_body CHECK (char_length(btrim(body)) >= 1)
);
CREATE INDEX messages_thread_idx ON messages (user_id, channel, id);
CREATE UNIQUE INDEX messages_client_uq ON messages (user_id, client_msg_id) WHERE client_msg_id IS NOT NULL;

CREATE TABLE sos_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ride_id           uuid REFERENCES rides(id) ON DELETE SET NULL,
  lat               numeric(9,6),
  lng               numeric(9,6),
  contact_notified  boolean NOT NULL DEFAULT false,
  status            text NOT NULL DEFAULT 'open',
  created_at        timestamptz NOT NULL DEFAULT now(),
  resolved_at       timestamptz,
  resolved_by       uuid REFERENCES users(id),
  CONSTRAINT sos_status CHECK (status IN ('open', 'resolved'))
);
CREATE INDEX sos_open_idx ON sos_events (created_at) WHERE status = 'open';

CREATE TABLE trip_shares (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id     uuid NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token       varchar(32) NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ============================== messaging outbox & idempotency ==============================
CREATE TABLE notifications (
  id          bigserial PRIMARY KEY,
  user_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  phone       varchar(10),
  type        text NOT NULL,
  channel     text NOT NULL,
  critical    boolean NOT NULL DEFAULT false,
  title       varchar(80) NOT NULL,
  body        varchar(320) NOT NULL,
  status      text NOT NULL DEFAULT 'queued',
  attempts    smallint NOT NULL DEFAULT 0,
  last_error  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  sent_at     timestamptz,
  CONSTRAINT notif_channel CHECK (channel IN ('push', 'sms')),
  CONSTRAINT notif_status CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'skipped')),
  CONSTRAINT notif_target CHECK (user_id IS NOT NULL OR phone IS NOT NULL)
);
CREATE INDEX notifications_queue_idx ON notifications (created_at) WHERE status = 'queued';
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE idempotency_keys (
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key          varchar(64) NOT NULL,
  route        text NOT NULL,
  status_code  smallint NOT NULL,
  response     jsonb NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- updated_at maintenance
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER prefs_touch BEFORE UPDATE ON user_preferences FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER ec_touch BEFORE UPDATE ON emergency_contacts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER up_touch BEFORE UPDATE ON user_places FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER rides_touch BEFORE UPDATE ON rides FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER st_touch BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
