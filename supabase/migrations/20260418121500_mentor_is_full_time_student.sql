alter table mentor_profiles
  add column if not exists is_full_time_student boolean not null default false;

comment on column mentor_profiles.is_full_time_student is
  'When true, headline is derived from education rows in onboarding instead of employer title/company.';
