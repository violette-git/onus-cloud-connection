-- Takes ONUS Kids out again. Put the website and app back first. Every offer and decision is lost.
drop function if exists public.kids_list(), public.kids_report(uuid, text), public.my_kids_songs(), public.kids_offer(uuid, int, text[], text, boolean, boolean, uuid), public.kids_take_off(uuid),
  public.kids_second_look(uuid), public.kids_answer(uuid, boolean), public.admin_kids(), public.admin_kids_ok(uuid, text, uuid, text, int, text[], text[], text), public.admin_kids_pass(uuid, text),
  public.admin_kids_off(uuid), public.kids_door(), public.kids_on(), public.kids_track(uuid), public.kids_tell(uuid, uuid, text, uuid), public.kids_floor(text[]);
drop table if exists public.kids_songs;
delete from public.feature_flags where key in ('kids', 'kids_door');
delete from public.notifications where kind in ('kids_ask', 'kids_yes', 'kids_on', 'kids_no');
