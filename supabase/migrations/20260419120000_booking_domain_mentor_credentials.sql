begin;

alter table mentor_profiles
  add column if not exists identity_status text,
  add column if not exists credential_schools text,
  add column if not exists credential_companies text;

comment on column mentor_profiles.identity_status is
  'Optional: visa / work authorization context for mentees (free text).';
comment on column mentor_profiles.credential_schools is
  'Optional: schools admitted to or attended (study-track credibility).';
comment on column mentor_profiles.credential_companies is
  'Optional: companies with offers or employment (career-track credibility).';

alter table appointments
  add column if not exists booking_domain text not null default 'study';

update appointments
set booking_domain = 'career'
where booking_stage = 'job_search';

comment on column appointments.booking_domain is
  'Booking track: study (升學) or career (求職); pairs with booking_stage.';

commit;
