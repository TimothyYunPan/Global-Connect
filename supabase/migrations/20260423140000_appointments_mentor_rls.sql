begin;

-- Mentors must be able to read (and later update) rows where they own the booked listing.

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'appointments' and policyname = 'appointments_mentor_select'
  ) then
    create policy appointments_mentor_select
      on appointments
      for select
      using (
        exists (
          select 1 from public.mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'appointments' and policyname = 'appointments_mentor_update'
  ) then
    create policy appointments_mentor_update
      on appointments
      for update
      using (
        exists (
          select 1 from public.mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1 from public.mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

commit;
