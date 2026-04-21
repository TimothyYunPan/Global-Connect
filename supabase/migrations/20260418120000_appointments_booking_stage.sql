begin;

alter table appointments
  add column if not exists booking_stage text;

comment on column appointments.booking_stage is
  'Mentee intent: exploring | application | school_choice | post_admission | job_search';

commit;
