// Labeled demo data that answers: edit, delete, emoji and "reply to this one" really work on it, for all four kinds of
// messages. Local checks and the mock preview only.
export function mock_talk({ uuid, iso, ME, P2, P3, tables, groups, said }) {
  const mini = (p) => ({ id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: null });
  let n = 0;
  const r = (emoji, ...who) => who.map((p) => ({ emoji, user_id: p.id, created_at: iso(30 - n++ / 100) }));
  const dm = (id, from, body, mins, more = {}) => ({ id: uuid(id), sender_id: from.id, recipient_id: (from === ME ? P2 : ME).id, body, created_at: iso(mins), read_at: iso(mins), song_id: null, has_song: false, song: null, sender: mini(from), recipient: mini(from === ME ? P2 : ME), reactions: [], ...more });
  for (const m of tables.messages) m.reactions = [];
  tables.messages.find((m) => m.id === uuid(604)).reactions = r("🔥", ME);
  tables.messages.push(
    dm(620, P2, "Demo words: should the quiet part come first?", 30),
    dm(621, ME, "Demo words: yes, and then the drums all at once", 28, { edited_at: iso(27), reactions: [...r("❤️", P2)] }),
    dm(622, P2, "Demo words: ok I moved it", 26, { reply_to: uuid(621) }),
    dm(623, P2, "", 25, { deleted_at: iso(24) }),
    dm(624, ME, "Demo words: that is so much better", 20, { reactions: [...r("🔥", P2, ME)] }),
  );
  // "Seen": the private one was read two minutes after, and two of the crew looked just now.
  tables.quiet_reads = [];
  groups[0].people = groups[0].people.map((p, i) => ({ ...p, joined_at: iso(9000), seen_at: p.id === ME.id || i === 3 ? null : iso(1) }));
  const crew = groups[0].messages;
  for (const g of groups) for (const m of g.messages) Object.assign(m, { deleted: false, edited: false, reply: null, marks: [] });
  Object.assign(crew.find((m) => m.id === uuid(9203)), { marks: [{ e: "😂", n: 3, me: true }, { e: "👀", n: 1, me: false }] });
  Object.assign(crew.find((m) => m.id === uuid(9206)), { reply: uuid(9204), edited: true, marks: [{ e: "❤️", n: 2, me: false }] });
  crew.push({ ...crew[2], id: uuid(9209), body: "", deleted: true, marks: [], created_at: iso(8) });
  for (const m of tables.chat_messages) m.reactions = [];
  tables.chat_messages[1].reactions = r("👍", P2, P3);

  const refuse = (message) => ({ __error: { code: "P0001", message } });
  const now = () => new Date().toISOString();
  const find = (kind, id) =>
    kind === "dm" ? tables.messages.find((m) => m.id === id) : kind === "room" ? tables.chat_messages.find((m) => m.id === id) : kind === "group" ? groups.flatMap((g) => g.messages).find((m) => m.id === id) : said().find((m) => m.key === id);
  const add = (kind, where, body, reply) => {
    const id = uuid(7000 + n++);
    if (kind === "dm") tables.messages.push(dm(7000 + n, ME, body, 0, { id, recipient_id: where, reply_to: reply, read_at: null }));
    else if (kind === "group") groups.find((g) => g.id === where).messages.push({ id, what: "say", sender: mini(ME), about: null, body, hidden: false, has_song: false, song: null, created_at: now(), deleted: false, edited: false, reply, marks: [] });
    else said().push({ id: said().length + 1, key: id, body, at: now(), who: mini(ME), edited: false, reply, marks: [] });
    return id;
  };
  return {
    /** What the page adds to a table itself. */
    post(table, row) {
      if (table === "messages") tables.messages.push(dm(7000 + n++, ME, row.body, 0, { id: uuid(7000 + n), recipient_id: row.recipient_id, read_at: null }));
      if (table === "chat_messages") tables.chat_messages.push({ ...tables.chat_messages[2], id: uuid(7000 + n++), room_id: row.room_id, body: row.body, reply_to: row.reply_to, created_at: now(), edited_at: null, reactions: [] });
    },
    rpcs: {
      message_edit: ({ p_kind, p_id, p_body }) => {
        const m = find(p_kind, p_id);
        if (!m) return refuse("You can only change your own messages, while they are still there");
        Object.assign(m, { body: p_body, edited: true, edited_at: now() });
        return null;
      },
      message_delete: ({ p_kind, p_id }) => {
        const m = find(p_kind, p_id);
        if (p_kind === "dm") Object.assign(m, { body: "", song: null, deleted_at: now(), reactions: [] });
        else if (p_kind === "group") Object.assign(m, { body: "", song: null, has_song: false, deleted: true, marks: [] });
        else if (p_kind === "room") tables.chat_messages.splice(tables.chat_messages.indexOf(m), 1);
        else said().splice(said().indexOf(m), 1);
        return null;
      },
      message_react: ({ p_kind, p_id, p_emoji, p_on }) => {
        const m = find(p_kind, p_id);
        if (p_kind === "dm" || p_kind === "room") {
          m.reactions = m.reactions.filter((x) => !(x.emoji === p_emoji && x.user_id === ME.id));
          if (p_on) m.reactions.push({ emoji: p_emoji, user_id: ME.id, created_at: now() });
          return null;
        }
        const was = (m.marks ??= []).find((x) => x.e === p_emoji);
        if (!was && p_on) m.marks.push({ e: p_emoji, n: 1, me: true });
        else if (was && was.me !== p_on) Object.assign(was, { me: p_on, n: was.n + (p_on ? 1 : -1) });
        m.marks = m.marks.filter((x) => x.n > 0);
        return null;
      },
      message_answer: ({ p_kind, p_where, p_body, p_reply }) => (add(p_kind, p_where, p_body, p_reply), null),
      group_say: ({ p_group, p_body }) => add("group", p_group, p_body, null),
    },
  };
}
