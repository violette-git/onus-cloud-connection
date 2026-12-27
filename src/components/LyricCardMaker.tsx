/**
 * Makes a picture of 1 to 4 lines of a song, to save or share. It is drawn on this device (src/lib/lyricArt.ts) and
 * nothing is uploaded. Opened from the Lyrics section, so only someone who can read the lyrics gets here.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronUp, Download, ExternalLink, RotateCcw, Share2, X } from "lucide-react";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { CARD_CHARS, CARD_LINES, cardChars, cardLimit, cardLines, cardText, growCard, lyricRows, pressLine, type CardLook, type CardShape, type Picked } from "../lib/features/new/lyricCard";
import { FLYER_STUCK, download, flyerFilename, shareOrDownload } from "../lib/flyer";
import { canKeepFiles, inPhoneApp, savedPlace } from "../lib/keepFiles";
import { renderLyricCard } from "../lib/lyricArt";
import { aiTag, madeTag } from "../lib/models";
import { track } from "../lib/track";
import type { Song } from "../lib/types";
import { useToast } from "./Toast";
import { Button, buttonClass, cx } from "./ui";

const LOOKS: Array<{ id: CardLook; name: string; note: string }> = [
  { id: "quote", name: "Quote", note: "Big words on night" },
  { id: "ink", name: "Ink", note: "One bright sheet" },
  { id: "print", name: "Print", note: "Paper tape on a print" },
];
const SHAPES: Array<{ id: CardShape; name: string; note: string }> = [
  { id: "tall", name: "Tall", note: "Feeds and chats" },
  { id: "story", name: "Story", note: "Full phone screen" },
];

interface Card {
  blob: Blob;
  url: string;
}

export default function LyricCardMaker({ song, lyrics, onClose }: { song: Song; lyrics: string; onClose: () => void }) {
  const toast = useToast();
  const [prefs] = useDisplayPrefs();
  const rows = useMemo(() => lyricRows(lyrics), [lyrics]);
  const lines = useMemo(() => cardLines(rows), [rows]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [look, setLook] = useState<CardLook>("quote");
  const [shape, setShape] = useState<CardShape>("tall");
  const [note, setNote] = useState("");
  const [card, setCard] = useState<Card | null>(null);
  const [failed, setFailed] = useState(false);
  /** The line the arrow keys stand on. The list is one stop for Tab. */
  const [stand, setStand] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const keeps = useMemo(canKeepFiles, []);
  const inApp = useMemo(inPhoneApp, []);
  const page = `https://onus.social/songs/${song.id}`;

  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    head.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, []);

  const choose = (next: Picked | null, why = "") => {
    setPicked(next);
    setNote(why);
  };
  const press = (at: number) => {
    setStand(at);
    const next = pressLine(lines, picked, at);
    const way = picked && at === picked.from - 1 ? "up" : picked && at === picked.to + 1 ? "down" : null;
    choose(next, picked && next === picked && way ? (cardLimit(lines, picked, way) ?? "") : "");
  };
  const grow = (way: "up" | "down") => {
    if (!picked) return;
    const next = growCard(lines, picked, way);
    if (next !== picked) setStand(way === "up" ? next.from : next.to);
    choose(next, next === picked ? (cardLimit(lines, picked, way) ?? "") : "");
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    const to = step ? stand + step : e.key === "Home" ? 0 : e.key === "End" ? lines.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    if (to < 0 || to >= lines.length) return;
    // Shift with an arrow takes the next line too, or lets the last one go.
    if (step && e.shiftKey) {
      const from = picked && (stand === picked.from || stand === picked.to) ? picked : { from: stand, to: stand };
      const back = from.from !== from.to && (step > 0 ? stand === from.from : stand === from.to);
      const next = back ? pressLine(lines, from, stand) : growCard(lines, from, step > 0 ? "down" : "up");
      choose(next, next === from ? (cardLimit(lines, from, step > 0 ? "down" : "up") ?? "") : "");
      if (next === from) return;
    }
    setStand(to);
    list.current?.querySelector<HTMLElement>(`[data-line="${to}"]`)?.focus();
  };

  const { id, title, made_with, model_version, ai_level } = song;
  const handle = song.owner?.handle;
  const words = useMemo(() => (picked ? cardText(lines, picked) : null), [lines, picked]);
  useEffect(() => {
    setFailed(false);
    if (!words) {
      setCard(null);
      return;
    }
    let here = true;
    const t = window.setTimeout(() => {
      const tags = [madeTag(made_with, model_version)?.text, aiTag(ai_level)?.short].filter((x): x is string => Boolean(x));
      renderLyricCard({ songId: id, title, handle, tags, url: page, lines: words, look, shape, simple: prefs.simple }).then(
        (blob) => here && setCard({ blob, url: URL.createObjectURL(blob) }),
        () => {
          if (!here) return;
          setCard(null);
          setFailed(true);
        },
      );
    }, 120);
    return () => {
      here = false;
      window.clearTimeout(t);
    };
  }, [words, look, shape, id, title, handle, made_with, model_version, ai_level, page, prefs.simple]);
  useEffect(() => () => void (card && URL.revokeObjectURL(card.url)), [card]);

  const name = flyerFilename(title, "lyrics");
  const sharing = useMemo(() => {
    if (!card) return false;
    if (inApp) return true;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    return Boolean(typeof nav.share === "function" && nav.canShare?.({ files: [new File([card.blob], "card.png", { type: "image/png" })] }));
  }, [card, inApp]);
  /** The picture is on its way out: the phone app hands it over in pieces. */
  const [moving, setMoving] = useState(false);
  const hand = async (way: "save" | "share") => {
    if (!card || moving) return;
    setMoving(true);
    try {
      const how = way === "save" ? await download(card.blob, name) : await shareOrDownload(card.blob, name, title, page);
      if (how === "stuck") return toast.error(FLYER_STUCK);
      if (how !== "cancelled") track("share", { props: { via: "lyric_card" } });
      if (how === "downloaded") toast.success(`Card saved. ${savedPlace()}`);
    } catch {
      toast.error(way === "save" ? "The card could not be saved. Try again." : "The card could not be shared. Try Save instead.");
    } finally {
      setMoving(false);
    }
  };

  const count = picked ? picked.to - picked.from + 1 : 0;
  return (
    <section id="lyric-card" aria-labelledby="lyric-card-h" className="mt-5 scroll-mt-24 border-t border-ink-600 pt-4">
      <div className="flex items-start justify-between gap-3">
        <h3 id="lyric-card-h" ref={head} tabIndex={-1} className="flex min-h-[44px] items-center text-xl focus:outline-none">
          Make a lyric card
        </h3>
        <Button variant="ghost" className="-mr-2 w-11 shrink-0 !px-0" onClick={onClose} aria-label="Close the lyric card">
          <X className="h-5 w-5" aria-hidden />
        </Button>
      </div>
      {!keeps ? (
        <>
          <p className="mt-1 text-sm text-fg-soft">This version of the app can't save pictures. Open the song in your phone's browser to make a card.</p>
          <a href={`${page}#lyric-card`} className={buttonClass("primary", "md", "mt-4")}>
            <ExternalLink className="h-4 w-4" aria-hidden /> Open in the browser
          </a>
        </>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="min-w-0">
            <p id="lyric-card-how" className="text-sm text-fg-muted">
              Press a line, then a line next to it to add it. Up to {CARD_LINES} lines and {CARD_CHARS} letters.
            </p>
            <div
              ref={list}
              role="listbox"
              aria-multiselectable="true"
              aria-label="Lines of the song"
              aria-describedby="lyric-card-how"
              onKeyDown={onKeyDown}
              className="mt-3 max-h-[min(50svh,26rem)] overflow-y-auto overscroll-contain rounded-sm border border-ink-600 bg-ink-900 py-1"
            >
              {rows.map((r, i) => {
                if (r.kind === "gap") return <div key={i} role="presentation" className="h-3" />;
                if (r.kind === "tag")
                  return (
                    <p key={i} role="presentation" className="break-words px-4 pb-1 pt-2 font-mono text-xs text-fg-subtle">
                      {r.text}
                    </p>
                  );
                const on = Boolean(picked && r.at >= picked.from && r.at <= picked.to);
                return (
                  <button
                    key={i}
                    type="button"
                    role="option"
                    aria-selected={on}
                    data-line={r.at}
                    tabIndex={r.at === stand ? 0 : -1}
                    onClick={() => press(r.at)}
                    className={cx(
                      "flex min-h-[44px] w-full items-center break-words border-l-4 px-3 py-1.5 text-left text-base leading-snug [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring",
                      on ? "border-accent bg-accent-soft font-semibold text-fg" : "border-transparent text-fg-soft hover:bg-ink-800 hover:text-fg",
                    )}
                  >
                    {r.text}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" className="!px-3" disabled={!picked} onClick={() => grow("up")}>
                <ChevronUp className="h-4 w-4" aria-hidden /> Line above
              </Button>
              <Button variant="secondary" className="!px-3" disabled={!picked} onClick={() => grow("down")}>
                <ChevronDown className="h-4 w-4" aria-hidden /> Line below
              </Button>
              <Button variant="ghost" className="!px-3" disabled={!picked} onClick={() => choose(null)}>
                <RotateCcw className="h-4 w-4" aria-hidden /> Start over
              </Button>
            </div>
            <p role="status" className="mt-2 min-h-[20px] text-sm text-fg-soft">
              {picked ? `${count} ${count === 1 ? "line" : "lines"}, ${Math.min(CARD_CHARS, cardChars(lines, picked))} of ${CARD_CHARS} letters. ${note}` : "No line picked yet."}
            </p>
          </div>

          <div className="min-w-0">
            <div className="grid gap-4">
              <Choice legend="Look" name="lyric-look" options={LOOKS} value={look} onPick={setLook} />
              <Choice legend="Shape" name="lyric-shape" options={SHAPES} value={shape} onPick={setShape} />
            </div>
            {card && words ? (
              <>
                <img src={card.url} width={1080} height={shape === "story" ? 1920 : 1350} alt={`Lyric card for ${title}: ${words.join(" / ")}`} className="mx-auto mt-4 block h-auto max-h-[60svh] w-auto max-w-full rounded-sm border border-ink-600" />
                <div className="mt-4 flex flex-wrap gap-3">
                  {sharing && (
                    <Button onClick={() => void hand("share")} loading={moving}>
                      <Share2 className="h-4 w-4" aria-hidden /> Share
                    </Button>
                  )}
                  <Button variant={sharing ? "secondary" : "primary"} disabled={moving} onClick={() => void hand("save")}>
                    <Download className="h-4 w-4" aria-hidden /> Save
                  </Button>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-sm border border-dashed border-ink-500 px-4 py-6 text-sm text-fg-muted">
                {failed ? "This browser could not draw the card. Open this page in Chrome or Safari." : words ? "Drawing your card." : "Your card shows here once you pick a line."}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Choice<T extends string>({ legend, name, options, value, onPick }: { legend: string; name: string; options: Array<{ id: T; name: string; note: string }>; value: T; onPick: (v: T) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="field-label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.id}
            title={o.note}
            className={cx(
              "flex min-h-[44px] min-w-[44px] cursor-pointer items-center rounded border-[1.5px] px-3 text-sm font-semibold text-fg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-ring",
              value === o.id ? "border-accent bg-accent-soft" : "border-line hover:border-fg",
            )}
          >
            <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onPick(o.id)} className="sr-only" />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
