begin;

-- Support authenticated mentee inserts for booking creation.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'appointments_owner_insert_v3'
  ) then
    create policy appointments_owner_insert_v3
      on appointments
      for insert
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

-- Allow mentors to read appointments for their own mentor profile inbox.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'appointments_mentor_read_v1'
  ) then
    create policy appointments_mentor_read_v1
      on appointments
      for select
      using (
        exists (
          select 1
          from mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

-- Allow mentors to confirm/cancel requests on their own mentor profile.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'appointments_mentor_update_v1'
  ) then
    create policy appointments_mentor_update_v1
      on appointments
      for update
      using (
        exists (
          select 1
          from mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1
          from mentor_profiles mp
          where mp.id = appointments.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;

commit;
