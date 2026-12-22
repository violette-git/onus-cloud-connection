/**
 * /admin/posts: the launch post schedule. Every planned post by day in the owner's time zone, each with
 * its full text (editable), media, note and status. Copy the text, Open the site with the text filled in
 * where the site allows it, then Mark posted or Skip. Bluesky posts can also go out by themselves (Auto)
 * or with Post now, once BSKY_HANDLE and BSKY_APP_PASSWORD are set in Pages (src/social/routes.ts).
 * Owner only, same cap as Radio and Discord.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarArrowDown, Check, Copy, Download, ExternalLink, RotateCcw, Send } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import { Toggle } from "../../components/Field";
import { Button, cx } from "../../components/ui";
import {
  SITES,
  SITE_ORDER,
  buildIcs,
  composerUrl,
  countFor,
  dayKey,
  fromLocalInput,
  groupByDay,
  isStuck,
  mediaHref,
  opensPrefilled,
  textsOf,
  toLocalInput,
  type SocialPost,
  type SocialSite,
} from "../../lib/features/socialLogic";
import { fetchSocialPosts, fetchSocialStatus, postNow, socialKeys, updateSocialPost, type SocialPatch, type BlueskyStatus } from "../../lib/features/socialPosts";
import { AdminHeader, CapGate, EmptyLine, HealthCheck, Loadable, Panel, Pill, PillTabs, RowButton, ago, useTab, type PillTone } from "./kit";

const SHOW = ["upcoming", "posted", "all"] as const;
type Show = (typeof SHOW)[number];

export default function AdminPosts() {
  return (
    <CapGate cap="radio">
      <PostsBody />
    </CapGate>
  );
}

const TZ = typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

function PostsBody() {
  const q = useQuery({ queryKey: socialKeys.posts, queryFn: fetchSocialPosts, staleTime: 30_000 });
  const status = useQuery({ queryKey: socialKeys.status, queryFn: fetchSocialStatus, staleTime: 60_000, retry: false });
  const show = useTab<Show>("show", SHOW, "upcoming");
  const siteParam = useTab<SocialSite | "all">("site", ["all", ...SITE_ORDER], "all");
  const posts = q.data ?? [];

  const isDone = (p: SocialPost) => p.status === "posted" || p.status === "skipped";
  const counts = {
    upcoming: posts.filter((p) => !isDone(p)).length,
    posted: posts.filter((p) => p.status === "posted").length,
    all: posts.length,
  };
  const sitesHere = SITE_ORDER.filter((s) => posts.some((p) => p.site === s));
  const shown = posts.filter((p) => (show === "upcoming" ? !isDone(p) : show === "posted" ? p.status === "posted" : true)).filter((p) => siteParam === "all" || p.site === siteParam);

  const download = () => {
    const ics = buildIcs(posts.filter((p) => siteParam === "all" || p.site === siteParam), new Date().toISOString());
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "onus-launch-posts.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Posts"
        line="Every launch post by day. Copy the text, press Open to start the post on that site (X, Bluesky and Threads get the text filled in), then mark it posted. Edits save to ONUS."
        actions={
          <Button variant="secondary" size="sm" onClick={download} disabled={!posts.some((p) => p.status === "planned")}>
            <CalendarArrowDown className="h-4 w-4" aria-hidden />
            Download calendar
          </Button>
        }
      />

      <AutoPanel s={status.data} loading={status.isLoading} error={status.isError ? friendlyError(status.error) : null} />

      <div className="mb-6 mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PillTabs
          param="show"
          label="Which posts"
          value={show}
          options={[
            { value: "upcoming", label: "Upcoming", count: counts.upcoming },
            { value: "posted", label: "Posted", count: counts.posted },
            { value: "all", label: "All", count: counts.all },
          ]}
        />
        <PillTabs
          param="site"
          label="Site"
          value={siteParam}
          options={[{ value: "all" as const, label: "All sites" }, ...sitesHere.map((s) => ({ value: s, label: SITES[s].label, count: posts.filter((p) => p.site === s && !isDone(p)).length }))]}
        />
      </div>
      <p className="mb-5 text-xs text-fg-subtle">
        Times are in your time zone ({TZ}). The calendar file has every planned post{siteParam !== "all" ? ` on ${SITES[siteParam].label}` : ""} with a reminder 10 minutes before.
      </p>

      <Loadable q={q} rows={6}>
        {() =>
          shown.length === 0 ? (
            <div className="card">
              <EmptyLine>{show === "posted" ? "Nothing marked posted yet." : "No posts waiting here."}</EmptyLine>
            </div>
          ) : (
            <div className="space-y-10">
              {groupByDay(shown).map((g) => (
                <section key={g.day} aria-labelledby={`day-${g.day}`}>
                  <h2 id={`day-${g.day}`} className="mb-3 flex items-baseline gap-3 border-b border-ink-600 pb-2">
                    <span className="font-display text-2xl font-extrabold uppercase stretch-75 text-fg">{dayLabel(g.day)}</span>
                    <span className="font-mono text-xs text-fg-subtle">
                      {g.posts.length} {g.posts.length === 1 ? "post" : "posts"}
                    </span>
                  </h2>
                  <div className="space-y-4">
                    {g.posts.map((p) => (
                      <PostCard key={p.id} post={p} status={status.data} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )
        }
      </Loadable>
    </>
  );
}

function dayLabel(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  const today = dayKey(new Date().toISOString());
  const word = day === today ? "Today, " : "";
  return word + d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" });
}

/* ---------------- auto-posting panel ---------------- */

function AutoPanel({ s, loading, error }: { s: BlueskyStatus | undefined; loading: boolean; error: string | null }) {
  const on = s?.bluesky === "on";
  return (
    <Panel title="Posting by itself" id="posts-auto" bodyClass="p-0">
      {loading ? (
        <div className="p-4 sm:p-5">
          <div className="skeleton h-10 w-full" aria-busy="true" />
        </div>
      ) : (
        <div>
          <HealthCheck
            state={error ? "warn" : on ? "ok" : "warn"}
            label="Bluesky"
            value={error ? "Did not answer" : on ? `On as @${s?.handle ?? ""}` : "Off"}
            why={
              error
                ? error
                : on
                  ? "Post now sends a Bluesky post right away. Switch Auto on for a post and it goes out at its time."
                  : "Bluesky auto-posting is off until BSKY_HANDLE and BSKY_APP_PASSWORD are set in Cloudflare Pages. Until then, copy and open like the others."
            }
          />
          {on && (
            <HealthCheck
              state={s?.timer.linked ? "ok" : "warn"}
              label="Timer (every 5 minutes)"
              value={s?.timer.linked ? "Linked" : s?.timer.secret ? "Not linked" : "Not set"}
              why={
                s?.timer.linked
                  ? `Posts with Auto on go out within 5 minutes of their time. Last run ${s.timer.last_tick_at ? ago(s.timer.last_tick_at) : "not yet"}.`
                  : s?.timer.secret
                    ? "Reload this page once after the timer secret is set; opening it links the timer."
                    : "Add SOCIAL_TICK_SECRET in Pages and the same value on the discord-tick Worker. Post now works without it."
              }
            />
          )}
          <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">
            Only Bluesky posts by itself. X charges for every post made through its API, and Instagram, Threads, Facebook, TikTok and YouTube need an app review first,
            so those stay Copy and Open.
          </p>
        </div>
      )}
    </Panel>
  );
}

/* ---------------- one post ---------------- */

const STATUS_TONE: Record<SocialPost["status"], PillTone> = { planned: "accent", posted: "success", skipped: "muted", failed: "danger" };
const STATUS_WORD: Record<SocialPost["status"], string> = { planned: "Planned", posted: "Posted", skipped: "Skipped", failed: "Failed" };

function useSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: SocialPatch }) => updateSocialPost(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: socialKeys.posts });
      const before = qc.getQueryData<SocialPost[]>(socialKeys.posts);
      qc.setQueryData<SocialPost[]>(socialKeys.posts, (rows) => rows?.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      return { before };
    },
    onError: (_e, _v, c) => {
      if (c?.before) qc.setQueryData(socialKeys.posts, c.before);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: socialKeys.posts }),
  });
}

function PostCard({ post, status }: { post: SocialPost; status: BlueskyStatus | undefined }) {
  const save = useSave();
  const qc = useQueryClient();
  const site = SITES[post.site];
  const saved = textsOf(post);
  const [texts, setTexts] = useState<string[]>(saved);
  const [when, setWhen] = useState(toLocalInput(post.scheduled_at));
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [url, setUrl] = useState("");
  const savedKey = JSON.stringify(saved) + post.scheduled_at;
  useEffect(() => {
    setTexts(textsOf(post));
    setWhen(toLocalInput(post.scheduled_at));
    // Only when the saved row changes (a save, or a reload).
  }, [savedKey]);

  const isThread = Array.isArray(post.parts) && post.parts.length > 0;
  const textDirty = JSON.stringify(texts) !== JSON.stringify(saved);
  const whenIso = fromLocalInput(when);
  const whenDirty = whenIso != null && whenIso !== new Date(post.scheduled_at).toISOString();
  const dirty = textDirty || whenDirty;
  const late = post.status === "planned" && new Date(post.scheduled_at).getTime() < Date.now();
  const stuck = isStuck(post);
  const bskyOn = status?.bluesky === "on";
  const done = post.status === "posted" || post.status === "skipped";

  const run = (patch: SocialPatch, after?: () => void) => {
    setError(null);
    save.mutate({ id: post.id, patch }, { onError: (e) => setError(friendlyError(e)), onSuccess: () => after?.() });
  };
  const saveEdits = () => {
    const patch: SocialPatch = {};
    if (textDirty) {
      if (isThread) patch.parts = texts;
      else patch.body = texts[0] ?? "";
    }
    if (whenDirty && whenIso) patch.scheduled_at = whenIso;
    run(patch);
  };

  const now = useMutation({
    mutationFn: () => postNow(post.id),
    onSuccess: (r) => {
      if (!r.ok) setError(r.error ?? "Bluesky did not take the post.");
      else if (r.error) setError(r.error);
      void qc.invalidateQueries({ queryKey: socialKeys.posts });
    },
    onError: (e) => {
      setError(friendlyError(e));
      void qc.invalidateQueries({ queryKey: socialKeys.posts });
    },
  });

  const mediaLink = mediaHref(post.media);
  const allText = texts.join("\n\n");

  return (
    <article id={`post-${post.id}`} className={cx("card scroll-mt-6 overflow-hidden", done && "opacity-80")} aria-labelledby={`post-${post.id}-t`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-ink-600 px-4 py-3 sm:px-5">
        <SiteMark site={post.site} />
        <span className="font-semibold text-fg">{site.label}</span>
        <span className="font-mono text-xs uppercase tracking-[0.06em] text-fg-subtle">{post.kind}</span>
        <span className="font-mono text-sm tabular-nums text-fg-soft">{timeLabel(post.scheduled_at)}</span>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          {late && <Pill tone="warn">Time has passed</Pill>}
          {stuck && <Pill tone="danger">Stuck going out</Pill>}
          {post.auto && post.status === "planned" && <Pill tone="flare">Auto</Pill>}
          <Pill tone={STATUS_TONE[post.status]}>{STATUS_WORD[post.status]}</Pill>
        </span>
      </header>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        <h3 id={`post-${post.id}-t`} className="text-lg font-semibold leading-snug text-fg">
          {post.title}
        </h3>

        <div className="space-y-3">
          {texts.map((t, i) => (
            <TextPart
              key={i}
              post={post}
              index={i}
              total={texts.length}
              value={t}
              onChange={(v) => setTexts((xs) => xs.map((x, j) => (j === i ? v : x)))}
              thread={isThread}
            />
          ))}
        </div>

        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
          {post.media && (
            <>
              <dt className="text-fg-muted">Media</dt>
              <dd className="min-w-0">
                {mediaLink ? (
                  <a href={mediaLink} download className="link inline-flex items-center gap-1.5">
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    Download {post.media}
                  </a>
                ) : (
                  <span className="text-fg-soft">{post.media}</span>
                )}
              </dd>
            </>
          )}
          {post.note && (
            <>
              <dt className="text-fg-muted">Note</dt>
              <dd className="text-fg-soft">{post.note}</dd>
            </>
          )}
          {post.post_url && (
            <>
              <dt className="text-fg-muted">Post</dt>
              <dd className="min-w-0 truncate">
                <a href={post.post_url} target="_blank" rel="noopener noreferrer" className="link">
                  {post.post_url.replace(/^https:\/\//, "")}
                </a>
                {post.posted_at && <span className="ml-2 text-xs text-fg-subtle">{ago(post.posted_at)}</span>}
              </dd>
            </>
          )}
          {post.last_error && (
            <>
              <dt className="text-fg-muted">Last try</dt>
              <dd className="text-warn">{post.last_error}</dd>
            </>
          )}
          {stuck && (
            <>
              <dt className="text-fg-muted">Check first</dt>
              <dd className="text-warn">This post started going out {ago(post.claimed_at)} and never finished. Look on Bluesky before you post it again.</dd>
            </>
          )}
        </dl>

        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="field-label">Date and time</span>
            <input type="datetime-local" className="input w-auto py-2 text-sm" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          {dirty && (
            <div className="flex gap-2 pb-0.5">
              <Button size="sm" onClick={saveEdits} loading={save.isPending}>
                Save changes
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setTexts(saved);
                  setWhen(toLocalInput(post.scheduled_at));
                }}
              >
                Undo
              </Button>
            </div>
          )}
        </div>

        {post.site === "bluesky" && (
          <div className="rounded-sm border border-ink-600 bg-ink-900 px-3.5 py-3">
            <Toggle
              checked={post.auto}
              disabled={!bskyOn || save.isPending || done}
              onChange={(next) => run({ auto: next })}
              label="Auto: post this by itself at its time"
              description={bskyOn ? (status?.timer.linked ? "Goes out within 5 minutes of the time above." : "Needs the timer linked (see Posting by itself above).") : "Off until BSKY_HANDLE and BSKY_APP_PASSWORD are set in Cloudflare Pages."}
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-warn">
            {error}
          </p>
        )}

        {marking ? (
          <div className="flex flex-wrap items-end gap-2 rounded-sm border border-ink-600 bg-ink-900 p-3">
            <label className="block min-w-[240px] flex-1">
              <span className="field-label">Link to the post (optional)</span>
              <input type="url" inputMode="url" className="input py-2 text-sm" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
            </label>
            <RowButton
              tone="primary"
              onClick={() => {
                const u = url.trim();
                if (u && !/^https:\/\/\S+$/.test(u)) {
                  setError("The link has to start with https://");
                  return;
                }
                run({ status: "posted", posted_at: new Date().toISOString(), post_url: u || null, auto: false }, () => {
                  setMarking(false);
                  setUrl("");
                });
              }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              Mark posted
            </RowButton>
            <RowButton onClick={() => setMarking(false)}>Cancel</RowButton>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-ink-700 pt-4">
            <CopyButton text={allText} label={isThread ? "Copy all" : "Copy text"} />
            {!isThread && <OpenLink href={composerUrl(post, texts[0] ?? "")} prefilled={opensPrefilled(post)} siteLabel={site.label} />}
            {post.site === "bluesky" && !done && (
              <RowButton
                tone="primary"
                onClick={() => {
                  setError(null);
                  now.mutate();
                }}
                disabled={!bskyOn || now.isPending || dirty || (Boolean(post.claimed_at) && !stuck)}
                label={!bskyOn ? "Post now is off until the Bluesky secrets are set" : dirty ? "Save your changes first" : undefined}
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                {now.isPending ? "Posting..." : "Post now"}
              </RowButton>
            )}
            <span className="ml-auto flex flex-wrap gap-2">
              {!done ? (
                <>
                  <RowButton onClick={() => setMarking(true)}>
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    Mark posted
                  </RowButton>
                  <RowButton onClick={() => run({ status: "skipped", auto: false })}>Skip</RowButton>
                </>
              ) : (
                <RowButton onClick={() => run({ status: "planned", posted_at: null, post_url: null, last_error: null })}>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Back to planned
                </RowButton>
              )}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

function TextPart({ post, index, total, value, onChange, thread }: { post: SocialPost; index: number; total: number; value: string; onChange: (v: string) => void; thread: boolean }) {
  const c = countFor(post.site, value);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 480)}px`;
  }, [value]);
  const id = `post-${post.id}-text-${index}`;
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-fg-soft">
          {thread ? `Post ${index + 1} of ${total}` : post.site === "hackernews" ? "Link" : post.site === "producthunt" ? "Tagline" : "Text"}
        </label>
        <span className={cx("font-mono text-xs tabular-nums", c.over ? "font-bold text-danger" : "text-fg-subtle")} aria-live="polite">
          {c.limit ? `${c.count} / ${c.limit}` : `${c.count} characters`}
          {c.over && ` · ${c.count - (c.limit ?? 0)} over`}
        </span>
      </div>
      <textarea id={id} ref={ref} rows={3} className={cx("input resize-y text-[0.9375rem] leading-relaxed", c.over && "border-danger")} aria-invalid={c.over || undefined} value={value} onChange={(e) => onChange(e.target.value)} />
      {thread && (
        <div className="mt-2 flex flex-wrap gap-2">
          <CopyButton text={value} label={`Copy ${index + 1}`} />
          <OpenLink href={composerUrl(post, value)} prefilled={opensPrefilled(post)} siteLabel={SITES[post.site].label} label={`Open ${index + 1}`} />
        </div>
      )}
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <RowButton
      onClick={() => {
        void copyText(text).then((ok) => setCopied(ok));
      }}
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </RowButton>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

function OpenLink({ href, prefilled, siteLabel, label }: { href: string; prefilled: boolean; siteLabel: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={prefilled ? `Opens ${siteLabel} with this text filled in` : `Opens ${siteLabel}. Paste the text there.`}
      className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-sm border border-line px-2.5 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-fg-soft transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
    >
      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
      {label ?? "Open"}
      {!prefilled && <span className="normal-case tracking-normal text-fg-subtle">(paste)</span>}
    </a>
  );
}

const MARK: Record<SocialSite, string> = {
  x: "X",
  bluesky: "BS",
  instagram: "IG",
  threads: "TH",
  facebook: "FB",
  tiktok: "TT",
  youtube: "YT",
  reddit: "RD",
  discord: "DC",
  suno: "SU",
  hackernews: "HN",
  producthunt: "PH",
};

function SiteMark({ site }: { site: SocialSite }): ReactNode {
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-accent bg-accent/10 font-mono text-[0.6875rem] font-bold text-accent-text" aria-hidden>
      {MARK[site]}
    </span>
  );
}
