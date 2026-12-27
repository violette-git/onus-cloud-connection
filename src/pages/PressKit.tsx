/** /u/:handle/press: one page about an artist for people who write about or book them. Off until the artist turns it on. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, Mail, Pencil, Printer } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "../components/Avatar";
import { SongCoverPlate } from "../components/CoverPlate";
import { FormError, TextArea, TextField, Toggle } from "../components/Field";
import { MadeTags } from "../components/MadeTags";
import { ReportButton } from "../components/ReportButton";
import { FlyerButton, ShareButton } from "../components/ShareButton";
import { SongMedia } from "../components/SongMedia";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { useTitle } from "../hooks/useDocumentTitle";
import { friendlyError } from "../lib/errors";
import { contactHref, fetchPressKit, savePressKit, type PressKit as Kit } from "../lib/features/artistTools";
import { displayName } from "../lib/format";
import { supabase } from "../lib/supabase";

const kitKey = (handle: string, uid?: string) => ["press-kit", handle.toLowerCase(), uid ?? ""] as const;

export default function PressKitPage() {
  const { handle = "" } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: kitKey(handle, user?.id), queryFn: () => fetchPressKit(handle), staleTime: 60_000 });
  const [editing, setEditing] = useState(false);
  const kit = q.data;
  const name = kit ? displayName(kit.profile) : "";
  useTitle(kit ? `${name}, press kit` : "Press kit");
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!kit)
    return (
      <div className="container-onus py-16">
        <EmptyState title="No press kit here" body="This artist has not put one up." action={<ButtonLink to={`/u/${handle}`}>See the profile</ButtonLink>} />
      </div>
    );
  if (kit.mine && (editing || (!kit.live && !kit.one_line && !kit.about))) return <Editor kit={kit} onDone={() => setEditing(false)} />;
  return <Shown kit={kit} name={name} onEdit={() => setEditing(true)} />;
}

function Shown({ kit, name, onEdit }: { kit: Kit; name: string; onEdit: () => void }) {
  const toast = useToast();
  const p = kit.profile;
  const about = kit.about ?? p.bio ?? "";
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied.`);
    } catch {
      toast.error("Copy did not work here. Select the words and copy them by hand.");
    }
  };
  const href = kit.contact ? contactHref(kit.contact) : null;
  const facts: Array<[string, ReactNode]> = [
    ["Songs on ONUS", kit.songs_total],
    ...(kit.founding ? [["Founding artist", `No. ${kit.founding} of 100`] as [string, ReactNode]] : []),
    ...(kit.aired ? [["Spins on ONUS Radio, last 90 days", kit.aired] as [string, ReactNode]] : []),
    ...(p.location ? [["Based in", p.location] as [string, ReactNode]] : []),
    ...(p.genres.length ? [["Genres", p.genres.slice(0, 5).join(", ")] as [string, ReactNode]] : []),
    ["On ONUS since", new Date(p.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })],
  ];
  return (
    <article className="container-onus py-10 sm:py-14 print:py-0">
      {kit.mine && (
        <div className="mb-8 flex flex-wrap items-center gap-3 rounded border-[1.5px] border-line p-4 print:hidden">
          <p className="min-w-0 flex-1 text-sm">{kit.live ? "Your press kit is up. Anyone with the link can open it." : "Only you can see this. Turn it on in Edit when it is ready."}</p>
          <Button variant="secondary" size="sm" onClick={onEdit}>
            <Pencil className="h-4 w-4" aria-hidden /> Edit
          </Button>
        </div>
      )}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end">
        <Avatar profile={{ handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url }} size="xl" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2">Press kit</p>
          <h1 className="normal-case break-words text-4xl font-extrabold leading-none sm:text-6xl">{name}</h1>
          {kit.one_line && <p className="mt-3 max-w-2xl text-lg text-fg-soft">{kit.one_line}</p>}
        </div>
      </header>
      <div className="mt-6 flex flex-wrap gap-2 print:hidden">
        <ShareButton path={`/u/${p.handle}/press`} />
        <FlyerButton flyer={{ kind: "Musician", title: name, seed: p.id, plateTitle: name, handle: p.handle, tags: p.genres }} path={`/u/${p.handle}`} />
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden /> Print or save as PDF
        </Button>
      </div>
      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-10">
          {about && (
            <section aria-labelledby="about-h">
              <div className="flex items-center justify-between gap-3">
                <h2 id="about-h" className="text-xl font-[750]">
                  About
                </h2>
                <Button variant="ghost" size="sm" className="print:hidden" onClick={() => void copy(about, "The text")}>
                  <Copy className="h-4 w-4" aria-hidden /> Copy text
                </Button>
              </div>
              <p className="mt-3 whitespace-pre-line break-words text-fg-soft">{about}</p>
            </section>
          )}
          {kit.songs.length > 0 && (
            <section aria-labelledby="listen-h">
              <h2 id="listen-h" className="text-xl font-[750]">
                Start here
              </h2>
              <ol className="mt-4 space-y-4">
                {kit.songs.map((s) => (
                  <li key={s.id} className="card p-4">
                    <div className="flex items-center gap-4">
                      <SongCoverPlate song={s} title={s.title} tags={false} className="h-16 w-16 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <Link to={`/songs/${s.id}`} className="block break-words font-semibold hover:underline">
                          {s.title}
                        </Link>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                          <MadeTags id={s.id} song={s} />
                          <span>{(s.genres ?? []).slice(0, 2).join(", ")}</span>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 print:hidden">
                      <SongMedia song={s} />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <aside className="space-y-8">
          {kit.contact && (
            <section aria-labelledby="contact-h">
              <h2 id="contact-h" className="text-xl font-[750]">
                Contact
              </h2>
              <p className="mt-3 break-words">
                {href ? (
                  <a href={href} rel="noopener noreferrer nofollow" className="link inline-flex min-h-[44px] items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-all">{kit.contact}</span>
                  </a>
                ) : (
                  kit.contact
                )}
              </p>
            </section>
          )}
          <section aria-labelledby="facts-h">
            <h2 id="facts-h" className="text-xl font-[750]">
              Facts
            </h2>
            <dl className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5 text-sm">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd className="text-right font-semibold">{v}</dd>
                </div>
              ))}
              {kit.awards.map((a, i) => (
                <div key={i} className="flex justify-between gap-4 py-2.5 text-sm">
                  <dt className="text-fg-muted">{a.label}</dt>
                  <dd className="text-right font-semibold">{a.title}</dd>
                </div>
              ))}
            </dl>
          </section>
          {(p.avatar_url || p.banner_url) && (
            <section aria-labelledby="pics-h" className="print:hidden">
              <h2 id="pics-h" className="text-xl font-[750]">
                Pictures
              </h2>
              <ul className="mt-3 space-y-2">
                {([["Portrait", p.avatar_url], ["Banner", p.banner_url]] as const).map(([label, url]) =>
                  url ? (
                    <li key={label}>
                      <a href={url} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-[44px] items-center gap-2">
                        <Download className="h-4 w-4" aria-hidden /> {label}, full size
                      </a>
                    </li>
                  ) : null,
                )}
              </ul>
            </section>
          )}
          {p.links.length > 0 && (
            <section aria-labelledby="links-h">
              <h2 id="links-h" className="text-xl font-[750]">
                Links
              </h2>
              <ul className="mt-3 space-y-1">
                {p.links.filter((l) => /^https:\/\//i.test(l)).map((l) => (
                  <li key={l}>
                    <a href={l} target="_blank" rel="noopener noreferrer nofollow ugc" className="link inline-flex min-h-[44px] items-center break-all">
                      {l.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!kit.mine && (
            <div className="print:hidden">
              <ReportButton targetType="profile" targetId={p.id} label="Report" />
            </div>
          )}
        </aside>
      </div>
    </article>
  );
}

function Editor({ kit, onDone }: { kit: Kit; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [oneLine, setOneLine] = useState(kit.one_line ?? "");
  const [about, setAbout] = useState(kit.about ?? kit.profile.bio ?? "");
  const [contact, setContact] = useState(kit.contact ?? "");
  const [picked, setPicked] = useState<string[]>(kit.picked);
  const [live, setLive] = useState(kit.live);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => head.current?.focus(), []);
  const songs = useQuery({
    queryKey: ["press-kit-songs", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error: e } = await supabase.from("songs").select("id, title").eq("owner_id", user!.id).order("created_at", { ascending: false }).limit(300);
      if (e) throw e;
      return (data ?? []) as Array<{ id: string; title: string }>;
    },
  });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await savePressKit({ live, one_line: oneLine, about, contact, songs: picked });
      await qc.invalidateQueries({ queryKey: ["press-kit"] });
      toast.success(live ? "Saved. Your press kit is up." : "Saved. Only you can see it.");
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const left = (songs.data ?? []).filter((s) => !picked.includes(s.id));
  const nameOf = (id: string) => songs.data?.find((s) => s.id === id)?.title ?? "A song";
  return (
    <div className="container-onus py-10 sm:py-14">
      <form onSubmit={save} noValidate className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="eyebrow mb-2">Press kit</p>
          <h1 ref={head} tabIndex={-1} className="text-4xl font-extrabold leading-none focus:outline-none">
            One page to send
          </h1>
          <p className="mt-3 text-fg-soft">For blogs, playlists, venues and anyone who asks who you are. Your picture, links and genres come from your profile.</p>
        </div>
        <TextField label="You in one line" optional value={oneLine} onChange={(e) => setOneLine(e.target.value)} maxLength={140} showCount hint="Like: Slow funk from Birmingham, made at 2 AM." />
        <TextArea label="About you" optional rows={7} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={2000} showCount hint="Write it as others would print it: your name instead of I." />
        <TextField label="Contact" optional value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} hint="Everyone with the link sees this. An email address, a web address, or a few words." />
        <fieldset>
          <legend className="text-sm font-semibold">
            Songs to start with <span className="font-normal text-fg-muted">(up to five; the newest five if you pick none)</span>
          </legend>
          {picked.length > 0 && (
            <ol className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
              {picked.map((id, i) => (
                <li key={id} className="flex items-center gap-3 py-1">
                  <span className="w-5 font-mono text-sm text-fg-subtle">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{nameOf(id)}</span>
                  <Button variant="ghost" size="sm" className="!min-h-[44px]" onClick={() => setPicked(picked.filter((x) => x !== id))} aria-label={`Take out ${nameOf(id)}`}>
                    Take out
                  </Button>
                </li>
              ))}
            </ol>
          )}
          {picked.length < 5 && left.length > 0 && (
            <label className="mt-3 block">
              <span className="sr-only">Add a song</span>
              <select value="" onChange={(e) => e.target.value && setPicked([...picked, e.target.value])} className="h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                <option value="">Add a song</option>
                {left.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
        <Toggle checked={live} onChange={setLive} label="Put it up" description="Anyone with the link can open it, also without an account." />
        <FormError message={error} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={busy}>
            Save
          </Button>
          {(kit.live || kit.one_line || kit.about) && (
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
