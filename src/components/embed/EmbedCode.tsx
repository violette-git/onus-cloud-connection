/**
 * "Put this on a website": the code for a small ONUS player (src/embed) with a song or a station in it.
 * On a song it shows for everyone when the song may play on other websites, and for its artist with the switch to
 * allow that. A station always has one; songs without a yes stay silent there.
 */
import { useCallback, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Code, Copy } from "lucide-react";
import {
  EMBED_HEIGHT,
  embedCode,
  embedPath,
  fetchEmbedSong,
  sizeBox,
  sitePlayerKeys,
  type EmbedSize,
  type EmbedTarget,
  type EmbedTheme,
} from "../../lib/features/sitePlayer";
import { track } from "../../lib/track";
import { Modal } from "../Dialog";
import { useToast } from "../Toast";
import { Button, Chip } from "../ui";
import { SitePlayerSwitch, useSitePlayer } from "./SitePlayerSwitch";

export const EMBED_LABEL = "Put this on a website";

/** Whether to offer the player for a song: it plays there already, or its artist (owner) can switch that on. */
export function useSongEmbed(songId: string | null | undefined, owner: { hasFile: boolean } | null) {
  const q = useQuery({ queryKey: sitePlayerKeys.song(songId ?? ""), queryFn: () => fetchEmbedSong(songId!), enabled: Boolean(songId), staleTime: 60_000, retry: false });
  const plays = q.data?.plays === true;
  return { offered: plays || Boolean(q.data && owner?.hasFile), plays, artist: q.data?.artist ?? null };
}

const SIZES: Array<[EmbedSize, string]> = [
  ["small", "Small"],
  ["card", "Card"],
];
const THEMES: Array<[EmbedTheme, string]> = [
  ["night", "Dark"],
  ["paper", "Light"],
];

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: Array<[T, string]>; value: T; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span id={id} className="field-label mb-0 w-14">
        {label}
      </span>
      <span role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map(([v, words]) => (
          <Chip key={v} selected={v === value} onClick={() => onChange(v)} className="!min-h-[44px] sm:min-h-9">
            {words}
          </Chip>
        ))}
      </span>
    </div>
  );
}

function CodeBox({ target, title, artist }: { target: EmbedTarget; title: string; artist?: string | null }) {
  const toast = useToast();
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState<EmbedSize>("small");
  const [theme, setTheme] = useState<EmbedTheme>("night");
  const [copied, setCopied] = useState(false);
  const code = embedCode(target, { title, artist }, sizeBox(size), theme);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      track("share", { props: { via: "embed" } });
      setCopied(true);
      toast.success("Code copied.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      box.current?.select();
      toast.error("Copy did not work here. The code is selected: copy it from the box.");
    }
  };
  return (
    <div className="space-y-4">
      {/* A picture of it: the sound belongs on the page it goes to, not over what plays here. */}
      <iframe
        key={theme}
        src={embedPath(target, theme)}
        title="What it looks like"
        aria-hidden
        tabIndex={-1}
        width="100%"
        height={EMBED_HEIGHT[size]}
        className="pointer-events-none block w-full border-0"
      />
      <div className="space-y-2">
        <Choice label="Size" options={SIZES} value={size} onChange={setSize} />
        <Choice label="Colors" options={THEMES} value={theme} onChange={setTheme} />
      </div>
      <div>
        <label htmlFor={id} className="field-label">
          Code for your page
        </label>
        <textarea
          ref={box}
          id={id}
          readOnly
          rows={5}
          value={code}
          onFocus={(e) => e.currentTarget.select()}
          spellCheck={false}
          className="input resize-none break-all font-mono text-xs leading-relaxed"
        />
      </div>
      <Button onClick={() => void copy()} className="w-full">
        {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Copy code"}
      </Button>
    </div>
  );
}

/** owner: the signed-in artist of this song, who gets the switch while the song may not play elsewhere. */
export function EmbedDialog({ target, title, artist, plays = true, owner, onClose }: { target: EmbedTarget; title: string; artist?: string | null; plays?: boolean; owner?: string | null; onClose: () => void }) {
  // The switch stays while the dialog is open, so the artist can see it is on and turn it off again.
  const [asked] = useState(!plays);
  const mine = useSitePlayer(owner);
  let words = "Paste this code where the player should go: your own site, a blog or a link page that takes HTML.";
  if (target.kind === "radio") words = "A small player with this station, live. Songs play there when their artist allows other websites. The others show their name, and the sound comes back by itself.";
  else if (!plays) words = "This song plays only on ONUS until you say it may play elsewhere. The switch covers all your songs.";
  return (
    <Modal open onClose={onClose} title={EMBED_LABEL}>
      <div className="-mx-2 max-h-[calc(100dvh-10rem)] space-y-5 overflow-y-auto px-2 pb-2">
        <p className="text-sm text-fg-muted">{words}</p>
        {asked && owner ? <SitePlayerSwitch uid={owner} /> : null}
        {plays ? <CodeBox target={target} title={title} artist={artist} /> : mine.data ? <p className="text-sm text-fg-soft">This song's file can't play yet. Its box on the song page says what is missing.</p> : null}
      </div>
    </Modal>
  );
}

const BUTTON = "!min-h-[44px] sm:min-h-0";

/** close stays the same function: the dialog moves the focus again whenever it changes, and the radio page redraws every second. */
function useOpen() {
  const [open, setOpen] = useState(false);
  return { open, show: () => setOpen(true), close: useCallback(() => setOpen(false), []) };
}

/** Next to Copy link on a song page. */
export function SongEmbedButton({ song, owner, hasFile }: { song: { id: string; title: string }; owner: string | null; hasFile: boolean }) {
  const { open, show, close } = useOpen();
  const { offered, plays, artist } = useSongEmbed(song.id, owner ? { hasFile } : null);
  if (!offered) return null;
  return (
    <>
      <Button variant="secondary" size="sm" className={BUTTON} onClick={show}>
        <Code className="h-4 w-4" aria-hidden /> {EMBED_LABEL}
      </Button>
      {open && <EmbedDialog target={{ kind: "song", id: song.id }} title={song.title} artist={artist} plays={plays} owner={owner} onClose={close} />}
    </>
  );
}

/** On the radio page, for the station that is on now. */
export function StationEmbedButton({ channel, name }: { channel: string; name: string }) {
  const { open, show, close } = useOpen();
  return (
    <>
      <Button variant="secondary" size="sm" className={BUTTON} onClick={show}>
        <Code className="h-4 w-4" aria-hidden /> {EMBED_LABEL}
      </Button>
      {open && <EmbedDialog target={{ kind: "radio", channel }} title={name} onClose={close} />}
    </>
  );
}
