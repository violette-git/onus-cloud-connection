/**
 * /songs/new, the one box for adding songs: song files, a ZIP of them and pasted links all go in the same place.
 * Files say their own title, Suno link, name, cover and lyrics (read on this device), so a tagged Suno download needs
 * nothing typed. The person picks one AI label for them all, answers the rights questions once, and presses one button.
 *
 * A song shared from another app (Share in the Suno app, then ONUS) lands here too, as /songs/new?shared=1: see
 * src/lib/features/new/shareIn.ts. It only fills the list. Nothing goes up until the person presses Add.
 *
 * Files that don't say they are from Suno get one question for all of them: what were they made with? The genres,
 * style and credits they share are filled in from the person's last song made the same way.
 *
 * Anyone who wants every field at once uses the full form: /songs/new?tool=... (src/pages/SongNew.tsx). The list and
 * the sending are in src/hooks/useAddSongs.ts.
 *
 * The "Song file uploads" switch (feature_flags.song_files) and the file storage only stop the files: songs still go
 * up as links, with the details read from the files.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, Check, ChevronDown, FolderOpen, Info, Plus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { peekDraft, useDraft } from "../hooks/useDraft";
import { useAddSongs, type AddRow, type FileRights } from "../hooks/useAddSongs";
import { useFlag } from "../lib/flags";
import { friendlyError } from "../lib/errors";
import { fetchIsRadioAdmin } from "../lib/features/radioStream";
import { fetchRadioStatus, radioKeys } from "../lib/features/radio";
import {
  HELD_WORDS,
  SONG_FILE_DAILY,
  bulkFileKeys,
  fetchSongFileAllowance,
  isNoDailyLimit,
  listMySongsForFiles,
  setStandingRights,
  standingKeys,
  type MySongForFiles,
} from "../lib/features/songFile";
import { confirmSunoName, fetchMySunoNames, sunoNameKeys } from "../lib/features/sunoNames";
import { askedRows, canChoose, choiceLabel, goingNow, orderRows, toolChoices, toolIdOf, type RowPlan, type ToolChoice } from "../lib/features/new/addSongs";
import { hasSongLink, readPaste, readSongPages } from "../lib/features/new/songLinks";
import { looksPasted } from "../lib/features/new/sunoLink";
import { justAdded, rememberAdded, type JustAdded } from "../lib/features/new/justAdded";
import { SHARED_EVENT, giveBack, readShared, registerShareSource, takeShared, type SharedIn } from "../lib/features/new/shareIn";
import { webShareSource } from "../lib/features/new/shareInWeb";
import { filePlanOptions, radioPreview } from "../lib/features/songToolRules";
import { toolInfo, type AiLevel, type ToolId } from "../lib/tools";
import { canShareIn } from "../native/shareIn";
import { AddSongRow, RowCover } from "../components/add/AddRow";
import {
  BatchRights,
  NO_ANSWERS,
  NO_TOOL_ANSWERS,
  OTHER_PLAN,
  RightsHeading,
  StandingLine,
  ToolRights,
  rightsMissing,
  toolRightsMissing,
  type RightsAnswers,
  type RightsErrors,
  type ToolAnswers,
  type ToolRightsErrors,
} from "../components/add/BatchRights";
import { FinishSongs, lacksGenre, type FinishSong } from "../components/add/FinishSongs";
import { MadeWith } from "../components/add/MadeWith";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { Toggle, focusFirstInvalid } from "../components/Field";
import { FoundingLeft } from "../components/growth/Founding";
import { AiLevelPicker } from "../components/SongToolFields";
import { useStandingRights } from "../components/StandingRights";
import { ErrorState } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, buttonClass, cx } from "../components/ui";

const ACCEPT = ".mp3,.m4a,.wav,.zip,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/wave,application/zip,application/x-zip-compressed";
/** Rows shown at first, and with each "Show more". */
const FIRST = 12;
const MORE = 40;
const NO_LINKS = "There's no song link in that. Paste the link to the song itself. On Suno, open the song, choose Share, then Copy link.";
const FULL_FORM = "/songs/new?tool=suno";
const SHARED_NO_LINK = "What you shared has no Suno song link in it. On Suno, open the song, choose Share, then Copy link, and paste it here.";
const SHARED_LOST = "Your phone didn't hand the file over. Choose it here instead.";
const SHARED_MISSED = "The song didn't come along this time. Paste its Suno link here, or choose its file.";

registerShareSource(() => webShareSource());

const songs = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;
const files = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

export default function AddSongsPage() {
  const { user, profile } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const toast = useToast();
  const songsQ = useQuery({ queryKey: bulkFileKeys.songs(uid), queryFn: () => listMySongsForFiles(uid), enabled: Boolean(uid) });
  const statusQ = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });
  const allowQ = useQuery({ queryKey: bulkFileKeys.allowance(uid), queryFn: fetchSongFileAllowance, enabled: Boolean(uid), staleTime: 15_000 });
  const namesQ = useQuery({ queryKey: sunoNameKeys.mine(uid), queryFn: fetchMySunoNames, enabled: Boolean(uid), staleTime: 60_000, retry: false });
  const standingQ = useStandingRights(uid);
  const standing = standingQ.data ?? null;
  // The owner's switch pauses files for everyone except the owners themselves.
  const filesOn = useFlag("song_files");
  const ownerQ = useQuery({ queryKey: ["radio-admin", user?.id], enabled: Boolean(user) && !filesOn, queryFn: fetchIsRadioAdmin });
  const paused = (!filesOn && ownerQ.data !== true) || statusQ.data?.uploads === false;

  const [answers, setAnswers] = useState<RightsAnswers>(NO_ANSWERS);
  const [rightsErrors, setRightsErrors] = useState<RightsErrors>({});
  const [toolAnswers, setToolAnswers] = useState<ToolAnswers>(NO_TOOL_ANSWERS);
  const [toolErrors, setToolErrors] = useState<ToolRightsErrors>({});
  const [madeError, setMadeError] = useState(false);
  const [level, setLevel] = useState<AiLevel | null>(null);
  const [levelError, setLevelError] = useState<string | undefined>();
  const [lyrics, setLyrics] = useState(true);
  const [askError, setAskError] = useState(false);
  const [sentKeys, setSentKeys] = useState<string[] | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [shown, setShown] = useState(FIRST);
  const formRef = useRef<HTMLFormElement>(null);
  const askRef = useRef<HTMLDivElement>(null);
  const madeRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const free = !standing && answers.plan === "free";
  const mine = useMemo(() => songsQ.data ?? [], [songsQ.data]);
  /** Tools whose files stay behind, because of the plan they were made on. */
  const behind = useMemo(() => new Set<ToolId>([...(free ? (["suno"] as const) : []), ...(Object.keys(toolAnswers.plans) as ToolId[]).filter((t) => toolAnswers.plans[t] === OTHER_PLAN)]), [free, toolAnswers.plans]);
  const box = useAddSongs({ uid, songs: mine, sendFiles: !paused, behind, names: namesQ.data ?? null });
  const { rows, plans, choices, running } = box;
  const ready = songsQ.isSuccess;

  /* What needed the person a moment ago stays at the top, so nothing jumps while they type. */
  const held = useRef(new Set<string>());
  for (const [k, p] of plans) if (p.need && !running) held.current.add(k);
  const settle = () => {
    held.current = new Set([...plans].filter(([, p]) => p.need).map(([k]) => k));
  };
  const ordered = useMemo(() => orderRows(rows, plans, held.current), [rows, plans]);
  const targets = useMemo(() => mine.filter((s) => !s.file_status && !toolInfo(s.made_with).linkOnly).sort((a, b) => a.title.localeCompare(b.title)), [mine]);

  const going = goingNow(plans);
  const goingFiles = going.filter((k) => plans.get(k)!.withFile).length;
  const makes = going.filter((k) => !plans.get(k)!.songId).length;
  const needs = rows.filter((r) => plans.get(r.key)?.need).length;
  /** Songs that wait for the one question, which is asked when Add is pressed at the latest. */
  const unsaid = rows.filter((r) => plans.get(r.key)?.need === "tool").length;
  const reading = rows.filter((r) => plans.get(r.key)?.group === "reading").length;
  const settled = rows.filter((r) => plans.get(r.key)?.group === "settled").length;
  const labelled = (r: AddRow) => {
    const id = plans.get(r.key)?.songId;
    return Boolean(id && box.songById.get(id)?.ai_level);
  };
  const live = (r: AddRow) => !["settled", "done", "reading"].includes(plans.get(r.key)?.group ?? "reading");
  const isHuman = (r: AddRow) => choices.get(r.key) === "human";
  const wantLabel = rows.filter((r) => !isHuman(r) && plans.get(r.key)?.group !== "settled" && plans.get(r.key)?.group !== "done" && !labelled(r));
  const withLyrics = rows.filter((r) => r.lyrics && plans.get(r.key)?.group !== "settled" && plans.get(r.key)?.group !== "done").length;
  /* The songs with files, by what they were made with: Suno's have their own questions, every other tool its own. */
  const withFiles = rows.filter((r) => r.kind === "file" && live(r) && !r.noFile);
  const sunoFiles = withFiles.some((r) => choices.get(r.key) === "suno");
  const fileTools = [...new Set(withFiles.flatMap((r) => choices.get(r.key) ?? []).map(toolIdOf))].filter((t) => t !== "suno");
  const toolBlocks = fileTools.map((id) => {
    const by = withFiles.map((r) => choices.get(r.key)).filter((c): c is ToolChoice => Boolean(c && toolIdOf(c) === id));
    return { id, heading: by.every((c) => c === "human") ? choiceLabel("human") : `Made with ${id === "other" ? "another tool" : toolInfo(id).label}` };
  });
  const hasFiles = sunoFiles || fileTools.length > 0;
  const manyKinds = fileTools.length + (sunoFiles ? 1 : 0) > 1;
  /** Why a tool's files stay off the radio, or null when they can play there. */
  const noRadio = (c: ToolChoice | null | undefined): string | null => {
    if (!c || c === "suno") return null;
    const r = radioPreview({ tool: toolIdOf(c), madePlan: toolAnswers.plans[toolIdOf(c)] ?? null });
    return r.ok ? null : r.text;
  };
  const goingRadio = going.filter((k) => plans.get(k)!.withFile && !noRadio(choices.get(k))).length;

  /* The question about songs that don't say Suno. Once it is there it stays while they are, so the list doesn't jump. */
  const asked = askedRows(rows);
  const madeShown = useRef(false);
  madeShown.current = asked.length > 0 || (madeShown.current && rows.some(canChoose));
  const news = rows.filter((r) => live(r) && choices.get(r.key) && choices.get(r.key) !== "suno" && !plans.get(r.key)?.songId);
  const mainChoice = box.tool && box.tool !== "suno" && news.some((r) => choices.get(r.key) === box.tool) ? box.tool : (news[0] && choices.get(news[0].key)) || "other";
  const shared = box.detailsOf(mainChoice);
  const detailsFor = (r: AddRow) => {
    const c = choices.get(r.key);
    return c && c !== "suno" ? box.detailsOf(c).details : null;
  };
  const left = allowQ.data === undefined || isNoDailyLimit(allowQ.data) ? null : allowQ.data;

  /* Links people pasted are kept on this device until they are added. (Files can't be.) */
  const [draft, setDraft] = useDraft<{ links: { url: string; title: string }[] }>("song-links", { links: [] });
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || restored.current) return;
    restored.current = true;
    const back = draft.links.flatMap((l) => readPaste(l.url).links.map((x) => ({ ...x, title: l.title })));
    if (back.length) box.addLinks(back);
    const pages = draft.links.flatMap((l) => readSongPages(l.url).pages.map((x) => ({ ...x, title: l.title })));
    if (pages.length) box.addPages(pages);
  }, [ready]);
  const keep = JSON.stringify(rows.filter((r) => r.kind === "link" && r.state !== "done" && plans.get(r.key)?.group !== "settled").map((r) => ({ url: r.page || r.link, title: r.title })));
  useEffect(() => {
    if (restored.current) setDraft({ links: JSON.parse(keep) });
  }, [keep, setDraft]);

  /* ---------- getting songs in ---------- */

  const addFiles = useCallback(
    (list: File[]) => {
      setSentKeys(null);
      settle();
      void box.addFiles(list);
    },
    [box.addFiles, plans],
  );
  const addText = useCallback(
    (text: string): boolean => {
      settle();
      const n = box.addText(text);
      if (!n) return false;
      setSentKeys(null);
      // Links need titles, so the first one is ready for typing.
      setTimeout(() => listRef.current?.querySelector<HTMLInputElement>("[data-ask]")?.focus(), 80);
      return true;
    },
    [box.addText, plans],
  );
  const [dragging, setDragging] = useState(false);
  const can = ready && !running;
  const latest = useRef({ can, addFiles, addText });
  latest.current = { can, addFiles, addText };
  useEffect(() => {
    // Files may land anywhere on the page, and a paste works without finding the box first.
    const isFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    const over = (e: DragEvent) => {
      if (!isFiles(e)) return;
      e.preventDefault();
      if (latest.current.can) setDragging(true);
    };
    const leave = (e: DragEvent) => void (e.relatedTarget === null && setDragging(false));
    const drop = (e: DragEvent) => {
      if (!isFiles(e)) return;
      e.preventDefault();
      setDragging(false);
      if (latest.current.can) latest.current.addFiles(Array.from(e.dataTransfer?.files ?? []));
    };
    const paste = (e: ClipboardEvent) => {
      const at = e.target as HTMLElement | null;
      if (!latest.current.can || at?.closest?.("input, textarea, select, [contenteditable]")) return;
      const got = Array.from(e.clipboardData?.files ?? []);
      if (got.length) latest.current.addFiles(got);
      else latest.current.addText(e.clipboardData?.getData("text") ?? "");
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, []);

  /* ---------- shared from another app ---------- */

  const [params, setParams] = useSearchParams();
  const [shareWaits, setShareWaits] = useState(false);
  const [sharedNote, setSharedNote] = useState<string | null>(null);
  /** This list has a shared song in it, so the next one probably comes the same way. */
  const [byShare, setByShare] = useState(false);
  const missed = useRef(false);
  useEffect(() => {
    if (params.get("shared") !== "1") return;
    missed.current = params.get("missed") === "1";
    setShareWaits(true);
    // Out of the address, so a reload or the back button doesn't ask again.
    setParams((p) => (p.delete("shared"), p.delete("missed"), p), { replace: true });
  }, [params, setParams]);
  useEffect(() => {
    const told = (e: Event) => {
      e.preventDefault(); // the box is open and takes it
      setShareWaits(true);
    };
    window.addEventListener(SHARED_EVENT, told);
    return () => window.removeEventListener(SHARED_EVENT, told);
  }, []);
  const addShared = (s: SharedIn | null) => {
    const { links, more } = s ? readShared(s) : { links: [], more: 0 };
    const some = Boolean(links.length || s?.files.length);
    setSharedNote(s?.lost ? SHARED_LOST : some ? null : s ? SHARED_NO_LINK : missed.current ? SHARED_MISSED : null);
    missed.current = false;
    if (!some) return;
    // From the last screen: what is up leaves the list, what still waits stays.
    if (sentKeys) again();
    else settle();
    setByShare(true);
    // One file with one link is one song: the link is for a file that doesn't hold its own.
    const pair = s!.files.length === 1 && links.length === 1 ? links[0]! : undefined;
    if (links.length && !pair) box.addLinks(links, more);
    if (s!.files.length) void box.addFiles(s!.files, pair);
    setTimeout(() => listRef.current?.querySelector<HTMLInputElement>("[data-ask]")?.focus(), 80);
  };
  const addSharedNow = useRef(addShared);
  addSharedNow.current = addShared;
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  useEffect(() => {
    // While songs go up it waits its turn.
    if (!shareWaits || !can) return;
    setShareWaits(false);
    void takeShared().then((s) => {
      if (here.current) addSharedNow.current(s);
      else if (s) giveBack(s);
    });
  }, [shareWaits, can]);

  /* ---------- sending ---------- */

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (box.asking && !paused && !free) {
      setAskError(true);
      askRef.current?.scrollIntoView({ block: "center" });
      askRef.current?.querySelector("button")?.focus();
      return;
    }
    if (unsaid) {
      setMadeError(true);
      madeRef.current?.scrollIntoView({ block: "start" });
      madeRef.current?.querySelector("input")?.focus({ preventScroll: true });
      return;
    }
    const wants = going.some((k) => {
      const r = rows.find((x) => x.key === k)!;
      return !r.level && !labelled(r) && !isHuman(r);
    });
    const noLabel = wants && !level;
    /** The tools whose files go up now. */
    const sending = new Set(going.filter((k) => plans.get(k)!.withFile).map((k) => toolIdOf(choices.get(k) ?? "suno")));
    const wrong = sending.has("suno") && !standing ? rightsMissing(answers) : {};
    const others = [...sending].filter((t) => t !== "suno");
    const otherWrong = toolRightsMissing(others, toolAnswers);
    setLevelError(noLabel ? "Pick the AI label that fits these songs. You decide which one." : undefined);
    setRightsErrors(wrong);
    setToolErrors(otherWrong);
    if (noLabel || Object.keys(wrong).length || Object.keys(otherWrong).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    const rights: Partial<Record<ToolId, FileRights>> = {};
    for (const t of others) if (toolAnswers.pro) rights[t] = { standing: false, plan: filePlanOptions(t).length ? (toolAnswers.plans[t] ?? null) : null, pro: toolAnswers.pro };
    if (sending.has("suno") && standing) rights.suno = { standing: true, plan: standing.plan, pro: standing.pro_group };
    else if (sending.has("suno") && answers.plan && answers.plan !== "free" && answers.pro) {
      const suno: FileRights = { standing: false, plan: answers.plan, pro: answers.pro };
      rights.suno = suno;
      if (answers.always)
        try {
          await setStandingRights(answers.plan, answers.pro, answers.mine, answers.license);
          suno.standing = true;
          void qc.invalidateQueries({ queryKey: standingKeys.mine(uid) });
        } catch {
          toast.show("ONUS could not keep your rights answers for next time. These songs still go up with them.", "info");
        }
    }
    setOpenKey(null);
    settle();
    try {
      const { sent } = await box.send({ level, lyrics, rights });
      if (sent.length) setSentKeys(sent);
      else toast.error("No song went up. The list says why.");
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not check how many files you can add today. Try again in a minute."));
    }
  };

  const again = () => {
    box.clearDone();
    held.current = new Set();
    setSentKeys(null);
    setSharedNote(null);
    setLevel(null);
    setToolAnswers(NO_TOOL_ANSWERS);
    setToolErrors({});
    setShown(FIRST);
    window.scrollTo({ top: 0 });
  };

  const trail = profile?.handle ? [{ to: `/u/${profile.handle}?tab=songs`, label: "Your songs" }] : [];
  const page = (children: ReactNode, wide = false) => (
    <div className="container-onus py-8 sm:py-12">
      <div className={cx("mx-auto flex flex-col gap-7", wide ? "max-w-5xl" : "max-w-2xl")}>{children}</div>
    </div>
  );

  if (sentKeys && !running)
    return page(<Done uid={uid} rows={rows} plans={plans} choices={choices} sent={sentKeys} songById={box.songById} onAgain={again} handle={profile?.handle ?? null} byShare={byShare} />);

  const full = rows.length > 0;
  const total = rows.filter((r) => ["queued", "working", "done", "limit", "failed"].includes(r.state)).length;
  const finished = rows.filter((r) => ["done", "limit", "failed"].includes(r.state)).length;

  return page(
    <>
      <div className="flex flex-col gap-6">
        <Breadcrumbs trail={trail} current="Add songs" />
        <PageHeader title="Add songs" />
      </div>

      {songsQ.isError ? (
        <ErrorState error={songsQ.error} onRetry={() => void songsQ.refetch()} />
      ) : (
        <>
          {!full ? <LeftOver uid={uid} songs={mine} /> : null}
          <PickBox can={can} full={full} dragging={dragging} opening={box.opening} paused={paused} onFiles={addFiles} onText={addText} />
          {box.notes.length || box.slow || sharedNote ? (
            <div role="status" className="flex flex-col gap-2 text-sm text-fg-soft">
              {[...(sharedNote ? [sharedNote] : []), ...box.notes, ...(box.slow ? ["That's a lot of short links. ONUS looks them up a few at a time, so the last ones take a minute or two. You can type titles while you wait."] : [])].map((n) => (
                <p key={n} className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden /> <span>{n}</span>
                </p>
              ))}
            </div>
          ) : null}

          {full ? (
            <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-8">
              <section aria-labelledby="add-list-h" className="min-w-0">
                {box.asking && !paused ? <NameQuestion name={box.asking} uid={uid} boxRef={askRef} error={askError} onNo={(n) => (setAskError(false), box.setNotMine((x) => [...x, n]))} onYes={() => setAskError(false)} /> : null}
                {!running && (madeShown.current || news.length) ? (
                  <MadeWith
                    boxRef={madeRef}
                    asked={madeShown.current ? Math.max(1, asked.length) : 0}
                    options={toolChoices(asked)}
                    tool={box.tool}
                    onTool={(t) => {
                      setMadeError(false);
                      box.setTool(t);
                    }}
                    error={!madeError || !unsaid ? undefined : rows.length === 1 ? "Pick what you made it with." : "Pick what you made them with. One song can differ: open it in the list."}
                    makes={news.length}
                    details={shared.details}
                    filled={shared.filled}
                    onDetails={(c) => box.setDetails((d) => ({ ...d, ...c }))}
                  />
                ) : null}
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 id="add-list-h" className="text-xl">
                    {songs(rows.length)}
                  </h2>
                  <p className="text-sm text-fg-muted" aria-live="polite">
                    {[reading ? `${reading} being read` : "", going.length && !running ? `${going.length} ready` : "", needs ? `${needs} ${needs === 1 ? "needs" : "need"} you` : "", settled ? `${settled} already here or doubled` : ""].filter(Boolean).join(", ")}
                  </p>
                </div>
                <ul ref={listRef} data-add-list className="card overflow-hidden" aria-label="Songs to add">
                  {ordered.slice(0, shown).map((r) => (
                    <AddSongRow
                      key={r.key}
                      row={r}
                      plan={plans.get(r.key)!}
                      held={held.current.has(r.key)}
                      open={openKey === r.key}
                      onOpen={setOpenKey}
                      songs={box.songById}
                      targets={targets}
                      choice={choices.get(r.key) ?? null}
                      rest={box.tool}
                      details={detailsFor(r)}
                      noRadio={noRadio(choices.get(r.key))}
                      locked={running}
                      onPatch={box.patch}
                      onRemove={box.remove}
                    />
                  ))}
                </ul>
                {ordered.length > shown ? (
                  <Button variant="secondary" className="mt-3 w-full" onClick={() => setShown((n) => n + MORE)}>
                    Show {Math.min(MORE, ordered.length - shown)} more of {ordered.length}
                  </Button>
                ) : null}
              </section>

              <form ref={formRef} onSubmit={(e) => void submit(e)} noValidate data-add-next className={cx("card flex min-w-0 flex-col gap-6 p-5", (running || !hasFiles || paused || (!fileTools.length && (standing || free))) && "lg:sticky lg:top-20")} aria-label="Before they go up">
                {running ? (
                  <div role="status" aria-live="polite" className="flex flex-col gap-3">
                    <p className="font-display text-2xl font-extrabold uppercase stretch-75">
                      {finished} of {total} done
                    </p>
                    <progress className="radio-progress h-2 w-full" max={Math.max(1, total)} value={finished} aria-label="Songs done" />
                    <p className="text-sm text-fg-muted">Keep this page open until they're all up.</p>
                  </div>
                ) : (
                  <>
                    {wantLabel.length ? (
                      <AiLevelPicker
                        required
                        legend={wantLabel.length === 1 ? "AI label" : `AI label for all ${wantLabel.length} songs`}
                        value={level}
                        onChange={(v) => {
                          setLevel(v);
                          setLevelError(undefined);
                        }}
                        error={levelError}
                      />
                    ) : null}
                    {withLyrics ? (
                      <Toggle checked={lyrics} onChange={setLyrics} label={`Add the lyrics found in ${files(withLyrics)}`} description={lyrics ? "They show on the song's page." : "The lyrics stay out."} />
                    ) : null}
                    {manyKinds && sunoFiles && !paused ? <RightsHeading>Made with Suno</RightsHeading> : null}
                    {sunoFiles && !paused ? (
                      standing ? (
                        <StandingLine standing={standing} />
                      ) : (
                        <BatchRights
                          value={answers}
                          onChange={(a) => {
                            setAnswers(a);
                            setRightsErrors((x) => {
                              const still = rightsMissing(a);
                              return Object.fromEntries(Object.entries(x).filter(([k]) => k in still));
                            });
                          }}
                          errors={rightsErrors}
                        />
                      )
                    ) : null}
                    {fileTools.length && !paused ? (
                      <ToolRights
                        tools={toolBlocks}
                        headings={manyKinds}
                        value={toolAnswers}
                        onChange={(a) => {
                          setToolAnswers(a);
                          setToolErrors((x) => {
                            const still = toolRightsMissing(fileTools, a);
                            return Object.fromEntries(Object.entries(x).filter(([k]) => k in still));
                          });
                        }}
                        errors={toolErrors}
                      />
                    ) : null}
                    {goingRadio > 0 ? (
                      <p className="text-sm text-fg-muted">
                        {goingRadio < goingFiles ? `${songs(goingRadio)} can play on ONUS Radio. Open a song to turn that off.` : goingRadio === 1 ? "It can play on ONUS Radio. Open the song to turn that off." : "They can all play on ONUS Radio. Open a song to turn that off."}
                      </p>
                    ) : null}
                    {left !== null && goingFiles > left ? (
                      <Heads>
                        {left === 0 ? `You've added ${SONG_FILE_DAILY} files in the last day, so these files wait here for tomorrow.` : `${files(left)} can go today. The other ${goingFiles - left} wait here for tomorrow.`} The songs all go on your page now.
                      </Heads>
                    ) : null}
                    {needs > unsaid ? <Heads>{needs - unsaid === 1 ? "1 song needs you first and stays in the list." : `${needs - unsaid} songs need you first and stay in the list.`}</Heads> : null}
                    <Button type="submit" size="lg" className="w-full" disabled={!(going.length + unsaid) || reading > 0}>
                      {reading ? "Reading the files" : going.length + unsaid ? (makes + unsaid ? `Add ${songs(going.length + unsaid)}` : `Add ${files(going.length)}`) : "Add songs"}
                    </Button>
                  </>
                )}
              </form>
            </div>
          ) : (
            <>
              {ready && mine.length === 0 ? <FoundingLeft /> : null}
              <FormDraft uid={uid} />
              <NoFileYet songs={mine} />
            </>
          )}
          {!running ? <JustAddedList songs={justAdded(uid)} /> : null}
          {!running ? (
            <p className="text-sm text-fg-muted">
              Want to fill in everything yourself?{" "}
              <Link to={FULL_FORM} className="link font-semibold">
                Use the full form
              </Link>
            </p>
          ) : null}
        </>
      )}
    </>,
    full,
  );
}

function Heads({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-fg-soft">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/* ------------------------------------------------------------------ the box itself */

function PickBox({
  can,
  full,
  dragging,
  opening,
  paused,
  onFiles,
  onText,
}: {
  can: boolean;
  /** Songs are in the list already, so the box makes room for them. */
  full: boolean;
  dragging: boolean;
  opening: boolean;
  paused: boolean;
  onFiles: (files: File[]) => void;
  onText: (text: string) => boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const take = (t: string): boolean => {
    if (!t.trim()) return false;
    const ok = onText(t);
    setError(!ok);
    if (ok) setText("");
    return ok;
  };
  return (
    <section aria-label="Files and links" className={cx("grid", full ? "gap-4 md:grid-cols-[auto_minmax(0,1fr)] md:items-start" : "gap-6")}>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        data-testid="add-files"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (list.length) onFiles(list);
        }}
      />
      {full ? (
        <Button variant={dragging ? "primary" : "secondary"} className="h-12" onClick={() => input.current?.click()} disabled={!can} loading={opening}>
          <Plus className="h-4 w-4" aria-hidden /> {dragging ? "Drop them here" : "Choose more files"}
        </Button>
      ) : (
        <div className={cx("rounded-cut bg-accent p-2.5 text-accent-fg bold:shadow-print-lg", dragging && "outline outline-4 outline-offset-4 outline-accent")}>
          <div className="flex flex-col items-center gap-5 rounded-[18px_3px_18px_3px] border-2 border-dashed border-accent-fg px-5 py-9 text-center sm:py-12">
            <p className="font-display text-[clamp(2rem,1.3rem+3.4vw,3.25rem)] font-extrabold uppercase leading-[0.92] stretch-62">{dragging ? "Drop them here" : "Put your song files in here"}</p>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={!can || opening}
              className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded bg-accent-fg px-8 font-display text-lg font-bold uppercase tracking-[0.04em] text-accent stretch-87 hover:bg-ink-700 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-accent-fg disabled:opacity-60 simple:normal-case simple:tracking-normal simple:stretch-100"
            >
              <FolderOpen className="h-5 w-5" aria-hidden /> {opening ? "Opening the ZIP" : "Choose files"}
            </button>
            <p className="max-w-sm text-sm font-medium">
              MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. <span className="hidden [@media(pointer:fine)]:inline">You can also drop them anywhere on this page.</span>
            </p>
          </div>
        </div>
      )}
      <div className="min-w-0">
        <label htmlFor={`${id}-links`} className={full ? "sr-only" : "mb-2 block font-display text-lg font-bold"}>
          {full ? "Paste more song links" : "Or paste song links"}
        </label>
        <textarea
          id={`${id}-links`}
          rows={full ? 1 : 2}
          value={text}
          disabled={!can}
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={full ? "Paste more song links" : "One link, or a whole list"}
          className={cx("input resize-none", full && "h-12 py-[0.65rem]")}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${id}-e` : undefined}
          onPaste={(e) => {
            // A text box would keep only what the browser hands it. The clipboard has every line.
            if (take(`${text}\n${e.clipboardData.getData("text")}`)) e.preventDefault();
          }}
          onChange={(e) => {
            const next = e.target.value;
            setError(false);
            // A keyboard's own clipboard button puts a link in without a paste.
            if (!(looksPasted(text, next) && hasSongLink(next) && take(next))) setText(next);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey) return;
            e.preventDefault();
            take(text);
          }}
          onBlur={() => void (hasSongLink(text) && take(text))}
        />
        {error ? (
          <p id={`${id}-e`} role="alert" className="field-error flex items-start gap-1.5">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> <span>{NO_LINKS}</span>
          </p>
        ) : null}
        {!full && canShareIn() ? <p className="mt-2 text-sm text-fg-muted">In the Suno app you can also press Share on a song and pick ONUS.</p> : null}
        {paused ? (
          <p className="mt-3 flex items-start gap-2 text-sm text-fg-soft" role="note">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
            <span>Song files are paused for now. ONUS still reads the title and link from your files, puts the songs on your page as links, and you can add the files later.</span>
          </p>
        ) : null}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ "is that you?" */

function NameQuestion({ name, uid, boxRef, error, onNo, onYes }: { name: string; uid: string; boxRef: React.RefObject<HTMLDivElement>; error: boolean; onNo: (name: string) => void; onYes: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const yes = async () => {
    setBusy(true);
    try {
      const r = await confirmSunoName(name);
      if (r === "ok") {
        qc.setQueryData(sunoNameKeys.mine(uid), [name]);
        onYes();
      } else if (r === "off") qc.setQueryData(sunoNameKeys.mine(uid), null);
      else {
        toast.show(
          r === "taken"
            ? `Another artist on ONUS already uses the Suno name ${name}. You can still add these songs, and ONUS takes a look before they play.`
            : "Your ONUS account already has another Suno name. You can still add these songs, and ONUS takes a look before they play.",
          "info",
        );
        onNo(name);
        void qc.invalidateQueries({ queryKey: sunoNameKeys.mine(uid) });
      }
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div ref={boxRef} role="group" aria-labelledby="name-q" className="mb-6 rounded-card bg-paper p-5 text-accent-fg">
      <p id="name-q" className="text-lg font-bold leading-snug [overflow-wrap:anywhere]">
        These files say they were made by {name} on Suno. Is that you?
      </p>
      {error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-[#a3211a]">
          Answer this first, then add your songs.
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => void yes()} disabled={busy} className="inline-flex min-h-11 items-center rounded bg-accent-fg px-5 font-display font-bold text-paper focus-visible:outline-accent-fg disabled:opacity-60">
          Yes, that's me
        </button>
        <button type="button" onClick={() => onNo(name)} disabled={busy} className="inline-flex min-h-11 items-center rounded border-2 border-accent-fg px-5 font-display font-bold focus-visible:outline-accent-fg disabled:opacity-60">
          No
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ all done */

function howItWent(r: AddRow): { wait: string | null; href: string } {
  const at = (hash = "") => `/songs/${r.madeSongId ?? ""}${hash}`;
  if (r.state === "limit") return { wait: `It's on your page. Its file waits for tomorrow, because ${SONG_FILE_DAILY} files went up in the last day.`, href: at() };
  if (r.result?.held) return { wait: HELD_WORDS[r.result.held], href: at() };
  if (r.result?.withFile && !r.result.confirmed) return { wait: "Its file is up, but your rights answers didn't save. Give them on its song page and it can play.", href: at("#song-file") };
  return { wait: r.result?.note ?? (r.message || null), href: at() };
}

function Done({
  uid,
  rows,
  plans,
  choices,
  sent,
  songById,
  onAgain,
  handle,
  byShare,
}: {
  uid: string;
  rows: AddRow[];
  plans: Map<string, RowPlan>;
  choices: Map<string, ToolChoice | null>;
  sent: string[];
  songById: Map<string, MySongForFiles>;
  onAgain: () => void;
  handle: string | null;
  byShare: boolean;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);
  const up = rows.filter((r) => sent.includes(r.key));
  const idOf = (r: AddRow) => plans.get(r.key)?.songId ?? r.madeSongId ?? "";
  const back = rows.filter((r) => !sent.includes(r.key) && plans.get(r.key)?.group !== "settled" && plans.get(r.key)?.group !== "done");
  const waits = up.filter((r) => howItWent(r).wait);
  const fine = up.filter((r) => !howItWent(r).wait);
  const played = fine.filter((r) => r.result?.withFile);
  const radio = played.filter((r) => r.onRadio).length;
  const [finish] = useState<FinishSong[]>(() =>
    up
      .map((r) => ({ id: idOf(r), title: r.title.trim() || songById.get(idOf(r))?.title || "Untitled song", genres: songById.get(idOf(r))?.genres ?? r.own.genres ?? [] }))
      .filter((s) => s.id && lacksGenre(s)),
  );
  /* What went up before these, when songs come one at a time. */
  const [before] = useState<JustAdded[]>(() => {
    const now = up.map((r) => ({ id: idOf(r), title: r.title.trim() || songById.get(idOf(r))?.title || "Untitled song" })).filter((s) => s.id);
    const ids = new Set(now.map((s) => s.id));
    const old = justAdded(uid).filter((s) => !ids.has(s.id));
    rememberAdded(uid, now);
    return old;
  });
  const line = (r: AddRow, wait: string | null) => (
    <li key={r.key} className="flex items-start gap-3 border-b border-ink-600 py-3 last:border-b-0">
      <RowCover row={r} className="h-11 w-11" />
      <span className="min-w-0 flex-1 self-center">
        <Link to={howItWent({ ...r, madeSongId: idOf(r) }).href} className="block truncate font-semibold text-fg hover:underline">
          {r.title.trim() || songById.get(idOf(r))?.title || "Untitled song"}
        </Link>
        {wait ? <span className="mt-0.5 block text-sm text-fg-soft">{wait}</span> : null}
      </span>
    </li>
  );
  const isSuno = (r: AddRow) => (choices.get(r.key) ?? "suno") === "suno";
  const links = fine.filter((r) => !r.result?.withFile);
  const as = links.every(isSuno) ? (links.length === 1 ? "a Suno link" : "Suno links") : links.length === 1 ? "a link" : "links";
  const plays = !played.length
    ? up.some((r) => r.result?.withFile)
      ? null
      : up.every(isSuno)
        ? "They're on your page and play in Suno's own player. Add their files later to get them on the radio."
        : up.every((r) => toolInfo(toolIdOf(choices.get(r.key) ?? "suno")).linkOnly)
          ? "They're on your page."
          : "They're on your page. You can add their files there later."
    : radio === up.length
      ? "They're on your page, in the app and in line for the radio."
      : `${radio ? `${radio} in line for the radio, ` : ""}${played.length} playing in the app${links.length ? `, ${links.length} as ${as}` : ""}.`;
  return (
    <>
      <div className="rounded-cut bg-accent px-6 py-8 text-accent-fg bold:shadow-print-lg sm:px-9 sm:py-10">
        <h1 ref={head} tabIndex={-1} className="text-[clamp(2.75rem,1.8rem+4.6vw,4.5rem)] font-extrabold leading-[0.9] text-accent-fg stretch-62 focus:outline-none">
          {up.length === 1 ? "Your song is up" : `${up.length} songs are up`}
        </h1>
        {plays ? <p className="mt-4 max-w-md font-medium">{up.length === 1 ? plays.replace("They're", "It's").replace("play in", "plays in").replace("their files", "its file").replace("get them", "get it") : plays}</p> : null}
      </div>

      {waits.length ? (
        <section aria-labelledby="done-waits">
          <h2 id="done-waits" className="text-xl">
            Good to know
          </h2>
          <ul className="mt-2 border-t border-ink-600">{waits.map((r) => line(r, howItWent({ ...r, madeSongId: idOf(r) }).wait))}</ul>
        </section>
      ) : null}

      {back.length ? (
        <section aria-labelledby="done-back" className="card p-5">
          <h2 id="done-back" className="text-xl">
            {songs(back.length)} still in your list
          </h2>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm text-fg-soft">
            {back.slice(0, 5).map((r) => (
              <li key={r.key}>
                <span className="font-semibold text-fg">{r.title.trim() || r.name}:</span> {r.message ?? plans.get(r.key)?.text}
              </li>
            ))}
            {back.length > 5 ? <li>And {back.length - 5} more.</li> : null}
          </ul>
          <Button className="mt-4" onClick={onAgain}>
            Go back to {back.length === 1 ? "it" : "them"}
          </Button>
        </section>
      ) : null}

      {finish.length ? (
        <section aria-labelledby="done-finish">
          <h2 id="done-finish" className="text-xl">
            Finish {finish.length === 1 ? "this one" : "these"}
          </h2>
          <p className="mb-4 mt-2 text-sm text-fg-soft">A song without a genre only plays on the main channel. Pick one and it can play on the others too.</p>
          <FinishSongs uid={uid} songs={finish} />
        </section>
      ) : null}

      {fine.length ? (
        <section aria-labelledby="done-up">
          <h2 id="done-up" className="text-xl">
            On your page
          </h2>
          <ul className="mt-2 border-t border-ink-600">{fine.map((r) => line(r, null))}</ul>
        </section>
      ) : null}

      <JustAddedList songs={before} />

      {byShare && !back.length ? <p className="-mb-3 text-sm text-fg-soft">Got more in the Suno app? Share the next song the same way, or add one here.</p> : null}
      <div className="flex flex-wrap gap-3">
        {!back.length ? <Button onClick={onAgain}>{up.length === 1 ? "Add another" : "Add more songs"}</Button> : null}
        {handle ? (
          <Link to={`/u/${handle}?tab=songs`} className={buttonClass("secondary")}>
            See your page <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : null}
      </div>
    </>
  );
}

/** Songs that went up a moment ago, so adding one after another never loses them from sight. */
function JustAddedList({ songs: list }: { songs: JustAdded[] }) {
  if (!list.length) return null;
  return (
    <section aria-labelledby="just-added">
      <h2 id="just-added" className="text-xl">
        Added just before
      </h2>
      <ul className="mt-2 border-t border-ink-600">
        {list.slice(0, 10).map((s) => (
          <li key={s.id} className="border-b border-ink-600">
            <Link to={`/songs/${s.id}`} className="flex min-h-11 items-center gap-2 py-2 text-sm font-semibold text-fg-soft hover:text-fg hover:underline">
              <Check className="h-4 w-4 shrink-0 text-accent-text" aria-hidden /> <span className="min-w-0 truncate">{s.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      {list.length > 10 ? <p className="mt-2 text-sm text-fg-muted">And {list.length - 10} more on your page.</p> : null}
    </section>
  );
}

/* ------------------------------------------------------------------ quiet things under and over the empty box */

/** Songs from before that still have no genre: the short list again, folded up. */
function LeftOver({ uid, songs: all }: { uid: string; songs: MySongForFiles[] }) {
  const [open, setOpen] = useState(false);
  const list = all.filter(lacksGenre);
  if (!open && !list.length) return null;
  return (
    <section aria-label="Songs without a genre" className="card p-4 sm:p-5">
      {open ? (
        <>
          <h2 className="text-xl">Pick their genres</h2>
          <div className="mt-3">
            <FinishSongs uid={uid} songs={list} />
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-fg-soft">
            {list.length === 1 ? `"${list[0]!.title}" has no genre yet, so it only plays on the main channel.` : `${list.length} of your songs have no genre yet, so they only play on the main channel.`}
          </p>
          <Button variant="secondary" size="sm" className="h-11" onClick={() => setOpen(true)}>
            {list.length === 1 ? "Pick its genre" : "Pick genres"}
          </Button>
        </div>
      )}
    </section>
  );
}

/** A song half filled in on the full form: say it is still there. */
function FormDraft({ uid }: { uid: string }) {
  const [saved, setSaved] = useState<{ title: string; tool: string } | null>(null);
  useEffect(() => {
    const d = peekDraft<{ url?: string; toolFields?: { tool?: string; sunoUrl?: string; sourceUrl?: string; aiLevel?: string | null }; fields?: { title?: string }; lyrics?: string }>(uid, "song");
    const title = d?.fields?.title?.trim() ?? "";
    if (d && (title || d.url || d.toolFields?.sunoUrl || d.toolFields?.sourceUrl || d.lyrics?.trim())) setSaved({ title, tool: d.toolFields?.tool === "other" && d.toolFields.aiLevel === "no_ai" ? "human" : (d.toolFields?.tool ?? "suno") });
  }, [uid]);
  if (!saved) return null;
  return (
    <p className="text-sm text-fg-soft" role="note">
      {saved.title ? `"${saved.title}" is still half filled in on the full form. ` : "You left a song half filled in on the full form. "}
      <Link to={`/songs/new?tool=${saved.tool}`} className="link font-semibold">
        Carry on with it
      </Link>
    </p>
  );
}

/** The person's songs that have no file: drop the files and ONUS finds them, or add one on its song page. */
function NoFileYet({ songs: all }: { songs: MySongForFiles[] }) {
  const without = all.filter((s) => !s.file_status && !toolInfo(s.made_with ?? "suno").linkOnly);
  const suno = without.filter((s) => (s.made_with ?? "suno") === "suno");
  const others = without.filter((s) => (s.made_with ?? "suno") !== "suno");
  if (!without.length) return null;
  const list = (l: MySongForFiles[], hash = "") => (
    <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
      {l.slice(0, 200).map((s) => (
        <li key={s.id} className="min-w-0">
          <Link to={`/songs/${s.id}${hash}`} className="block min-h-11 truncate py-2.5 text-sm text-fg-soft underline decoration-ink-500 underline-offset-4 hover:text-fg">
            {s.title}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <details className="group border-y border-ink-600">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden text-sm font-semibold text-fg-soft hover:text-fg">
        {without.length === 1 ? "1 song on your page has no file yet" : `${without.length} songs on your page have no file yet`}
        <ChevronDown className="ml-auto h-5 w-5 shrink-0 text-fg-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pb-4">
        {suno.length ? (
          <>
            <p className="text-sm text-fg-muted">Put their files in the box above. ONUS finds the right song for each one.</p>
            {list(suno)}
          </>
        ) : null}
        {others.length ? (
          <>
            <p className="mt-3 text-sm text-fg-muted">{suno.length ? "Made with another tool: put" : "Put"} the file in the box above and say what you made it with, or add it on the song's own page.</p>
            {list(others, "#song-file")}
          </>
        ) : null}
      </div>
    </details>
  );
}
