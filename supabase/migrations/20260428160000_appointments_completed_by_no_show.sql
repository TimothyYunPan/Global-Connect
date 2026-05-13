-- App PATCH action "no_show" writes completed_by = 'no_show'; constraint must allow it.
alter table appointments
  drop constraint if exists appointments_completed_by_check;

alter table appointments
  add constraint appointments_completed_by_check
    check (
      completed_by is null
      or completed_by in ('mentee', 'mentor', 'both', 'no_show')
    );
