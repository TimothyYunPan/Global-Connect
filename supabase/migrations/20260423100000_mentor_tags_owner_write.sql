-- Allow mentors to manage tags on their own listings (server uses authenticated Supabase client).

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'mentor_tags' and policyname = 'mentor_tags_owner_all'
  ) then
    create policy mentor_tags_owner_all on mentor_tags
      for all
      using (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_tags.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      )
      with check (
        exists (
          select 1 from mentor_profiles mp
          where mp.id = mentor_tags.mentor_profile_id
            and mp.profile_id = auth.uid()
        )
      );
  end if;
end $$;
