import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, Music2, Send, X } from "lucide-react";
import { useDraft } from "../../hooks/useDraft";
import { LIMITS } from "../../lib/constants";
import { friendlyError } from "../../lib/errors";
import type { Song } from "../../lib/types";
import { Button, cx } from "../ui";
import { TalkBar } from "../talk/MessageRow";
import { useTalkHere } from "../talk/useTalk";
import { SongChooser } from "./SongChooser";

/** Where you write to a person or a group: words, a song, or both. `onSend` gives back what went wrong, or null. */
export function MessageBox({ draftKey, onSend }: { draftKey: string; onSend: (text: string, song: Song | null) => Promise<string | null> }) {
  const [body, setBody, draft] = useDraft(draftKey, "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A song that goes with the next message. */
  const [song, setSong] = useState<Song | null>(null);
  const [choosing, setChoosing] = useState(false);
  const talk = useTalkHere();
  const editing = talk.editing;
  const words = editing ? editing.text : body;

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (editing) {
      if (sending) return;
      setSending(true);
      setError(await talk.save());
      return setSending(false);
    }
    const text = body.trim();
    if ((!text && !song) || sending) return;
    if (text.length > LIMITS.messageBody.max) {
      setError(`Keep messages under ${LIMITS.messageBody.max} characters.`);
      return;
    }
    setSending(true);
    setError(null);
    const trouble = await onSend(text, song).catch((err) => friendlyError(err));
    setSending(false);
    if (trouble) return setError(trouble);
    setSong(null);
    draft.clear();
    talk.clear();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    } else if (e.key === "Escape" && (editing || talk.replyTo)) {
      e.stopPropagation();
      talk.clear();
    }
  };

  return (
    <>
      <form onSubmit={send} className="border-t border-ink-600 p-3 sm:p-4">
        {error && (
          <p role="alert" className="mb-2 text-xs text-danger">
            {error}
          </p>
        )}
        <TalkBar />
        {song && !editing && (
          <div className="mb-2 flex items-center gap-2 rounded-card border border-accent/50 bg-accent-soft py-1 pl-3 pr-1 text-sm" data-testid="song-to-go">
            <Music2 className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
            <span className="min-w-0 flex-1 truncate font-medium text-fg">{song.title}</span>
            <button type="button" onClick={() => setSong(null)} aria-label={`Leave out ${song.title}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <Button variant="secondary" className={cx("h-11 w-11 shrink-0 !px-0", editing && "hidden")} onClick={() => setChoosing(true)} aria-label="Add a song" data-tip="Add a song" data-tip-align="start">
            <Music2 className="h-5 w-5" aria-hidden />
          </Button>
          <label htmlFor="message-body" className="sr-only">
            Message
          </label>
          <textarea
            id="message-body"
            ref={talk.box}
            rows={1}
            value={words}
            onChange={(e) => (editing ? talk.setText(e.target.value) : setBody(e.target.value))}
            onKeyDown={onKey}
            maxLength={LIMITS.messageBody.max}
            placeholder="Message"
            className="input max-h-40 min-h-[44px] min-w-0 flex-1 resize-none py-2.5 [field-sizing:content]"
          />
          <Button type="submit" className="relative h-11 shrink-0" disabled={editing ? !words.trim() && !editing.item.hasSong : !body.trim() && !song} loading={sending}>
            {!sending && (editing ? <Check className="h-4 w-4" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />)}
            {/* On a narrow phone the room goes to the words. */}
            <span className="max-[420px]:sr-only">{editing ? "Save" : "Send"}</span>
          </Button>
        </div>
        <p className="mt-1.5 hidden text-xs text-fg-subtle sm:block">Enter to send, Shift and Enter for a new line.</p>
      </form>
      {choosing && (
        <SongChooser
          onClose={() => setChoosing(false)}
          onPick={(s) => {
            setSong(s);
            setError(null);
            setChoosing(false);
          }}
        />
      )}
    </>
  );
}
