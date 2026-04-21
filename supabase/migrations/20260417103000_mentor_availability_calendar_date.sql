-- Per-calendar-date availability (rolling 2-week UI) vs legacy weekday-only rows.

alter table mentor_availability_slots
  add column if not exists calendar_date date;

alter table mentor_availability_slots
  drop constraint if exists mentor_availability_slots_day_check;

alter table mentor_availability_slots
  alter column day drop not null;

alter table mentor_availability_slots
  add constraint mentor_availability_slots_day_or_calendar check (
    (calendar_date is not null and day is null)
    or (
      calendar_date is null
      and day is not null
      and day in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')
    )
  );

alter table mentor_availability_slots
  drop constraint if exists mentor_availability_slots_mentor_profile_id_day_slot_index_key;

create unique index if not exists mentor_availability_slots_dated_unique
  on mentor_availability_slots (mentor_profile_id, calendar_date, slot_index)
  where calendar_date is not null;

create unique index if not exists mentor_availability_slots_weekly_unique
  on mentor_availability_slots (mentor_profile_id, day, slot_index)
  where calendar_date is null;
