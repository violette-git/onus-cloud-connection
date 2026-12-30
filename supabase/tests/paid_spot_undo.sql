-- Undo of 20261230200000_onus_paid_spot.sql. Put the website from before it back first. It deletes what was booked in the spot.
drop function if exists public.paid_spot_now(), public.admin_paid_spots(), public.admin_paid_spot_save(jsonb), public.admin_paid_spot_delete(uuid);
drop table if exists public.paid_spots;
delete from public.feature_flags where key in ('paid_spot', 'paid_spot_app');
