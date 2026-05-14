-- One-shot message from mentor or mentee during the session window (see lib/appointment-time.ts).
alter table public.appointments
  add column if not exists pre_session_note_mentor text,
  add column if not exists pre_session_note_mentor_at timestamptz,
  add column if not exists pre_session_note_mentee text,
  add column if not exists pre_session_note_mentee_at timestamptz;

comment on column public.appointments.pre_session_note_mentor is 'Optional one-shot message from mentor during the pre-session window.';
comment on column public.appointments.pre_session_note_mentee is 'Optional one-shot message from mentee during the pre-session window.';
