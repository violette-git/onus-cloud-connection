// Labeled demo data for ONUS tokens. The rules are read from the migration, so the pictures show the real list.
import { readFileSync } from "node:fs";
export function mock_tokens() {
  const sql = readFileSync(new URL("../supabase/migrations/20261231190000_onus_tokens.sql", import.meta.url), "utf8");
  const v = (x) => (x === "null" ? null : /^\d+$/.test(x) ? Number(x) : x === "true" ? true : x === "false" ? false : x.slice(1, -1).replaceAll("''", "'"));
  const rules = [...sql.matchAll(/^  \(('\w+',\s+\d+, .*)\)[,\n]?$/gm)].map((m) => {
    const [kind, , part, title, how, amount, most, per_day, per_week, ever, , , link] = m[1].match(/'(?:[^']|'')*'|[^,\s]+/g).map(v);
    return { kind, part, title, how, amount, most, per_day, per_week, once: ever === 1, link };
  });
  const at = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
  const title = (k) => rules.find((r) => r.kind === k).title;
  const lines = [["comment_heart", 2, 0.1], ["comment_heart", 2, 0.2], ["guess", 3, 0.3], ["song_add", 3, 0.4], ["days", 10, 25], ["swap_review", 5, 26], ["swap_review", 5, 27], ["swap_thanks", 5, 27], ["request_filled", 14, 51], ["song_add", 3, 75], ["song_add", 3, 75], ["song_add", 3, 75], ["start_song", 10, 75], ["start_profile", 5, 76]].map(([k, amount, h], i) => ({ id: 100 - i, title: title(k), amount, at: at(h), kind: k }));
  const total = lines.reduce((n, l) => n + l.amount, 0);
  const done = {};
  for (const l of lines) (done[l.kind] ??= { n: 0, today: 0 }).n++;
  Object.assign(done.comment_heart, { today: 2 }); done.guess.today = 1; done.song_add.today = 1;
  return {
    rpcs: {
      token_rules: () => rules,
      tokens_of: () => ({ total, filled: 1 }),
      tokens_for_request: () => 14,
      my_tokens: () => ({ total, today: 10, done, lines }),
      admin_tokens: () => ({ on: true, total, lines: lines.map((l, i) => ({ ...l, from: i < 2 ? "demo_creator" : null, gone_at: i === 4 ? at(20) : null, gone_why: i === 4 ? "admin" : null })) }),
      admin_token_take: () => null,
    },
  };
}
