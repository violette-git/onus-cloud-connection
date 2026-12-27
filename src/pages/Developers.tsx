import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Copy, FileJson, Play, Search } from "lucide-react";
import { ApiKeys } from "../components/ApiKeys";
import { useToast } from "../components/Toast";
import { Button, buttonClass, cx } from "../components/ui";
import { buildIndex, searchGuides } from "../guides/search";
import type { Guide } from "../guides/types";
import { ENDPOINTS, ERRORS, GROUPS, LANGS, SHAPE_LIST, addressOf, codeFor, type Endpoint, type Lang, type Values } from "../publicApi/spec";

const PARTS = [
  { id: "start", title: "Start here" },
  { id: "keys", title: "Your keys" },
];
const MORE = [
  { id: "pages", title: "Page by page" },
  { id: "limits", title: "Limits" },
  { id: "errors", title: "Errors" },
  { id: "rules", title: "Rules" },
  { id: "changes", title: "Versions" },
];

/** Everything on the page as something to search for: calls, fields and errors. */
function usePageSearch() {
  return useMemo(() => {
    const entry = (slug: string, title: string, summary: string, words: string[]): Guide => ({ slug, title, summary, words, topic: "start", blocks: [], related: [] });
    const list = [
      entry("start", "Start here", "Make a key, make a call, link back.", ["getting started", "first call", "authentication", "authorization", "bearer", "header", "example"]),
      entry("keys", "Your keys", "Make a key, see its calls today, switch it off.", ["api key", "token", "new key", "revoke", "lost key", "leaked key"]),
      ...ENDPOINTS.map((e) => entry(e.id, e.title, `${e.path} ${e.text}`, [e.path.replace(/[/{}]/g, " "), ...e.params.map((p) => `${p.name} ${p.text}`)])),
      ...SHAPE_LIST.map((s) => entry(s.id, `${s.name}: its fields`, s.fields.map((f) => f.name.replace(/_/g, " ")).join(", "), s.fields.map((f) => `${f.name} ${f.name.replace(/_/g, " ")} ${f.text}`))),
      entry("pages", "Page by page", "Send next back as cursor.", ["pagination", "paging", "cursor", "next", "more results", "all songs"]),
      entry("limits", "Limits", "Calls a day and a minute.", ["rate limit", "quota", "how many calls", "cap", "x-ratelimit", "retry after", "too many requests", "cors", "browser"]),
      ...ERRORS.map((x) => entry(`error-${x.code}`, `${x.status} ${x.code}`, x.text, [x.code.replace(/_/g, " "), "error", x.status])),
      entry("rules", "Rules", "Link back, refresh within 24 hours, no song files.", ["terms", "allowed", "mp3", "audio", "download", "stream", "cache", "store", "scrape", "commercial", "opt out", "attribution"]),
      entry("changes", "Versions", "What can change in v1.", ["version", "breaking", "openapi", "swagger", "postman", "schema file"]),
    ];
    const index = buildIndex(list, [], () => []);
    return (q: string) => searchGuides(index, q, 7).guides.map((h) => h.guide);
  }, []);
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
    } catch {
      toast.error("Copy did not work here. Select the text and copy it yourself.");
    }
  };
  return (
    <button type="button" onClick={() => void copy()} aria-label={label} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-xs font-semibold text-fg-muted hover:bg-ink-800 hover:text-fg">
      {done ? <Check className="h-4 w-4 text-success" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      <span aria-live="polite">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** JSON and code with a little color: names plain, text green, numbers and words like true in pink. */
function Colored({ code, json }: { code: string; json?: boolean }) {
  const re = json ? /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null|-?\d+(?:\.\d+)?)\b/g : /("(?:[^"\\]|\\.)*")/g;
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of code.matchAll(re)) {
    out.push(code.slice(at, m.index));
    if (m[1]) out.push(<span key={m.index} className={m[2] ? "text-fg" : "text-success"}>{m[1]}</span>, m[2] ?? "");
    else out.push(<span key={m.index} className="text-flare-text">{m[0]}</span>);
    at = m.index + m[0].length;
  }
  out.push(code.slice(at));
  return <>{out}</>;
}

function Code({ children, json, label }: { children: string; json?: boolean; label: string }) {
  // Long lines scroll inside the box, never the page. It takes focus so the keyboard can scroll it.
  return (
    <pre tabIndex={0} aria-label={label} className="max-h-[26rem] overflow-auto px-4 py-3.5 font-mono text-[0.8125rem] leading-relaxed text-fg-soft">
      <code><Colored code={children} json={json} /></code>
    </pre>
  );
}

interface Reply {
  status: number;
  body: string;
  left: string | null;
  limit: string | null;
}

/** One call: what it does and takes on the left, the code and the answer on the right, which follow what is typed. */
function Call({ e, lang, setLang, apiKey, setApiKey }: { e: Endpoint; lang: Lang; setLang: (l: Lang) => void; apiKey: string; setApiKey: (k: string) => void }) {
  const id = useId();
  const [v, setV] = useState<Values>(() => Object.fromEntries(e.params.map((p) => [p.name, p.initial])));
  const [reply, setReply] = useState<Reply | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const url = addressOf(e, v);
  const send = async (ev: FormEvent) => {
    ev.preventDefault();
    const missing = e.params.find((p) => p.required && !v[p.name]?.trim());
    if (!apiKey.trim()) return setProblem("Paste a key first, or make one under Your keys.");
    if (missing) return setProblem(`Fill in ${missing.name} first.`);
    setProblem(null);
    setBusy(true);
    try {
      // The page asks its own address, so this also works on a test copy of the site.
      const res = await fetch(url.replace("https://onus.social", ""), { headers: { Authorization: `Bearer ${apiKey.trim()}` } });
      const text = await res.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* shown as it came */
      }
      setReply({ status: res.status, body, left: res.headers.get("x-ratelimit-remaining"), limit: res.headers.get("x-ratelimit-limit") });
    } catch {
      setReply(null);
      setProblem("The call did not get through. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section id={e.id} aria-labelledby={`${e.id}-h`} className="scroll-mt-24 border-t border-ink-600 py-10">
      <div className="grid gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="min-w-0">
          <h3 id={`${e.id}-h`} className="text-2xl">{e.title}</h3>
          <p className="mt-2 break-all font-mono text-sm text-fg-soft"><span className="mr-2 font-semibold text-accent-text">GET</span>/api/v1{e.path}</p>
          {e.text && <p className="mt-3 text-fg-soft">{e.text}</p>}
          {e.gives.length > 0 && (
            <p className="mt-3 text-sm text-fg-muted">
              Answers with:{" "}
              {e.gives.map((g, i) => <span key={g.id}>{i > 0 && ", "}<a href={`#${g.id}`} className="link">{g.name}</a></span>)}
            </p>
          )}
          <form onSubmit={(ev) => void send(ev)} noValidate className="mt-5">
            {e.params.length > 0 && (
              <ul className="border-t border-ink-600">
                {e.params.map((p) => {
                  const f = `${id}-${p.name}`;
                  return (
                    <li key={p.name} className="grid gap-x-5 gap-y-2 border-b border-ink-600 py-3.5 sm:grid-cols-[minmax(0,1fr)_11rem]">
                      <div className="min-w-0">
                        <label htmlFor={f} className="font-mono text-sm font-semibold text-fg">{p.name}</label>
                        <span className="ml-2 text-xs text-fg-muted">{p.type}{p.required && <span className="ml-2 font-semibold text-warn">required</span>}</span>
                        <p id={`${f}-t`} className="mt-1 text-sm text-fg-muted">{p.text}</p>
                      </div>
                      {p.options.length ? (
                        <select id={f} aria-describedby={`${f}-t`} value={v[p.name] ?? ""} onChange={(x) => setV({ ...v, [p.name]: x.target.value })} className="input h-11 self-start py-0 font-mono text-sm">
                          <option value="">not set</option>
                          {p.options.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      ) : (
                        <input id={f} aria-describedby={`${f}-t`} value={v[p.name] ?? ""} onChange={(x) => setV({ ...v, [p.name]: x.target.value })} placeholder={p.example} autoComplete="off" autoCapitalize="off" spellCheck={false} className="input h-11 self-start py-0 font-mono text-sm" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1 basis-56">
                <label htmlFor={`${id}-key`} className="field-label">Your key</label>
                <input id={`${id}-key`} type="text" value={apiKey} onChange={(x) => setApiKey(x.target.value)} placeholder="onus_..." autoComplete="off" autoCapitalize="off" spellCheck={false} data-1p-ignore className="input h-11 py-0 font-mono text-sm" />
              </div>
              <Button type="submit" loading={busy}><Play className="h-4 w-4" aria-hidden /> Try it</Button>
            </div>
            {problem && <p role="alert" className="field-error">{problem}</p>}
          </form>
        </div>
        <div className="min-w-0 space-y-4 xl:sticky xl:top-24 xl:self-start">
          <div className="overflow-hidden rounded-card border border-ink-600 bg-ink-900">
            <div className="flex items-center justify-between gap-2 border-b border-ink-600 bg-ink-850 pr-1.5">
              <div role="tablist" aria-label="Language" className="flex">
                {LANGS.map((l) => (
                  <button key={l} type="button" role="tab" aria-selected={l === lang} onClick={() => setLang(l)} className={cx("min-h-[44px] border-b-2 px-3.5 text-sm font-semibold", l === lang ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg")}>{l}</button>
                ))}
              </div>
              <CopyButton text={codeFor(lang, url)} label={`Copy the ${lang} code`} />
            </div>
            <Code label={`${e.title} in ${lang}`}>{codeFor(lang, url)}</Code>
          </div>
          <div className="overflow-hidden rounded-card border border-ink-600 bg-ink-900" aria-live="polite">
            <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-3 border-b border-ink-600 bg-ink-850 px-4 text-sm">
              <span className="font-semibold text-fg">{reply ? "Live answer" : "Sample answer"}</span>
              {reply && (
                <span className="font-mono text-xs text-fg-muted">
                  <span className={reply.status < 300 ? "text-success" : "text-danger"}>{reply.status}</span>
                  {reply.left !== null && ` · ${reply.left} of ${reply.limit} calls left today`}
                </span>
              )}
            </div>
            <Code json label={reply ? "Live answer" : "Sample answer"}>{reply?.body ?? JSON.stringify(e.sample, null, 2)}</Code>
          </div>
        </div>
      </div>
    </section>
  );
}

function Text({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 border-t border-ink-600 py-10">
      <h2 id={`${id}-h`} className="text-3xl">{title}</h2>
      <div className="mt-4 max-w-2xl space-y-4 text-fg-soft">{children}</div>
    </section>
  );
}

const C = ({ children }: { children: ReactNode }) => <code className="break-words rounded-sm bg-ink-800 px-1.5 py-0.5 font-mono text-[0.875em] text-fg">{children}</code>;

/** The page a part belongs to is the one nearest the top of the window. */
function useWhere(ids: string[]) {
  const [here, setHere] = useState(ids[0]);
  useEffect(() => {
    const look = () => {
      let now = ids[0];
      for (const id of ids) if ((document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 160) now = id;
      setHere(now);
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [ids]);
  return here;
}

const NAV: Array<{ title: string; items: Array<{ id: string; title: string }> }> = [
  { title: "Begin", items: PARTS },
  ...GROUPS.map((g) => ({ title: g, items: ENDPOINTS.filter((e) => e.group === g).map((e) => ({ id: e.id, title: e.title })) })),
  { title: "What comes back", items: SHAPE_LIST.map((s) => ({ id: s.id, title: s.name })) },
  { title: "Good to know", items: MORE },
];
const IDS = NAV.flatMap((g) => g.items.map((i) => i.id));

export default function DevelopersPage() {
  const [lang, setLang] = useState<Lang>("cURL");
  const [apiKey, setApiKey] = useState("");
  const [typed, setTyped] = useState("");
  const find = usePageSearch();
  const box = useRef<HTMLInputElement>(null);
  const here = useWhere(IDS);
  const searching = typed.trim().length > 1;
  const found = useMemo(() => (searching ? find(typed) : []), [find, typed, searching]);
  const go = () => setTyped("");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
      e.preventDefault();
      box.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const search = (
    <div className="relative">
      <label htmlFor="docs-search" className="sr-only">Search the docs</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input ref={box} id="docs-search" type="search" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setTyped(""); if (e.key === "Enter" && found[0]) { window.location.hash = found[0].slug; setTyped(""); } }} placeholder="Search the docs" autoComplete="off" className="input h-11 py-0 pl-9" />
      <p role="status" className="sr-only">{searching ? `${found.length} found` : ""}</p>
      {searching && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-96 overflow-auto rounded-card border border-line bg-ink-900 py-1.5 lg:w-96">
          {found.length === 0 && <li className="px-4 py-3 text-sm text-fg-muted">Nothing fits. Try a field or an error code.</li>}
          {found.map((f) => (
            <li key={f.slug}>
              <a href={`#${f.slug}`} onClick={go} className="block px-4 py-2.5 hover:bg-ink-800 focus-visible:bg-ink-800">
                <span className="block font-semibold text-fg">{f.title}</span>
                <span className="line-clamp-1 text-sm text-fg-muted">{f.summary}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1440px] px-6 py-10 sm:py-14 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
      <div className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-visible">
        {search}
        <nav aria-label="On this page" className="mt-6 hidden max-h-[calc(100vh-12rem)] overflow-y-auto pb-6 lg:block">
          {NAV.map((g) => (
            <div key={g.title} className="mb-5">
              <p className="label">{g.title}</p>
              <ul className="mt-1.5 border-l border-ink-600">
                {g.items.map((i) => (
                  <li key={i.id}><a href={`#${i.id}`} aria-current={here === i.id ? "location" : undefined} className="-ml-px block border-l-2 border-transparent py-1 pl-3.5 text-sm leading-snug text-fg-muted hover:text-fg aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-fg">{i.title}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <details className="group mt-3 rounded-card border border-ink-600 bg-ink-900 lg:hidden">
          <summary className="flex min-h-[44px] cursor-pointer items-center justify-between px-4 font-semibold text-fg">On this page <ChevronDown className="h-5 w-5 text-fg-muted transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="border-t border-ink-600 px-4 py-2 sm:columns-2">
            {NAV.flatMap((g) => g.items).map((i) => <li key={i.id}><a href={`#${i.id}`} className="link inline-flex min-h-[36px] items-center text-sm">{i.title}</a></li>)}
          </ul>
        </details>
      </div>

      <div className="mt-10 min-w-0 lg:mt-0">
        <header>
          <p className="eyebrow mb-3">Developers</p>
          <h1 className="display text-display-l">The ONUS API</h1>
          <p className="mt-5 max-w-2xl text-lg text-fg">Look up public songs, artists, playlists and what is on the radio, from your own site, app or bot. It is free, and it only looks things up.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href="#keys" className={buttonClass("primary")}>Get a key</a>
            <a href="/developers/openapi.json" className={buttonClass("secondary")}><FileJson className="h-4 w-4" aria-hidden /> OpenAPI file</a>
          </div>
        </header>

        <section id="start" aria-labelledby="start-h" className="mt-14 scroll-mt-24">
          <h2 id="start-h" className="text-3xl">Start here</h2>
          <ol className="mt-5 max-w-2xl space-y-5 text-fg-soft">
            <li className="flex gap-4"><span className="boxnum mt-0.5" aria-hidden>1</span><span><strong className="text-fg">Make a key</strong> under <a href="#keys" className="link">Your keys</a>. It needs an ONUS account and takes a moment.</span></li>
            <li className="flex gap-4"><span className="boxnum mt-0.5" aria-hidden>2</span><span><strong className="text-fg">Send it with every call</strong>, in a header: <C>Authorization: Bearer onus_your_key</C></span></li>
            <li className="flex gap-4"><span className="boxnum mt-0.5" aria-hidden>3</span><span><strong className="text-fg">Link back.</strong> Every song, artist and playlist comes with its <C>page</C>. Send people there to listen.</span></li>
          </ol>
          <p className="mt-6 max-w-2xl text-fg-soft">Answers are JSON (text that programs read). What you asked for is in <C>data</C>, and a problem is in <C>error</C>. Fill in the fields of any call below and the code beside it changes with you.</p>
        </section>

        <ApiKeys className="mt-10 max-w-3xl" onKey={setApiKey} />

        <div className="mt-14">
          {GROUPS.map((g) => (
            <div key={g}>
              <h2 className="text-3xl">{g}</h2>
              <div className="mb-6 mt-4">{ENDPOINTS.filter((e) => e.group === g).map((e) => <Call key={e.id} e={e} lang={lang} setLang={setLang} apiKey={apiKey} setApiKey={setApiKey} />)}</div>
            </div>
          ))}
        </div>

        <h2 className="text-3xl">What comes back</h2>
        <div className="mt-6 grid gap-x-12 gap-y-10 xl:grid-cols-2">
          {SHAPE_LIST.map((s) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="min-w-0 scroll-mt-24">
              <h3 id={`${s.id}-h`} className="text-xl">{s.name}</h3>
              <p className="mt-1 text-sm text-fg-muted">{s.text}</p>
              <dl className="mt-3 border-t border-ink-600">
                {s.fields.map((f) => (
                  <div key={f.name} className="border-b border-ink-600 py-2.5">
                    <dt><span className="font-mono text-sm font-semibold text-fg">{f.name}</span><span className="ml-2 text-xs text-fg-muted">{f.type}</span></dt>
                    <dd className="mt-0.5 text-sm text-fg-soft">{f.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="mt-14">
          <Text id="pages" title="Page by page">
            <p>A list holds up to 50 things at a time. When there are more, the answer has a <C>next</C> value. Send it back as <C>cursor</C>, with the same filters, to get the next page. On the last page, <C>next</C> is null.</p>
          </Text>
          <Text id="limits" title="Limits">
            <p>Each key has 1,000 calls a day and 60 a minute. The day starts at midnight UTC. Your card under <a href="#keys" className="link">Your keys</a> shows the numbers for your own keys.</p>
            <p>Every answer says where you stand: <C>X-RateLimit-Limit</C> is your calls for the day, <C>X-RateLimit-Remaining</C> is what is left, and <C>X-RateLimit-Reset</C> is when the day starts again, in seconds since 1970. After a 429, wait for the seconds in <C>Retry-After</C>.</p>
            <p>For the radio, ask again after <C>ends_at</C> instead of every few seconds.</p>
            <p>Calls work from a web page too, but anyone can read a key that is in a page's code. Keep the key on your server, and let your page ask your server.</p>
          </Text>
          <section id="errors" aria-labelledby="errors-h" className="scroll-mt-24 border-t border-ink-600 py-10">
            <h2 id="errors-h" className="text-3xl">Errors</h2>
            <p className="mt-4 max-w-2xl text-fg-soft">An error has a <C>code</C> for your program and a <C>message</C> that says what to do.</p>
            <ul className="mt-5 max-w-3xl border-t border-ink-600">
              {ERRORS.map((x) => (
                <li key={x.code} id={`error-${x.code}`} className="grid scroll-mt-24 gap-x-6 gap-y-1 border-b border-ink-600 py-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
                  <span className="font-mono text-sm"><span className="mr-3 text-fg-muted">{x.status}</span><span className="font-semibold text-fg">{x.code}</span></span>
                  <span className="text-sm text-fg-soft">{x.text}</span>
                </li>
              ))}
            </ul>
          </section>
          <Text id="rules" title="Rules">
            <ul className="list-disc space-y-2.5 pl-5 marker:text-fg-subtle">
              <li>Link to the ONUS page of anything you show, with the artist's name beside the song.</li>
              <li>Look things up again within 24 hours. When an answer is <C>not_found</C>, take it out of your app: the song is gone, or its artist keeps it out of other apps.</li>
              <li>Song files are not part of the API. To play a song on your site, use the <Link to="/help/press-kit-and-website-player" className="link">ONUS player for other websites</Link>.</li>
              <li>Show <C>ai_label</C> as it is, or leave it out. It is the artist's own choice.</li>
              <li>Keep your key private. One person has up to 2 keys.</li>
            </ul>
            <p>The full rules are in the <Link to="/terms" className="link">Terms</Link>. Artists choose in <Link to="/settings" className="link">Settings</Link> whether other apps can look up their songs.</p>
          </Text>
          <Text id="changes" title="Versions">
            <p>The version is in the address: <C>/api/v1</C>. In v1, new fields and new calls can be added, so let your program skip what it doesn't know. A change that would break a program gets a new number.</p>
            <p>The <a href="/developers/openapi.json" className="link">OpenAPI file</a> describes every call for tools like Postman, or for making a client by itself.</p>
          </Text>
        </div>
      </div>
    </div>
  );
}
