alter table if exists profiles
  add column if not exists email text,
  add column if not exists preferred_language text default 'en',
  add column if not exists pathway_origin text,
  add column if not exists pathway_destination text;

alter table if exists appointments
  add column if not exists mentee_profile_id uuid references profiles(id) on delete set null;

create index if not exists idx_appointments_mentee_profile_id
  on appointments(mentee_profile_id);

create unique index if not exists idx_profiles_email_unique
  on profiles(email)
  where email is not null;

create or replace function public.handle_auth_user_created_or_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  metadata jsonb;
  resolved_name text;
  resolved_avatar text;
begin
  metadata := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  resolved_name := coalesce(
    metadata->>'full_name',
    metadata->>'name',
    metadata->>'user_name',
    split_part(coalesce(new.email, ''), '@', 1),
    'User'
  );
  resolved_avatar := coalesce(
    metadata->>'avatar_url',
    metadata->>'picture',
    metadata->>'photo'
  );

  insert into public.profiles (id, email, full_name, avatar_url, role_type, updated_at)
  values (new.id, new.email, resolved_name, resolved_avatar, 'mentee', now())
  on conflict (id) do update set
    email = excluded.email,
    full_name = coalesce(excluded.full_name, profiles.full_name),
    avatar_url = coalesce(excluded.avatar_url, profiles.avatar_url),
    updated_at = now();

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_auth_user_created_or_updated();

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
after update of email, raw_user_meta_data on auth.users
for each row execute function public.handle_auth_user_created_or_updated();

do $$
begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_owner_update'
  ) then
    create policy profiles_owner_update
      on profiles
      for update
      using (id = auth.uid())
      with check (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_owner_insert'
  ) then
    create policy profiles_owner_insert
      on profiles
      for insert
      with check (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_owner_read'
  ) then
    create policy profiles_owner_read
      on profiles
      for select
      using (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_profiles' and policyname = 'mentor_profiles_owner_insert'
  ) then
    create policy mentor_profiles_owner_insert
      on mentor_profiles
      for insert
      with check (profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_profiles' and policyname = 'mentor_profiles_owner_update'
  ) then
    create policy mentor_profiles_owner_update
      on mentor_profiles
      for update
      using (profile_id = auth.uid())
      with check (profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_milestones' and policyname = 'mentor_milestones_owner_insert'
  ) then
    create policy mentor_milestones_owner_insert
      on mentor_milestones
      for insert
      with check (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_profile_id and mp.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_availability_slots' and policyname = 'mentor_availability_owner_insert'
  ) then
    create policy mentor_availability_owner_insert
      on mentor_availability_slots
      for insert
      with check (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_profile_id and mp.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'appointments' and policyname = 'appointments_owner_read'
  ) then
    create policy appointments_owner_read
      on appointments
      for select
      using (mentee_profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'appointments' and policyname = 'appointments_owner_update'
  ) then
    create policy appointments_owner_update
      on appointments
      for update
      using (mentee_profile_id = auth.uid())
      with check (mentee_profile_id = auth.uid());
  end if;
end $$;
