begin;

-- 1) New mentee_profiles table
create table if not exists mentee_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references profiles(id) on delete cascade,
  bio text,
  pathway_origin text,
  pathway_destination text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_mentee_profiles_profile_id
  on mentee_profiles(profile_id);

alter table mentee_profiles enable row level security;

-- 2) Backfill mentee_profiles from existing profiles
insert into mentee_profiles (profile_id, bio, pathway_origin, pathway_destination)
select
  p.id,
  p.bio,
  p.pathway_origin,
  p.pathway_destination
from profiles p
on conflict (profile_id) do update set
  bio = coalesce(excluded.bio, mentee_profiles.bio),
  pathway_origin = coalesce(excluded.pathway_origin, mentee_profiles.pathway_origin),
  pathway_destination = coalesce(excluded.pathway_destination, mentee_profiles.pathway_destination),
  updated_at = now();

-- 3) Appointments: move relation from profiles-based mentee id to mentee_profiles.id
-- Keep old column for compatibility during rollout
alter table appointments
  add column if not exists mentee_journey_id uuid references mentee_profiles(id) on delete set null;

create index if not exists idx_appointments_mentee_journey_id
  on appointments(mentee_journey_id);

-- Backfill new fk from old appointments.mentee_profile_id (currently profiles.id)
update appointments a
set mentee_journey_id = mp.id
from mentee_profiles mp
where a.mentee_profile_id = mp.profile_id
  and a.mentee_journey_id is null;

-- 4) RLS for mentee_profiles ownership
do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='mentee_profiles' and policyname='mentee_profiles_owner_read'
  ) then
    create policy mentee_profiles_owner_read
      on mentee_profiles
      for select
      using (profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='mentee_profiles' and policyname='mentee_profiles_owner_insert'
  ) then
    create policy mentee_profiles_owner_insert
      on mentee_profiles
      for insert
      with check (profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='mentee_profiles' and policyname='mentee_profiles_owner_update'
  ) then
    create policy mentee_profiles_owner_update
      on mentee_profiles
      for update
      using (profile_id = auth.uid())
      with check (profile_id = auth.uid());
  end if;
end $$;

-- 5) appointments policies for new fk (keep old policy temporarily if needed)
do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='appointments' and policyname='appointments_owner_read_v2'
  ) then
    create policy appointments_owner_read_v2
      on appointments
      for select
      using (
        exists (
          select 1
          from mentee_profiles mp
          where mp.id = appointments.mentee_journey_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies where schemaname='public' and tablename='appointments' and policyname='appointments_owner_update_v2'
  ) then
    create policy appointments_owner_update_v2
      on appointments
      for update
      using (
        exists (
          select 1
          from mentee_profiles mp
          where mp.id = appointments.mentee_journey_id
            and mp.profile_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1
          from mentee_profiles mp
          where mp.id = appointments.mentee_journey_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

commit;
