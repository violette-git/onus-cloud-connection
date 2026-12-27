/**
 * Tags in comments: @name points at a person. The database finds the people itself (comment_tag_people, migration
 * 20261227210000), with the same rule as here, and says who each name was, so a tag survives a new handle.
 * No imports, so tags.test.mjs loads this file directly.
 */

/** An @ that starts a word, then a handle. Not a mail address, a link or a longer word. */
const TAG = /(^|[^A-Za-z0-9_@./])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])/g;

/** How many people one comment can tag. */
export const MOST_TAGS = 5;

export interface CommentTag {
  /** The name as the comment says it. */
  handle: string;
  user: { id: string; handle: string; display_name?: string | null } | null;
}

export type TagPart = { text: string } | { text: string; tag: NonNullable<CommentTag["user"]> };

/** The words of a comment, cut where a real tag is. A name nobody was found for stays plain words. */
export function tagParts(body: string, tags: readonly CommentTag[] | null | undefined): TagPart[] {
  const who = new Map((tags ?? []).flatMap((t) => (t.user ? [[t.handle.toLowerCase(), t.user] as const] : [])));
  if (!who.size) return [{ text: body }];
  const out: TagPart[] = [];
  let done = 0;
  for (const m of body.matchAll(TAG)) {
    const user = who.get(m[2]!.toLowerCase());
    if (!user) continue;
    const at = m.index! + m[1]!.length;
    if (at > done) out.push({ text: body.slice(done, at) });
    out.push({ text: `@${user.handle}`, tag: user });
    done = at + 1 + m[2]!.length;
  }
  if (done < body.length) out.push({ text: body.slice(done) });
  return out;
}

/** The different names a text holds, in their order. */
export function namesIn(body: string): string[] {
  return [...new Set([...body.matchAll(TAG)].map((m) => m[2]!.toLowerCase()))];
}

/** The name being typed right before the cursor, or null: where its @ is and the letters so far. */
export function typingTag(text: string, caret: number): { at: number; q: string } | null {
  const m = /(^|[^A-Za-z0-9_@./])@([A-Za-z0-9_]{0,24})$/.exec(text.slice(0, caret));
  // In the middle of a word it is not being typed, it is being mended.
  if (!m || /^[A-Za-z0-9_]/.test(text.slice(caret))) return null;
  return { at: caret - m[2]!.length - 1, q: m[2]! };
}

/** The text with the picked name in it, and where the cursor goes. */
export function putTag(text: string, at: number, caret: number, handle: string): { text: string; caret: number } {
  const after = text.slice(caret);
  const name = `@${handle}${after ? "" : " "}`;
  return { text: text.slice(0, at) + name + after, caret: at + name.length + (/^\s/.test(after) ? 1 : 0) };
}

/** The comment an address points at: #comment-<id>. */
export function commentInHash(hash: string): string | null {
  return /^#comment-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(hash)?.[1]?.toLowerCase() ?? null;
}
