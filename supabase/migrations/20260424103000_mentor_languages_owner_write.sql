-- Allow mentors to manage languages on their own listings (authenticated API).

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mentor_languages' and policyname = 'mentor_languages_owner_all'
  ) then
    create policy mentor_languages_owner_all on mentor_languages
      for all
      using (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_languages.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_languages.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;
