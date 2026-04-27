begin;

create table if not exists public.mentor_availability_requests (
  id uuid primary key default gen_random_uuid(),
  mentor_profile_id uuid not null references public.mentor_profiles(id) on delete cascade,
  mentee_profile_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_mentor_availability_requests_mentor_created
  on public.mentor_availability_requests (mentor_profile_id, created_at desc);

alter table public.mentor_availability_requests enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'mentor_availability_requests'
      and policyname = 'mentor_availability_requests_insert_by_mentee'
  ) then
    create policy mentor_availability_requests_insert_by_mentee
      on public.mentor_availability_requests
      for insert
      with check (
        mentee_profile_id = auth.uid()
        and exists (
          select 1
          from public.mentee_profiles mj
          where mj.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'mentor_availability_requests'
      and policyname = 'mentor_availability_requests_select_by_mentor_owner'
  ) then
    create policy mentor_availability_requests_select_by_mentor_owner
      on public.mentor_availability_requests
      for select
      using (
        exists (
          select 1
          from public.mentor_profiles mp
          where mp.id = mentor_availability_requests.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

commit;
