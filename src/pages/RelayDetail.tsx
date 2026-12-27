import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat2, Send, Trash2, UserMinus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import type { Relay, RelayPiece, RelayPlayer, RelayTurnView } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useDraft } from "../hooks/useDraft";
import { useTitle } from "../hooks/useDocumentTitle";
import {
  addPiece,
  currentTurnUserId,
  deleteRelay,
  finishRelay,
  getMyTurn,
  getRelay,
  joinRelay,
  leaveRelay,
  listPieces,
  listPlayers,
  relayKeys,
  wrapUpRelay,
} from "../lib/features/relay";
import { SUNO_SONG_LINK_ERROR, SUNO_SONG_URL } from "../lib/features/shared";
import { settleSunoLink } from "../lib/features/sunoLink";
import { RELAY_KIND_HINT, RELAY_KIND_LABEL, RELAY_KIND_PLACEHOLDER, describePieceKinds } from "../lib/features/familyRecipeRelayWords";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { ConfirmDialog } from "../components/Dialog";
import { DraftNote, FormError, TextArea, focusFirstInvalid } from "../components/Field";
import { SunoLinkField } from "../components/SunoLinkField";
import { CopyButton } from "../components/Recipes";
import { PieceChain, RelaySteps, RelayStatusBadge, piecesForSuno } from "../components/Relay";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { CoverPlate } from "../components/CoverPlate";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink, cx } from "../components/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ask = { type: "remove"; player: RelayPlayer } | { type: "leave" } | { type: "wrap" } | { type: "delete" };

function ordered(players: RelayPlayer[]): RelayPlayer[] {
  return [...players].sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.user_id.localeCompare(b.user_id));
}

export default function RelayDetail() {
  const { id = "" } = useParams();
  const valid = UUID.test(id);
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const q = useQuery({ queryKey: relayKeys.detail(id), enabled: valid, queryFn: () => getRelay(id) });
  const relay = q.data;
  useTitle(relay?.title);
  const playersQ = useQuery({ queryKey: relayKeys.players(id), enabled: valid && Boolean(relay), queryFn: () => listPlayers(id) });
  const piecesQ = useQuery({ queryKey: relayKeys.pieces(id), enabled: valid && Boolean(relay), queryFn: () => listPieces(id) });
  const turnQ = useQuery({ queryKey: relayKeys.myTurn(id, user?.id), enabled: valid && Boolean(relay) && Boolean(user), queryFn: () => getMyTurn(id) });

  const [ask, setAsk] = useState<Ask | null>(null);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: relayKeys.all });

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/relays", label: "Prompt relays" }]} />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!relay) return <Missing />;

  const players = ordered(playersQ.data ?? []);
  const pieces = piecesQ.data ?? [];
  const turn = turnQ.data ?? null;
  const turnId = currentTurnUserId(players, relay);
  const turnPlayer = players.find((p) => p.user_id === turnId) ?? null;
  const myIndex = user ? players.findIndex((p) => p.user_id === user.id) : -1;
  const isPlayer = myIndex >= 0;
  const myPiece = user ? pieces.find((p) => p.user_id === user.id) ?? null : null;
  const isStarter = user?.id === relay.creator_id;
  const isFinisher = Boolean(user && relay.finisher_id === user.id);
  const full = players.length >= relay.max_players;
  const finisher =
    players.find((p) => p.user_id === relay.finisher_id)?.user ?? pieces.find((p) => p.user_id === relay.finisher_id)?.user ?? null;
  const lastPlayer = relay.piece_count > 0 ? players[relay.piece_count - 1] ?? null : null;

  const next =
    relay.status === "revealed"
      ? "Nothing else needs to happen. Listen to the song and see who wrote each piece."
      : relay.status === "finished"
        ? isFinisher
          ? "Next: make the song on Suno with the pieces below, then paste its link here."
          : `Next: ${finisher ? displayName(finisher) : "the last player"} makes the song on Suno and posts it here.`
        : turn?.your_turn
          ? "Next: it is your turn. Add your piece below."
          : turnPlayer
            ? `Next: ${turnPlayer.user_id === user?.id ? "you" : displayName(turnPlayer.user)} adds piece ${relay.piece_count + 1}.`
            : "Next: waiting for the next player to join.";

  const join = async () => {
    setJoining(true);
    try {
      await joinRelay(user!.id, relay.id);
      toast.success("You joined. We will let you know when it is your turn.");
      await refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setJoining(false);
    }
  };

  const runAsk = async () => {
    if (!ask) return;
    setAskBusy(true);
    setAskError(null);
    try {
      if (ask.type === "remove") {
        await leaveRelay(relay.id, ask.player.user_id);
        toast.success(`${displayName(ask.player.user)} was taken out of the relay.`);
      } else if (ask.type === "leave") {
        await leaveRelay(relay.id, user!.id);
        toast.success("You left the relay.");
      } else if (ask.type === "wrap") {
        await wrapUpRelay(relay.id);
        toast.success("Relay wrapped up. The last player is asked to make the song.");
      } else {
        await deleteRelay(relay.id);
        toast.success("Relay removed.");
        setAsk(null);
        await refresh();
        navigate("/relays");
        return;
      }
      setAsk(null);
      await refresh();
    } catch (err) {
      setAskError(friendlyError(err));
    } finally {
      setAskBusy(false);
    }
  };

  const askText: Record<Ask["type"], { title: string; description: string; confirm: string; cancel?: string }> = {
    remove: {
      title: `Take ${ask?.type === "remove" ? displayName(ask.player.user) : "this player"} out of the relay?`,
      description: "They have not added a piece yet. Their seat opens for someone else. They can join again if there is room.",
      confirm: "Take them out",
      cancel: "No, keep them",
    },
    leave: {
      title: "Leave this relay?",
      description: "Your seat opens for someone else. You can join again later if there is still room.",
      confirm: "Leave relay",
      cancel: "No, stay in",
    },
    wrap: {
      title: "Wrap up the relay now?",
      description: `No more pieces are added. ${lastPlayer ? displayName(lastPlayer.user) : "The last player"} added the last piece, so they make the song on Suno. Players still waiting do not get a turn.`,
      confirm: "Wrap up now",
      cancel: "No, keep it going",
    },
    delete: {
      title: "Remove this relay?",
      description: "The relay and every piece in it are removed for everyone. You cannot undo this.",
      confirm: "Remove relay",
    },
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/relays", label: "Prompt relays" }]} current={relay.title} />
      <div className="mx-auto mt-6 max-w-3xl space-y-6">
        <header>
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow">Prompt relay</p>
            <RelayStatusBadge status={relay.status} />
          </div>
          <h1 className="normal-case mt-2 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{relay.title}</h1>
          <p className="mt-3 text-sm text-fg-muted">
            Started by{" "}
            {relay.creator ? (
              <Link to={`/u/${relay.creator.handle}`} className="link">
                {displayName(relay.creator)}
              </Link>
            ) : (
              "a member"
            )}{" "}
            on {formatDate(relay.created_at)}. {describePieceKinds(relay.piece_kinds)}.
          </p>
        </header>

        <RelaySteps status={relay.status} next={next} />

        {/* What this person can do now */}
        {relay.status === "gathering" && !user && (
          <div className="card p-5">
            <p className="text-sm text-fg-soft">Sign in to join this relay and add a piece.</p>
            <ButtonLink to={`/auth?next=${encodeURIComponent(`/relays/${relay.id}`)}`} className="mt-3">
              Sign in to join
            </ButtonLink>
          </div>
        )}
        {relay.status === "gathering" && user && !isPlayer && (
          <div className="card p-5">
            {full ? (
              <p className="text-sm text-fg-soft">Every seat is taken. You can watch, and you will see the whole chain when the song is posted.</p>
            ) : (
              <>
                <p className="text-sm text-fg-soft">
                  Join to add piece {players.length + 1}, a {RELAY_KIND_LABEL[relay.piece_kinds[players.length] ?? "lyric_line"].toLowerCase()}. When it is your
                  turn, you see only the piece right before yours.
                </p>
                <Button className="mt-3" onClick={() => void join()} loading={joining}>
                  Join this relay
                </Button>
              </>
            )}
          </div>
        )}
        {relay.status === "gathering" && user && isPlayer && (
          <MyTurnPanel relay={relay} turn={turn} turnLoading={turnQ.isLoading} turnError={turnQ.error} onRetry={() => turnQ.refetch()} myPiece={myPiece} myIndex={myIndex} />
        )}
        {relay.status === "finished" &&
          (isFinisher ? (
            <FinishPanel relay={relay} pieces={pieces} loading={piecesQ.isLoading} />
          ) : (
            <div className="card p-5 text-sm text-fg-soft">
              Every piece is in. {finisher ? displayName(finisher) : "The last player"} is making the song on Suno. You get a notification when it is posted.
              {myPiece && <OwnPiece piece={myPiece} />}
            </div>
          ))}
        {relay.status === "revealed" && (
          <section aria-labelledby="reveal-h" className="space-y-4">
            <div className="flex items-center gap-3">
              <CoverPlate seed={relay.id} title={relay.title} className="h-14 w-14" />
              <h2 id="reveal-h" className="text-lg font-[750]">
                The song
              </h2>
            </div>
            {relay.final_suno_url && <SunoMedia url={relay.final_suno_url} title={relay.title} />}
            <p className="text-sm text-fg-muted">
              Made on Suno by {finisher ? displayName(finisher) : "the last player"}
              {relay.revealed_at ? ` and posted ${formatDate(relay.revealed_at)}` : ""}.
            </p>
            <h2 className="pt-2 text-lg font-[750]">The whole chain</h2>
            {piecesQ.isLoading ? (
              <div className="skeleton h-24 w-full" aria-busy="true" />
            ) : piecesQ.isError ? (
              <ErrorState compact error={piecesQ.error} onRetry={() => piecesQ.refetch()} />
            ) : (
              <PieceChain pieces={pieces} />
            )}
          </section>
        )}

        {/* Players */}
        <section aria-labelledby="players-h" className="card p-5 sm:p-6">
          <h2 id="players-h" className="label">
            Players in turn order ({players.length} of {relay.max_players})
          </h2>
          {playersQ.isError ? (
            <ErrorState compact className="mt-3" error={playersQ.error} onRetry={() => playersQ.refetch()} />
          ) : (
            <ol className="mt-3 space-y-2">
              {relay.piece_kinds.map((kind, i) => {
                const p = players[i];
                const played = i < relay.piece_count;
                const isTurn = relay.status === "gathering" && p && p.user_id === turnId;
                const isMe = p && p.user_id === user?.id;
                return (
                  <li key={i} className={cx("flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5", isTurn ? "border-accent/60 bg-accent-soft" : "border-ink-600 bg-ink-900")}>
                    <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-fg-subtle">{i + 1}</span>
                    {p ? (
                      <span className="flex min-w-0 flex-1 items-center gap-2">
                        <Avatar profile={p.user} size="xs" />
                        {p.user ? (
                          <Link to={`/u/${p.user.handle}`} className="truncate text-sm font-medium text-fg underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
                            {displayName(p.user)}
                            {isMe ? " (you)" : ""}
                          </Link>
                        ) : (
                          <span className="truncate text-sm text-fg-muted">A member</span>
                        )}
                      </span>
                    ) : (
                      <span className="min-w-0 flex-1 text-sm text-fg-subtle">Open seat</span>
                    )}
                    <span className="text-xs text-fg-muted">{RELAY_KIND_LABEL[kind]}</span>
                    {p && (
                      <Badge tone={played ? "success" : isTurn ? "accent" : "neutral"}>{played ? "Added a piece" : isTurn ? (isMe ? "Your turn" : "Their turn") : "Waiting"}</Badge>
                    )}
                    {p && isStarter && !isMe && !played && relay.status === "gathering" && (
                      <button type="button" className="btn-quiet btn-quiet-danger" onClick={() => setAsk({ type: "remove", player: p })}>
                        <UserMinus className="h-3.5 w-3.5" aria-hidden /> Take out<span className="sr-only"> {displayName(p.user)}</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {relay.status === "gathering" && user && (isStarter || (isPlayer && !myPiece)) && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-600 pt-4">
              {isStarter && relay.piece_count >= 2 && (
                <Button variant="secondary" size="sm" onClick={() => setAsk({ type: "wrap" })}>
                  Wrap up now
                </Button>
              )}
              {isStarter && (
                <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setAsk({ type: "delete" })}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove relay
                </Button>
              )}
              {!isStarter && isPlayer && !myPiece && (
                <Button variant="ghost" size="sm" onClick={() => setAsk({ type: "leave" })}>
                  Leave relay
                </Button>
              )}
            </div>
          )}
          {isStarter && relay.status === "gathering" && relay.piece_count < 2 && (
            <p className="mt-3 text-xs text-fg-subtle">If the relay stalls, you can wrap it up once 2 pieces are in.</p>
          )}
        </section>

        <div className="flex justify-end">
          <ShareButton path={`/relays/${relay.id}`} label="Copy link to invite players" />
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(ask)}
        onClose={() => {
          setAsk(null);
          setAskError(null);
        }}
        onConfirm={() => void runAsk()}
        title={ask ? askText[ask.type].title : ""}
        description={ask ? askText[ask.type].description : ""}
        confirmLabel={ask ? askText[ask.type].confirm : ""}
        cancelLabel={ask ? askText[ask.type].cancel : undefined}
        danger
        loading={askBusy}
        error={askError}
      />
    </div>
  );
}

function OwnPiece({ piece }: { piece: RelayPiece }) {
  return (
    <div className="mt-3 rounded-lg border border-ink-600 bg-ink-900 px-3.5 py-2.5">
      <p className="text-xs text-fg-subtle">
        Your piece ({RELAY_KIND_LABEL[piece.kind].toLowerCase()}, number {piece.position})
      </p>
      <p className="mt-0.5 whitespace-pre-line break-words text-fg">{piece.text}</p>
    </div>
  );
}

function PreviousPiece({ turn }: { turn: RelayTurnView }) {
  if (!turn.prev_text || !turn.prev_kind) return <p className="text-sm text-fg-muted">You go first. There is no piece before yours.</p>;
  return (
    <div className="rounded-lg border border-accent/40 bg-accent-soft px-4 py-3">
      <p className="text-xs font-medium text-accent-text">
        The piece before yours ({RELAY_KIND_LABEL[turn.prev_kind].toLowerCase()}, number {turn.prev_position})
      </p>
      <p className="mt-1 whitespace-pre-line break-words text-base text-fg">{turn.prev_text}</p>
    </div>
  );
}

function MyTurnPanel({
  relay,
  turn,
  turnLoading,
  turnError,
  onRetry,
  myPiece,
  myIndex,
}: {
  relay: Relay;
  turn: RelayTurnView | null;
  turnLoading: boolean;
  turnError: unknown;
  onRetry: () => void;
  myPiece: RelayPiece | null;
  myIndex: number;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText, draft] = useDraft(`relay-piece:${relay.id}`, "");
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (turnLoading) return <div className="skeleton h-32 w-full" aria-busy="true" />;
  if (turnError) return <ErrorState compact error={turnError} onRetry={onRetry} />;

  if (myPiece || (turn && turn.your_position && !turn.your_turn && turn.your_position <= relay.piece_count)) {
    return (
      <div className="card p-5">
        <h2 className="text-lg font-[750]">Your piece is in</h2>
        <p className="mt-1 text-sm text-fg-muted">Wait for the others. Everyone sees the whole chain once the song is posted.</p>
        {turn && turn.prev_text && (
          <div className="mt-3">
            <PreviousPiece turn={turn} />
          </div>
        )}
        {myPiece && <OwnPiece piece={myPiece} />}
      </div>
    );
  }

  if (!turn?.your_turn || !turn.next_kind) {
    const ahead = Math.max(myIndex - relay.piece_count, 0);
    return (
      <div className="card p-5">
        <h2 className="text-lg font-[750]">Waiting for your turn</h2>
        <p className="mt-1 text-sm text-fg-muted">
          You add piece {myIndex + 1}, a {RELAY_KIND_LABEL[relay.piece_kinds[myIndex] ?? "lyric_line"].toLowerCase()}.{" "}
          {ahead === 1 ? "1 player goes before you." : `${ahead} players go before you.`} We send you a notification when it is your turn.
        </p>
      </div>
    );
  }

  const kind = turn.next_kind;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const t = text.trim();
    if (!t) {
      setError(`Write your ${RELAY_KIND_LABEL[kind].toLowerCase()}.`);
      focusFirstInvalid(form);
      return;
    }
    if (t.length > 300) {
      setError("Keep your piece to 300 characters.");
      focusFirstInvalid(form);
      return;
    }
    setError(null);
    setBusy(true);
    setServerError(null);
    try {
      const pos = await addPiece(relay.id, t);
      draft.clear();
      toast.success(pos >= relay.max_players ? "Your piece is in. That was the last one, so you make the song now." : "Your piece is in. The next player is told it is their turn.");
      await qc.invalidateQueries({ queryKey: relayKeys.all });
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card space-y-5 border-accent/50 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-[750]">Your turn: piece {turn.your_position}</h2>
        <p className="mt-1 text-sm text-fg-muted">
          You see only the piece right before yours. Add a {RELAY_KIND_LABEL[kind].toLowerCase()} that follows it. Once it is in, you cannot change it.
        </p>
      </div>
      <PreviousPiece turn={turn} />
      <DraftNote draft={draft} />
      <TextArea
        label={`Your ${RELAY_KIND_LABEL[kind].toLowerCase()}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={300}
        showCount
        rows={3}
        placeholder={RELAY_KIND_PLACEHOLDER[kind]}
        hint={RELAY_KIND_HINT[kind]}
        error={error}
      />
      <FormError message={serverError} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          <Send className="h-4 w-4" aria-hidden /> Add my piece
        </Button>
      </div>
    </form>
  );
}

function FinishPanel({ relay, pieces, loading }: { relay: Relay; pieces: RelayPiece[]; loading: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [url, setUrl, draft] = useDraft(`relay-finish:${relay.id}`, "");
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const forSuno = piecesForSuno(pieces);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const link = await settleSunoLink(url, setBusy);
    if (!SUNO_SONG_URL.test(link.url)) {
      setError(link.url ? (link.error ?? SUNO_SONG_LINK_ERROR) : "Paste the Suno song link.");
      focusFirstInvalid(form);
      return;
    }
    setError(null);
    setBusy(true);
    setServerError(null);
    try {
      await finishRelay(relay.id, link.url);
      draft.clear();
      toast.success("Posted. Everyone can now hear the song and see the whole chain.");
      await qc.invalidateQueries({ queryKey: relayKeys.all });
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="finish-h" className="card space-y-5 border-accent/50 p-5 sm:p-6">
      <div>
        <h2 id="finish-h" className="text-lg font-[750]">
          Your turn: make the song
        </h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-fg-soft">
          <li>Copy the style and the lyrics below into Suno.</li>
          <li>Make the song on Suno. Keep the take you like best.</li>
          <li>Paste the song's link here. Then everyone sees the whole chain.</li>
        </ol>
      </div>
      {loading ? (
        <div className="skeleton h-24 w-full" aria-busy="true" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-ink-600 bg-ink-900 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-fg-subtle">Style</p>
                {forSuno.style && <CopyButton text={forSuno.style} what="Style" />}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-fg">{forSuno.style || "No style tags in this relay."}</p>
            </div>
            <div className="rounded-lg border border-ink-600 bg-ink-900 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-fg-subtle">Lyrics and sections</p>
                {forSuno.lyrics && <CopyButton text={forSuno.lyrics} what="Lyrics" />}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-fg">{forSuno.lyrics || "No lyric lines in this relay."}</p>
            </div>
          </div>
          <details>
            <summary className="btn-quiet -ml-2.5 cursor-pointer">See who wrote each piece</summary>
            <div className="mt-3">
              <PieceChain pieces={pieces} />
            </div>
          </details>
        </>
      )}
      <form onSubmit={submit} noValidate className="space-y-4 border-t border-ink-600 pt-5">
        <DraftNote draft={draft} />
        <SunoLinkField
          label="Suno song link"
          value={url}
          onChange={(x) => {
            setUrl(x);
            setError(null);
          }}
          error={error}
        />
        <FormError message={serverError} />
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            Post the song and reveal
          </Button>
        </div>
      </form>
    </section>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/relays", label: "Prompt relays" }]} />
      <EmptyState
        className="mt-6"
        icon={<Repeat2 className="h-5 w-5" aria-hidden />}
        title="Relay not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/relays">See all relays</ButtonLink>}
      />
    </div>
  );
}
