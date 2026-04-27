-- Expand slot_index constraint from 0-7 (8 slots) to 0-23 (24-hour grid)
alter table mentor_availability_slots
  drop constraint if exists mentor_availability_slots_slot_index_check;

alter table mentor_availability_slots
  add constraint mentor_availability_slots_slot_index_check
  check (slot_index >= 0 and slot_index <= 23);
