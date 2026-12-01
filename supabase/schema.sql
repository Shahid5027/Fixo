-- Fixo Marketplace Production Schema for Supabase (PostgreSQL)
-- Run this in Supabase SQL Editor.

-- 1. Atomic state snapshot table used for multi-device synchronization
create table if not exists public.fixo_demo_state (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. Users & Password Reset Tokens
create table if not exists public.users (
  id text primary key,
  email text unique not null,
  password_hash text not null default '',
  name text not null,
  phone text not null,
  role text not null check (role in ('customer', 'vendor', 'admin')),
  reset_token_hash text,
  reset_token_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_users_role on public.users(role);

-- 3. Customer Profiles & Saved Addresses
create table if not exists public.customer_profiles (
  user_id text primary key references public.users(id) on delete cascade,
  default_area text not null,
  default_address text not null,
  lat double precision not null,
  lng double precision not null
);

create table if not exists public.customer_saved_addresses (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  label text not null,
  area_name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  source text not null check (source in ('GPS', 'MAP_PIN', 'MANUAL')),
  is_default boolean not null default false
);

-- 4. Vendor Profiles, Categories & Shop Locations
create table if not exists public.vendor_profiles (
  id text primary key,
  user_id text unique not null references public.users(id) on delete cascade,
  full_name text not null,
  phone text not null,
  shop_name text not null,
  shop_photo_url text,
  years_experience integer not null default 0,
  is_online boolean not null default true,
  is_suspended boolean not null default false,
  max_active_jobs integer not null default 3,
  approval_status text not null default 'PENDING' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED')),
  identity_verification_status text not null default 'SUBMITTED',
  created_at timestamptz not null default now()
);

create index if not exists idx_vendor_profiles_status on public.vendor_profiles(approval_status, is_online, is_suspended);

create table if not exists public.vendor_categories (
  vendor_id text not null references public.vendor_profiles(id) on delete cascade,
  category_id text not null,
  primary key (vendor_id, category_id)
);

create index if not exists idx_vendor_categories_cat on public.vendor_categories(category_id);

create table if not exists public.vendor_locations (
  vendor_id text primary key references public.vendor_profiles(id) on delete cascade,
  area_name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

-- 5. Service Requests, Attachments, Allocations & Cancellations
create table if not exists public.service_requests (
  id text primary key,
  customer_id text not null references public.users(id) on delete cascade,
  title text not null,
  description text not null,
  category text not null,
  ai_detected_category text not null,
  status text not null,
  allocation_mode text not null default 'PRIORITY_WINDOW',
  current_priority_rank integer,
  area_name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  accepted_vendor_id text references public.vendor_profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_requests_customer on public.service_requests(customer_id, created_at desc);
create index if not exists idx_service_requests_vendor on public.service_requests(accepted_vendor_id, status);

create table if not exists public.request_attachments (
  id text primary key,
  request_id text not null references public.service_requests(id) on delete cascade,
  name text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  kind text not null check (kind in ('image', 'video')),
  url text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.vendor_allocations (
  id text primary key,
  request_id text not null references public.service_requests(id) on delete cascade,
  vendor_id text not null references public.vendor_profiles(id) on delete cascade,
  rank integer not null,
  distance_km double precision not null,
  status text not null,
  notified_at timestamptz not null default now(),
  window_starts_at timestamptz,
  window_ends_at timestamptz,
  responded_at timestamptz
);

create index if not exists idx_vendor_allocations_req on public.vendor_allocations(request_id, rank);

create table if not exists public.order_cancellations (
  request_id text primary key references public.service_requests(id) on delete cascade,
  cancelled_by_role text not null,
  cancelled_by_name text not null,
  reason text,
  previous_status text not null,
  cancelled_at timestamptz not null default now()
);

-- 6. Consultations, WebRTC Signaling & Chat Messages
create table if not exists public.consultations (
  id text primary key,
  request_id text unique not null references public.service_requests(id) on delete cascade,
  call_state text not null,
  initiator_role text not null,
  outcome text,
  requested_at timestamptz not null default now(),
  ended_at timestamptz
);

create table if not exists public.webrtc_signals (
  id text primary key,
  request_id text not null references public.service_requests(id) on delete cascade,
  seq integer not null,
  sender_role text not null,
  type text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.consultation_messages (
  id text primary key,
  request_id text not null references public.service_requests(id) on delete cascade,
  sender_role text not null,
  sender_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

-- 7. Quotations, Negotiation Offers, Reviews, Notifications & Activity Logs
create table if not exists public.repair_quotations (
  id text primary key,
  request_id text unique not null references public.service_requests(id) on delete cascade,
  vendor_id text not null references public.vendor_profiles(id),
  labour_charges_inr integer not null default 0,
  material_charges_inr integer not null default 0,
  additional_charges_inr integer not null default 0,
  amount_inr integer not null,
  breakdown_notes text not null,
  valid_until timestamptz not null,
  status text not null,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create table if not exists public.negotiation_offers (
  id text primary key,
  request_id text not null references public.service_requests(id) on delete cascade,
  round integer not null,
  offered_by text not null,
  action text not null,
  total_amount_inr integer not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.service_reviews (
  id text primary key,
  request_id text unique not null references public.service_requests(id) on delete cascade,
  customer_id text not null references public.users(id),
  vendor_id text not null references public.vendor_profiles(id),
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  title text not null,
  message text not null,
  request_id text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id text primary key,
  request_id text references public.service_requests(id) on delete cascade,
  actor_role text not null,
  actor_name text not null,
  event_type text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- 8. Row Level Security enabled across all tables
alter table public.fixo_demo_state enable row level security;
alter table public.users enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.customer_saved_addresses enable row level security;
alter table public.vendor_profiles enable row level security;
alter table public.vendor_categories enable row level security;
alter table public.vendor_locations enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_attachments enable row level security;
alter table public.vendor_allocations enable row level security;
alter table public.order_cancellations enable row level security;
alter table public.consultations enable row level security;
alter table public.webrtc_signals enable row level security;
alter table public.consultation_messages enable row level security;
alter table public.repair_quotations enable row level security;
alter table public.negotiation_offers enable row level security;
alter table public.service_reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;
