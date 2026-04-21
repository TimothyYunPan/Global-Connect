-- Milestone timeline: month-level start/end for sorting and pathway display.

alter table mentor_milestones
  add column if not exists start_month text,
  add column if not exists end_month text;

comment on column mentor_milestones.year is 'Legacy hint; prefer start_month for new data.';

-- Backfill from legacy `year` (four-digit year -> YYYY-01; already YYYY-MM -> copy).
update mentor_milestones
set start_month = case
  when year ~ '^\d{4}-\d{2}$' then year
  when year ~ '^\d{4}$' then year || '-01'
  else null
end
where start_month is null;
