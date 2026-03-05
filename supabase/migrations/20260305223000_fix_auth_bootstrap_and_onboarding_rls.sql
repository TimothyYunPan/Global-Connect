begin;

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

  if to_regclass('public.mentee_profiles') is not null then
    insert into public.mentee_profiles (profile_id, pathway_origin, pathway_destination, updated_at)
    values (
      new.id,
      nullif(metadata->>'pathway_origin', ''),
      nullif(metadata->>'pathway_destination', ''),
      now()
    )
    on conflict (profile_id) do update set
      pathway_origin = coalesce(excluded.pathway_origin, mentee_profiles.pathway_origin),
      pathway_destination = coalesce(excluded.pathway_destination, mentee_profiles.pathway_destination),
      updated_at = now();
  end if;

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
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_owner_insert'
  ) then
    create policy profiles_owner_insert
      on profiles
      for insert
      with check (id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentee_profiles' and policyname = 'mentee_profiles_owner_insert'
  ) then
    create policy mentee_profiles_owner_insert
      on mentee_profiles
      for insert
      with check (profile_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_milestones' and policyname = 'mentor_milestones_owner_delete'
  ) then
    create policy mentor_milestones_owner_delete
      on mentor_milestones
      for delete
      using (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_milestones.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'mentor_availability_slots' and policyname = 'mentor_availability_owner_delete'
  ) then
    create policy mentor_availability_owner_delete
      on mentor_availability_slots
      for delete
      using (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_availability_slots.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

commit;
