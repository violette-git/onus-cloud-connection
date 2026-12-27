-- Takes 20261227060000_onus_shoutouts.sql back out. Every dedication and voice message is deleted (the files in storage are not).
do $$
declare v_def text; r record;
begin
  for r in select * from (values
    ('public.radio_extend_channel(text, timestamptz)', '
    continue when public.radio_shout_next(p_channel, v_end);', ''),
    ('public.radio_channel_now(text)', ',
      ''shout'', case when i.shout_id is not null then public.radio_shout_json(i.shout_id) end', ''),
    ('public.radio_channel_now(text)', 'as line, p.host_id, p.shout_id,', 'as line, p.host_id,')) x(fn, was, now) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.was in v_def) > 0 then execute replace(v_def, r.was, r.now); end if;
  end loop;
end $$;
drop function if exists public.radio_shout_next(text, timestamptz), public.radio_shout_json(uuid), public.radio_dedicate(uuid, text, text), public.radio_call_add(uuid, text, text, text, int, int, bigint, text), public.radio_shout_may(uuid), public.radio_shout_check(uuid),
  public.radio_shout_tell(uuid), public.radio_shouts_mine(), public.radio_shouts_waiting(), public.radio_shout_decide(uuid, boolean), public.radio_shout_report(uuid), public.radio_shout_drop(uuid), public.radio_call_heard_by(text), public.radio_calls_done();
alter table public.radio_plays drop column if exists shout_id;
drop table if exists public.radio_shouts;
delete from public.radio_host_lines where kind = 'dedication';
delete from public.notifications where kind in ('shout_new', 'shout_on');
