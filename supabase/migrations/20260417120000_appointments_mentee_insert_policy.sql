begin;

-- Allow signed-in mentees to create rows that belong to their mentee_profiles record.
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'appointments_mentee_insert'
  ) then
    create policy appointments_mentee_insert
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

commit;
