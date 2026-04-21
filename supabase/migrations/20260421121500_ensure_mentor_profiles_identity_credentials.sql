-- Repair / ensure columns when an older migration did not apply (e.g. transaction rollback).
-- Safe to run multiple times.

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

commit;
