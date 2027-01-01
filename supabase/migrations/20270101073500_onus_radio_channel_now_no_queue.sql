-- As applied Jan 1 2027, 07:35 UTC (radio_channel_now_no_queue).
-- radio_channel_now: when songs are already lined up and another channel is being planned, answer now instead of waiting in line.
do $do$
declare d text := pg_get_functiondef('public.radio_channel_now(text)'::regprocedure);
  a text := E'      perform pg_advisory_xact_lock(hashtextextended(\'onus:radio:schedule\', 0));\n      perform public.radio_extend_channel(v_ch, v_now);\n';
  b text := E'      -- Songs are still lined up: do not wait behind another channel, the next call plans this one.\n      if v_items > 0 then\n        if pg_try_advisory_xact_lock(hashtextextended(\'onus:radio:schedule\', 0)) then\n          perform public.radio_extend_channel(v_ch, v_now);\n        end if;\n      else\n        perform pg_advisory_xact_lock(hashtextextended(\'onus:radio:schedule\', 0));\n        perform public.radio_extend_channel(v_ch, v_now);\n      end if;\n';
begin
  if position(a in d) = 0 then raise exception 'radio_channel_now is not the version expected'; end if;
  execute replace(d, a, b);
end $do$;
