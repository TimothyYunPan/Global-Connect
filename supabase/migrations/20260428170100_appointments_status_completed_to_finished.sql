-- Migrate closed sessions from `completed` to `finished`.
-- Runs in its own migration so the enum value added previously is committed.
update appointments
set status = 'finished'::appointment_status
where status = 'completed'::appointment_status;
