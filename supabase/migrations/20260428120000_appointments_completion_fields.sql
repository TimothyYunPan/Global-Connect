alter table appointments
  add column if not exists completed_by text,
  add column if not exists thank_you_note text;

-- Drop the old constraint if it existed with only 'mentee'/'mentor'
alter table appointments
  drop constraint if exists appointments_completed_by_check;

-- Allow null (not yet confirmed by either), 'mentee', 'mentor', 'both'
alter table appointments
  add constraint appointments_completed_by_check
    check (completed_by is null or completed_by in ('mentee', 'mentor', 'both'));
