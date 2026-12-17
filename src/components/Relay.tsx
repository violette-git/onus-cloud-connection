import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import type { Relay, RelayPiece, RelayStatus } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { RELAY_KIND_LABEL, RELAY_STATUS_LABEL, describePieceKinds } from "../lib/features/familyRecipeRelayWords";
import { CoverPlate } from "./CoverPlate";
import { Avatar } from "./Avatar";
import { Badge, cx } from "./ui";

const STEPS: Array<{ key: RelayStatus; means: string }> = [
  { key: "gathering", means: "Players take turns. Each one sees only the piece before theirs." },
  { key: "finished", means: "The last player makes the song on Suno with every piece." },
  { key: "revealed", means: "The song is posted. Everyone sees the whole chain and who wrote what." },
];

/** Where the relay is, in three steps, with one sentence on what each step means. */
export function RelaySteps({ status, next }: { status: RelayStatus; next: string }) {
  const at = STEPS.findIndex((s) => s.key === status);
  return (
    <div className="card p-5">
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map((s, i) => {
          const done = i < at;
          const current = i === at;
          return (
            <li key={s.key} aria-current={current ? "step" : undefined} className="flex gap-3">
              <span
                className={cx(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                  done ? "border-success/50 bg-success/15 text-success" : current ? "border-accent bg-accent text-accent-fg" : "border-ink-500 text-fg-subtle",
                )}
                aria-hidden
              >
                {done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className={cx("block text-sm font-medium", current ? "text-fg" : "text-fg-muted")}>
                  {RELAY_STATUS_LABEL[s.key]}
                  <span className="sr-only">{done ? " (done)" : current ? " (now)" : " (later)"}</span>
                </span>
                <span className="mt-0.5 block text-xs text-fg-subtle">{s.means}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {next && <p className="mt-4 border-t border-ink-600 pt-3 text-sm text-fg-soft">{next}</p>}
    </div>
  );
}

export function RelayStatusBadge({ status }: { status: RelayStatus }) {
  return <Badge tone={status === "revealed" ? "success" : status === "finished" ? "warn" : "accent"}>{RELAY_STATUS_LABEL[status]}</Badge>;
}

export function RelayCard({ relay, seats }: { relay: Relay; seats?: number }) {
  const open = relay.status === "gathering" && typeof seats === "number" && seats < relay.max_players;
  return (
    <article className="card card-hover flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        {/* A revealed relay has a song, so it gets that song's plate (the same one as its page). */}
        {relay.status === "revealed" && <CoverPlate seed={relay.id} title={relay.title} className="h-12 w-12" />}
        <h3 className="min-w-0 flex-1 break-words text-base font-semibold leading-snug">
          <Link to={`/relays/${relay.id}`} className="underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
            {relay.title}
          </Link>
        </h3>
        <RelayStatusBadge status={relay.status} />
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
        <Avatar profile={relay.creator} size="xs" />
        <span className="truncate">
          Started by {displayName(relay.creator)} · {timeAgo(relay.created_at)}
        </span>
      </p>
      <p className="mt-3 text-sm text-fg-soft">{describePieceKinds(relay.piece_kinds)}</p>
      <p className="mt-auto pt-4 text-xs text-fg-muted">
        {relay.piece_count} of {relay.max_players} pieces added
        {typeof seats === "number" && relay.status === "gathering" ? ` · ${seats} of ${relay.max_players} players` : ""}
        {open && <span className="ml-1.5 font-medium text-accent-text">· Open to join</span>}
      </p>
    </article>
  );
}

/** The whole chain in order, with who wrote each piece. */
export function PieceChain({ pieces }: { pieces: RelayPiece[] }) {
  return (
    <ol className="space-y-2">
      {[...pieces]
        .sort((a, b) => a.position - b.position)
        .map((p) => (
          <li key={p.position} className="flex gap-3 rounded-card border border-ink-600 bg-ink-900 p-3.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-700 text-xs font-semibold text-fg-soft" aria-hidden>
              {p.position}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs text-fg-subtle">
                <span className="sr-only">Piece {p.position}, </span>
                {RELAY_KIND_LABEL[p.kind]}
              </p>
              <p className="mt-0.5 whitespace-pre-line break-words text-base text-fg">{p.text}</p>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-fg-muted">
                {p.user ? (
                  <>
                    <Avatar profile={p.user} size="xs" />
                    <Link to={`/u/${p.user.handle}`} className="link">
                      {displayName(p.user)}
                    </Link>
                  </>
                ) : (
                  "A player who left ONUS"
                )}
              </p>
            </div>
          </li>
        ))}
    </ol>
  );
}

/** Pieces ready to paste into Suno: style tags as one style prompt, the rest as lyrics in order. */
export function piecesForSuno(pieces: RelayPiece[]): { style: string; lyrics: string } {
  const ordered = [...pieces].sort((a, b) => a.position - b.position);
  return {
    style: ordered
      .filter((p) => p.kind === "style_tag")
      .map((p) => p.text.trim())
      .join(", "),
    lyrics: ordered
      .filter((p) => p.kind !== "style_tag")
      .map((p) => p.text.trim())
      .join("\n"),
  };
}
