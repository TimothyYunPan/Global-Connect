create extension if not exists pgcrypto;

do $$
begin
  if not exists (select 1 from pg_type where typname = 'role_type') then
    create type role_type as enum ('mentee', 'mentor');
  end if;
  if not exists (select 1 from pg_type where typname = 'milestone_type') then
    create type milestone_type as enum ('origin', 'education', 'destination', 'career');
  end if;
  if not exists (select 1 from pg_type where typname = 'appointment_status') then
    create type appointment_status as enum ('pending', 'confirmed', 'completed', 'cancelled');
  end if;
  if not exists (select 1 from pg_type where typname = 'appointment_type') then
    create type appointment_type as enum ('sent', 'received');
  end if;
end $$;

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  full_name_zh text,
  avatar_url text,
  role_type role_type not null default 'mentee',
  linkedin_url text,
  bio text,
  bio_zh text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mentor_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  title text not null,
  title_zh text,
  company text not null,
  origin text not null,
  origin_flag text not null,
  destination text not null,
  destination_flag text not null,
  industry text not null,
  timezone text not null,
  rating numeric(2, 1) not null default 0,
  sessions_count integer not null default 0,
  is_active boolean not null default true,
  is_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mentor_milestones (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references mentor_profiles(id) on delete cascade,
  sort_order integer not null,
  type milestone_type not null,
  label text not null,
  flag text,
  year text,
  created_at timestamptz not null default now(),
  unique (mentor_profile_id, sort_order)
);

create table if not exists mentor_languages (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references mentor_profiles(id) on delete cascade,
  language text not null,
  unique (mentor_profile_id, language)
);

create table if not exists mentor_tags (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references mentor_profiles(id) on delete cascade,
  tag text not null,
  tag_zh text,
  unique (mentor_profile_id, tag)
);

create table if not exists mentor_availability_slots (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references mentor_profiles(id) on delete cascade,
  day text not null check (day in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')),
  slot_index integer not null check (slot_index >= 0 and slot_index <= 7),
  is_available boolean not null default false,
  unique (mentor_profile_id, day, slot_index)
);

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references mentor_profiles(id) on delete cascade,
  mentor_display_name text not null,
  mentor_display_name_zh text,
  date date not null,
  time_slot text not null,
  status appointment_status not null default 'pending',
  type appointment_type not null,
  message text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_mentor_profiles_origin on mentor_profiles(origin);
create index if not exists idx_mentor_profiles_destination on mentor_profiles(destination);
create index if not exists idx_mentor_profiles_industry on mentor_profiles(industry);
create index if not exists idx_mentor_availability_lookup on mentor_availability_slots(mentor_profile_id, day, slot_index);
create index if not exists idx_appointments_type_status on appointments(type, status);

alter table profiles enable row level security;
alter table mentor_profiles enable row level security;
alter table mentor_milestones enable row level security;
alter table mentor_languages enable row level security;
alter table mentor_tags enable row level security;
alter table mentor_availability_slots enable row level security;
alter table appointments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_public_read'
  ) then
    create policy profiles_public_read on profiles for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_profiles' and policyname = 'mentor_profiles_public_read'
  ) then
    create policy mentor_profiles_public_read on mentor_profiles for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_milestones' and policyname = 'mentor_milestones_public_read'
  ) then
    create policy mentor_milestones_public_read on mentor_milestones for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_languages' and policyname = 'mentor_languages_public_read'
  ) then
    create policy mentor_languages_public_read on mentor_languages for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_tags' and policyname = 'mentor_tags_public_read'
  ) then
    create policy mentor_tags_public_read on mentor_tags for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_availability_slots' and policyname = 'mentor_availability_slots_public_read'
  ) then
    create policy mentor_availability_slots_public_read on mentor_availability_slots for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'appointments' and policyname = 'appointments_public_read'
  ) then
    create policy appointments_public_read on appointments for select using (true);
  end if;
end $$;
