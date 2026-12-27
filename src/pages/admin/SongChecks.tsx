/**
 * /admin/song-checks: song files that may be someone else's (migration 20261227160000_onus_one_box.sql). A file whose
 * own details name another artist, or a Suno song that another member added first, waits here and plays nowhere until
 * an ONUS owner decides. Files whose link is not the song's link, and songs without a file, are listed to look at.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { adminKeys, fetchSongChecks, useSongCheckDecide, type SongCheck, type SongCheckAction, type SongCheckReason } from "../../lib/features/admin";
import { ActionDialog } from "./ActionDialog";
import { AdminHeader, CapGate, EmptyLine, Loadable, MoreLink, Panel, Pill, RowButton, SongLink, UserLink, ago } from "./kit";

const REASON: Record<SongCheckReason, string> = { other_name: "Another name in the file", name_taken: "Someone else's name", same_song: "Same Suno song", other_link: "Another Suno link" };

export default function AdminSongChecks() {
  // Only ONUS owners decide these (the database asks for the same), and only they have this cap.
  return (
    <CapGate cap="roles">
      <Body />
    </CapGate>
  );
}

function Body() {
  const q = useQuery({ queryKey: adminKeys.songChecks, queryFn: fetchSongChecks });
  const decide = useSongCheckDecide();
  const [asked, setAsked] = useState<{ item: SongCheck; action: SongCheckAction } | null>(null);
  const [theirs, setTheirs] = useState(false);
  const ask = (item: SongCheck, action: SongCheckAction) => {
    setTheirs(false);
    setAsked({ item, action });
  };
  const clear = asked?.action === "clear";
  const item = asked?.item;
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Song checks"
        line="Song files that may belong to someone else wait here, and play nowhere on ONUS until you decide. What a file says can be edited, so this is a warning sign, not proof."
      />
      <Loadable q={q} rows={4}>
        {(d) => (
          <div className="space-y-6">
            {d.waiting.length === 0 ? (
              <Panel title="Waiting" id="checks-empty">
                <EmptyLine>All clear. Nothing is waiting.</EmptyLine>
              </Panel>
            ) : (
              <ul className="space-y-3" aria-label="Songs waiting for a check">
                {d.waiting.map((x) => (
                  <Row key={x.id} item={x} onAsk={(a) => ask(x, a)} />
                ))}
              </ul>
            )}
            {d.decided.length > 0 && (
              <Panel title="Decided lately" id="checks-decided" meta={<MoreLink to="/admin/audit">Audit log</MoreLink>}>
                <ul className="divide-y divide-ink-600">
                  {d.decided.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                      <Pill tone={x.status === "cleared" ? "success" : "danger"}>{x.status === "cleared" ? "Cleared" : "Kept off"}</Pill>
                      <SongLink id={x.song_id} title={x.title} className="font-semibold" />
                      <UserLink handle={x.handle} className="text-fg-muted" />
                      <span className="text-fg-muted">
                        {REASON[x.reason]}, {ago(x.at)}
                        {x.by ? ` by @${x.by}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}
      </Loadable>
      {asked && item && (
        <ActionDialog
          open
          onClose={() => setAsked(null)}
          title={clear ? (item.kind === "file" ? "Let this file play?" : "Is this one fine?") : "Keep this file off ONUS?"}
          description={
            <>
              <span className="block text-fg-soft">{item.title}</span>
              <span className="mt-2 block">
                {!clear
                  ? "The file comes off and plays nowhere. The song's page stays, and the artist gets a note."
                  : item.kind === "file"
                    ? "It goes on like any other song file, and the artist gets a note."
                    : "It leaves this list. Nothing else changes."}
              </span>
            </>
          }
          confirmLabel={clear ? (item.kind === "file" ? "Let it play" : "It's fine") : "Keep it off"}
          danger={!clear}
          note
          onConfirm={(note) => decide.mutateAsync({ id: item.id, action: asked.action, nameTheirs: Boolean(clear) && theirs, note })}
        >
          {clear && hasOwnQuestion(item) && (
            <label className="mb-4 flex cursor-pointer items-start gap-3 text-sm text-fg">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]" checked={theirs} onChange={(e) => setTheirs(e.target.checked)} />
              <span>
                The Suno name {item.file_name} is theirs too. Their other files that wait over this name go on as well, and new ones won't wait.
              </span>
            </label>
          )}
        </ActionDialog>
      )}
    </>
  );
}

const hasOwnQuestion = (x: SongCheck) => Boolean(x.file_name) && (x.reason === "other_name" || x.reason === "name_taken");

function why(x: SongCheck): string {
  const other = x.other_handle ? `@${x.other_handle}` : "another member";
  if (x.reason === "other_name") return `The file says it was made by ${x.file_name}.`;
  if (x.reason === "name_taken") return `The file says it was made by ${x.file_name}. That name belongs to ${other}.`;
  if (x.reason === "other_link") return "The file comes from another Suno song than the one this page links to. It plays: this is only a note.";
  return `${other} added the same Suno song first.${x.kind === "link" ? (x.has_file ? " This one has a file too, and it plays." : " This one has no file. Its page stays up.") : ""}`;
}

function Row({ item: x, onAsk }: { item: SongCheck; onAsk: (a: SongCheckAction) => void }) {
  return (
    <li className="card overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <SongLink id={x.song_id} title={x.title} className="text-lg font-semibold" />
            <UserLink handle={x.handle} className="text-sm text-fg-muted" />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={x.kind === "file" ? "warn" : "muted"}>{x.kind === "file" ? "Waiting, not playing" : "To look at"}</Pill>
            <Pill tone="muted">{REASON[x.reason]}</Pill>
          </div>
          <p className="mt-3 break-words text-sm text-fg">{why(x)}</p>
          <dl className="mt-3 space-y-1 text-xs text-fg-muted">
            <div>
              <dt className="inline">Added </dt>
              <dd className="inline text-fg-soft">{ago(x.at)}</dd>
            </div>
            <div>
              <dt className="inline">Their Suno names on ONUS: </dt>
              <dd className="inline text-fg-soft">{x.names.length ? x.names.join(", ") : "none yet"}</dd>
            </div>
            {x.other_song && (
              <div>
                <dt className="inline">The other song: </dt>
                <dd className="inline">
                  <SongLink id={x.other_song.id} title={x.other_song.title} className="text-fg-soft underline decoration-line underline-offset-4" />
                  <span className="text-fg-soft">, {ago(x.other_song.at)}</span>
                </dd>
              </div>
            )}
          </dl>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {x.suno_song_id && <SunoLink id={x.suno_song_id}>The song's link on Suno</SunoLink>}
            {x.file_suno_id && x.file_suno_id !== x.suno_song_id && <SunoLink id={x.file_suno_id}>The file's link on Suno</SunoLink>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 lg:w-40 lg:flex-col lg:items-stretch">
          <RowButton tone="primary" onClick={() => onAsk("clear")}>
            {x.kind === "file" ? "Let it play" : "It's fine"}
          </RowButton>
          {x.has_file && (
            <RowButton tone="danger" onClick={() => onAsk("keep_off")}>
              Keep it off
            </RowButton>
          )}
        </div>
      </div>
    </li>
  );
}

/** The address is made from the id alone, so nothing a file says can turn it into another one. */
function SunoLink({ id, children }: { id: string; children: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return (
    <a href={`https://suno.com/song/${id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent-text hover:underline">
      {children} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}
