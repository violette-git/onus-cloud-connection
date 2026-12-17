import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, Clock, Gift, Mail, Music2, Pencil, PartyPopper, Send, Sparkles, Tag as TagIcon, Ticket, XCircle } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { DELIVERY_SELECT, PITCH_SELECT, REQUEST_SELECT } from "../lib/selects";
import type { Delivery, Pitch, ProfileMini, SongRequest } from "../lib/types";
import { LIMITS, STATUS_LABEL } from "../lib/constants";
import { displayName, formatDate, formatTokens, parseTokens, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { isSunoSongUrl, isSunoUrl } from "../lib/suno";
import { useTitle } from "../hooks/useDocumentTitle";
import { Avatar } from "../components/Avatar";
import { PersonLine, TagList } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { DraftNote, FormError, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { ReportButton } from "../components/ReportButton";
import { FlyerButton } from "../components/ShareButton";
import { RequestForm, type RequestValues } from "../components/RequestForm";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { StatusBadgeTone, StatusStepper } from "../components/StatusStepper";
import { SunoMedia } from "../components/SunoEmbed";
import { Badge, Button, ButtonLink, cx } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { ChipInSection, RequestMadeWith } from "../components/ChipIn";

/* ---------- small building blocks ---------- */

function Panel({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx("card p-5 sm:p-6", className)}>
      {title && <h2 className="mb-4 text-base font-[750]">{title}</h2>}
      {children}
    </section>
  );
}

function Meta({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 label">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 truncate text-sm font-medium text-fg">{value}</dd>
    </div>
  );
}

function ProfileLink({ profile, children }: { profile: ProfileMini | null | undefined; children?: ReactNode }) {
  if (!profile) return <span>{children ?? "Unknown"}</span>;
  return (
    <Link to={`/u/${profile.handle}`} className="font-medium text-fg hover:text-accent-text">
      {children ?? displayName(profile)}
    </Link>
  );
}

function MessageButton({ handle, label = "Message" }: { handle: string; label?: string }) {
  return (
    <ButtonLink to={`/inbox/${handle}`} variant="secondary" size="sm">
      <Mail className="h-3.5 w-3.5" aria-hidden /> {label}
    </ButtonLink>
  );
}

const PITCH_TONE = { pending: "accent", accepted: "success", declined: "neutral", withdrawn: "neutral" } as const;
const PITCH_LABEL = { pending: "Pending", accepted: "Accepted", declined: "Not chosen", withdrawn: "Withdrawn" } as const;

function PitchItem({ pitch, actions }: { pitch: Pitch; actions?: ReactNode }) {
  return (
    <li className="rounded-card border border-ink-600 bg-ink-900 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar profile={pitch.creator} size="md" />
          <div className="min-w-0">
            <ProfileLink profile={pitch.creator} />
            <p className="truncate text-xs text-fg-subtle">
              {pitch.creator ? `@${pitch.creator.handle} · ` : ""}
              {timeAgo(pitch.created_at)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-fg">{formatTokens(pitch.price_tokens, "Song tokens open")}</span>
          <Badge tone={PITCH_TONE[pitch.status]}>{PITCH_LABEL[pitch.status]}</Badge>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-sm text-fg-soft">{pitch.message}</p>
      {pitch.sample_url && (
        <div className="mt-4">
          <p className="mb-2 label">Sample of their work</p>
          <SunoMedia url={pitch.sample_url} title={`Sample from ${displayName(pitch.creator)}`} label="Listen to their sample" />
        </div>
      )}
      {actions && <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-600 pt-4">{actions}</div>}
    </li>
  );
}

/* ---------- forms ---------- */

function PitchForm({ requestId, userId, onDone }: { requestId: string; userId: string; onDone: () => void }) {
  const [v, setV, draft] = useDraft(`pitch:${requestId}`, { message: "", price: "", sample: "" });
  const { message, price, sample } = v;
  const setMessage = (x: string) => setV((p) => ({ ...p, message: x }));
  const setPrice = (x: string) => setV((p) => ({ ...p, price: x }));
  const setSample = (x: string) => setV((p) => ({ ...p, sample: x }));
  const [errors, setErrors] = useState<{ message?: string; price?: string; sample?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const m = message.trim();
    if (m.length < LIMITS.pitchMessage.min) next.message = "Write a short pitch, at least 5 characters.";
    let priceTokens: number | null = null;
    if (price.trim()) {
      const t = parseTokens(price);
      if (t === undefined) next.price = "Enter a whole number of song tokens, like 40.";
      else if (t > LIMITS.songTokens) next.price = `The most you can ask is ${LIMITS.songTokens.toLocaleString("en-US")} song tokens.`;
      else priceTokens = t;
    }
    const s = sample.trim();
    if (s && !isSunoUrl(s)) next.sample = "Use a link that starts with https://suno.com/";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { error } = await supabase.from("request_pitches").insert({
      request_id: requestId,
      creator_id: userId,
      message: m,
      price_tokens: priceTokens,
      sample_url: s || null,
    });
    setBusy(false);
    if (error) setServerError(error.code === "23505" ? "You have already pitched on this request." : friendlyError(error));
    else {
      draft.clear();
      onDone();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <p className="text-sm text-fg-muted">
        A pitch is your offer to make this song: a short note, the song tokens you ask for and a sample. The requester reads every pitch and picks one creator.
      </p>
      <DraftNote draft={draft} />
      <TextArea
        label="Your pitch"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={LIMITS.pitchMessage.max}
        showCount
        rows={5}
        placeholder="How you would approach this song, and why you are the right creator for it."
        error={errors.message}
      />
      <TextField
        label="Song tokens you ask for"
        optional
        inputMode="numeric"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        placeholder="Leave empty to discuss"
        hint="How many song tokens you ask for to make the song, as a whole number like 40. ONUS only writes down the number. The tokens stay on Suno."
        error={errors.price}
      />
      <TextField
        label="Sample of your work"
        optional
        type="url"
        value={sample}
        onChange={(e) => setSample(e.target.value)}
        placeholder="https://suno.com/song/..."
        hint="A Suno link to a song you made, so the requester can hear your style."
        error={errors.sample}
      />
      <FormError message={serverError} />
      <Button type="submit" className="w-full" loading={busy}>
        <Send className="h-4 w-4" aria-hidden /> Send pitch
      </Button>
      <p className="text-xs text-fg-subtle">Next: you get a notification if the requester picks you. You can withdraw a pitch until then.</p>
    </form>
  );
}

function DeliverForm({ requestId, redeliver, onDone }: { requestId: string; redeliver: boolean; onDone: () => void }) {
  const [v, setV, draft] = useDraft(`delivery:${requestId}`, { url: "", note: "" });
  const { url, note } = v;
  const setUrl = (x: string) => setV((p) => ({ ...p, url: x }));
  const setNote = (x: string) => setV((p) => ({ ...p, note: x }));
  const [errors, setErrors] = useState<{ url?: string; note?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const u = url.trim();
    if (!isSunoSongUrl(u)) next.url = "Paste a Suno song link, like https://suno.com/song/... or https://suno.com/s/...";
    if (note.trim().length > LIMITS.deliveryNote) next.note = `Keep the note under ${LIMITS.deliveryNote} characters.`;
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { error } = await supabase.rpc("deliver_song", { p_request: requestId, p_url: u, p_note: note.trim() || null });
    setBusy(false);
    if (error) setServerError(friendlyError(error));
    else {
      draft.clear();
      onDone();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <TextField
        label="Suno song link"
        type="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://suno.com/song/..."
        hint="Use Share, then Copy link on Suno. Make sure the song is public or unlisted."
        error={errors.url}
      />
      <TextArea
        label="Note to the requester"
        optional
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={LIMITS.deliveryNote}
        showCount
        rows={3}
        placeholder="Anything they should know about the song."
        error={errors.note}
      />
      <FormError message={serverError} />
      <Button type="submit" className="w-full" loading={busy}>
        <Music2 className="h-4 w-4" aria-hidden /> {redeliver ? "Send a new version" : "Deliver song"}
      </Button>
    </form>
  );
}

/* ---------- page ---------- */

type Confirm = { kind: "accept"; pitch: Pitch } | { kind: "cancel" } | { kind: "complete" } | { kind: "withdraw"; pitch: Pitch } | null;

export default function RequestDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const validId = /^[0-9a-f-]{36}$/i.test(id);

  const requestQ = useQuery({
    queryKey: ["request", id],
    enabled: validId,
    queryFn: async () => {
      const { data, error } = await supabase.from("song_requests").select(REQUEST_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as SongRequest | null;
    },
  });
  const request = requestQ.data;
  useTitle(request?.title);

  const pitchesQ = useQuery({
    queryKey: ["pitches", id, user?.id],
    enabled: validId && Boolean(user) && Boolean(request),
    queryFn: async () => {
      const { data, error } = await supabase.from("request_pitches").select(PITCH_SELECT).eq("request_id", id).order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Pitch[];
    },
  });

  const deliveriesQ = useQuery({
    queryKey: ["deliveries", id],
    enabled: validId && Boolean(request),
    queryFn: async () => {
      const { data, error } = await supabase.from("deliveries").select(DELIVERY_SELECT).eq("request_id", id).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Delivery[];
    },
  });

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["request", id] }),
      qc.invalidateQueries({ queryKey: ["pitches", id] }),
      qc.invalidateQueries({ queryKey: ["deliveries", id] }),
      qc.invalidateQueries({ queryKey: ["requests"] }),
      qc.invalidateQueries({ queryKey: ["landing"] }),
    ]);
  };

  const action = useMutation({
    mutationFn: async (c: NonNullable<Confirm>) => {
      if (c.kind === "accept") {
        const { error } = await supabase.rpc("accept_pitch", { p_pitch: c.pitch.id });
        if (error) throw error;
        return `You chose ${displayName(c.pitch.creator)}. They can now deliver your song.`;
      }
      if (c.kind === "withdraw") {
        const { error } = await supabase.rpc("withdraw_pitch", { p_pitch: c.pitch.id });
        if (error) throw error;
        return "Your pitch was withdrawn.";
      }
      if (c.kind === "complete") {
        const { error } = await supabase.rpc("complete_request", { p_request: id });
        if (error) throw error;
        return "Approved. This request is now complete.";
      }
      const { error } = await supabase.from("song_requests").update({ status: "cancelled" }).eq("id", id);
      if (error) throw error;
      return "Your request was cancelled.";
    },
    onSuccess: async (msg) => {
      setConfirm(null);
      setConfirmError(null);
      setNotice(msg);
      await refresh();
    },
    onError: (err) => setConfirmError(friendlyError(err)),
  });

  const saveEdit = async (values: RequestValues) => {
    setEditBusy(true);
    setEditError(null);
    const { error } = await supabase.from("song_requests").update(values).eq("id", id);
    setEditBusy(false);
    if (error) {
      setEditError(friendlyError(error));
      return;
    }
    setEditing(false);
    setNotice("Your changes were saved.");
    await refresh();
  };

  if (!validId) return <NotFoundBlock />;
  if (requestQ.isLoading) return <PageLoading />;
  if (requestQ.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={requestQ.error} onRetry={() => requestQ.refetch()} />
      </div>
    );
  if (!request) return <NotFoundBlock />;

  const isRequester = user?.id === request.requester_id;
  const isChosen = Boolean(user) && user?.id === request.creator_id;
  const pitches = pitchesQ.data ?? [];
  const myPitch = user ? pitches.find((p) => p.creator_id === user.id) : undefined;
  const deliveries = deliveriesQ.data ?? [];
  const [latest, ...earlier] = deliveries;

  /* ----- side panel content by role and status ----- */
  let side: ReactNode = null;
  if (isRequester) {
    if (request.status === "open") {
      side = (
        <Panel title="Your request">
          <p className="text-sm text-fg-muted">
            Creators can pitch while it is open. Review pitches below and accept the one you like. Accepting closes the request to new pitches.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)} disabled={editing}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit request
            </Button>
            <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm({ kind: "cancel" })}>
              <XCircle className="h-4 w-4" aria-hidden /> Cancel request
            </Button>
          </div>
        </Panel>
      );
    } else if (request.status === "in_progress") {
      side = (
        <Panel title="In progress">
          <p className="text-sm text-fg-muted">
            <ProfileLink profile={request.creator} /> is making your song. You will see it here as soon as it is delivered.
          </p>
          {request.creator && (
            <div className="mt-5">
              <MessageButton handle={request.creator.handle} label="Message your creator" />
            </div>
          )}
        </Panel>
      );
    } else if (request.status === "delivered") {
      side = (
        <Panel title="Your song is here" className="border-accent/40">
          <p className="text-sm text-fg-muted">
            Listen to the delivery. If it is right, approve it to complete the request. Want changes? Message your creator, and they can send a new version.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={() => setConfirm({ kind: "complete" })}>
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Approve delivery
            </Button>
            {request.creator && <MessageButton handle={request.creator.handle} label="Ask for changes" />}
          </div>
        </Panel>
      );
    } else if (request.status === "completed") {
      side = (
        <Panel>
          <div className="flex items-start gap-3">
            <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
            <p className="text-sm text-fg-muted">
              Complete. Thank you for supporting <ProfileLink profile={request.creator} />.
            </p>
          </div>
        </Panel>
      );
    }
  } else if (isChosen && (request.status === "in_progress" || request.status === "delivered")) {
    side = (
      <Panel title={request.status === "delivered" ? "Send a new version" : "Deliver the song"} className="border-accent/40">
        <p className="mb-5 text-sm text-fg-muted">
          {request.status === "delivered"
            ? "Waiting for the requester to approve. If they asked for changes, deliver an updated link."
            : "You were chosen for this request. When the song is ready, paste its Suno link here."}
        </p>
        <DeliverForm requestId={request.id} redeliver={request.status === "delivered"} onDone={() => { setNotice("Delivered. The requester can listen now."); void refresh(); }} />
        {request.requester && (
          <div className="mt-4 border-t border-ink-600 pt-4">
            <MessageButton handle={request.requester.handle} label="Message the requester" />
          </div>
        )}
      </Panel>
    );
  } else if (isChosen && request.status === "completed") {
    side = (
      <Panel>
        <div className="flex items-start gap-3">
          <PartyPopper className="mt-0.5 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
          <p className="text-sm text-fg-muted">The requester approved your song. Nice work.</p>
        </div>
      </Panel>
    );
  } else if (request.status === "open") {
    if (!user) {
      side = (
        <Panel title="Want to make this song?">
          <p className="text-sm text-fg-muted">Sign in to send a pitch with the song tokens you ask for and a sample of your work.</p>
          <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`} className="mt-5 w-full">
            Sign in to pitch
          </ButtonLink>
        </Panel>
      );
    } else if (pitchesQ.isLoading) {
      side = (
        <Panel>
          <div className="skeleton h-4 w-1/2" />
          <div className="skeleton mt-4 h-24 w-full" />
        </Panel>
      );
    } else if (pitchesQ.isError) {
      side = <ErrorState compact error={pitchesQ.error} onRetry={() => pitchesQ.refetch()} />;
    } else if (myPitch) {
      side = (
        <Panel title="Your pitch">
          <ul>
            <PitchItem
              pitch={myPitch}
              actions={
                myPitch.status === "pending" ? (
                  <Button variant="ghost" size="sm" onClick={() => setConfirm({ kind: "withdraw", pitch: myPitch })}>
                    Withdraw pitch
                  </Button>
                ) : undefined
              }
            />
          </ul>
          {myPitch.status === "pending" && <p className="mt-3 text-xs text-fg-subtle">The requester will see it with the other pitches.</p>}
        </Panel>
      );
    } else {
      side = (
        <Panel title="Pitch on this request">
          <PitchForm requestId={request.id} userId={user.id} onDone={() => { setNotice("Pitch sent. You will hear back if you are chosen."); void refresh(); }} />
        </Panel>
      );
    }
  } else if (request.status !== "cancelled") {
    side = (
      <Panel>
        <div className="flex items-start gap-3">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-fg-subtle" aria-hidden />
          <p className="text-sm text-fg-muted">
            This request is no longer taking pitches.
            {request.creator && (
              <>
                {" "}
                <ProfileLink profile={request.creator} /> is the creator.
              </>
            )}
          </p>
        </div>
      </Panel>
    );
  }

  const confirmCopy = (() => {
    if (!confirm) return null;
    switch (confirm.kind) {
      case "accept":
        return {
          title: `Choose ${displayName(confirm.pitch.creator)}?`,
          description: `They will make your song${confirm.pitch.price_tokens !== null ? ` for ${formatTokens(confirm.pitch.price_tokens)}` : ""}. The other pitches will be closed, and this cannot be undone.`,
          label: "Accept pitch",
          danger: false,
        };
      case "withdraw":
        return { title: "Withdraw your pitch?", description: "The requester will no longer see it, and you cannot pitch on this request again.", label: "Withdraw", danger: true };
      case "complete":
        return { title: "Approve this delivery?", description: "This marks the request as completed. Make sure you have listened to the latest version.", label: "Approve", danger: false };
      case "cancel":
        return { title: "Cancel this request?", description: "Creators will no longer be able to pitch. This cannot be undone.", label: "Cancel request", danger: true };
    }
  })();

  return (
    <div className="container-onus py-10 sm:py-14">
      <BackLink current={request.title} />

      {/* Header */}
      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={StatusBadgeTone(request.status)}>{STATUS_LABEL[request.status]}</Badge>
          <span className="text-sm text-fg-subtle">Posted {formatDate(request.created_at)}</span>
        </div>
        <h1 className="normal-case mt-3 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{request.title}</h1>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Link to={request.requester ? `/u/${request.requester.handle}` : "#"} className="rounded-md hover:opacity-90">
            <PersonLine profile={request.requester} suffix={request.requester ? `@${request.requester.handle}` : undefined} size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            {user && !isRequester && request.requester && <MessageButton handle={request.requester.handle} />}
            <FlyerButton
              path={`/requests/${request.id}`}
              flyer={{ kind: "Request", title: request.title, seed: request.id, plateTitle: request.title, handle: request.requester?.handle, tags: request.genres }}
            />
            <ReportButton targetType="request" targetId={request.id} />
          </div>
        </div>
      </header>

      {notice && (
        <div role="status" className="mt-6 flex items-start gap-2.5 rounded-card border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{notice}</span>
          <button type="button" className="-my-1.5 inline-flex min-h-[32px] items-center rounded-md px-2 text-xs font-medium underline-offset-2 hover:underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-8">
        <StatusStepper status={request.status} role={isRequester ? "requester" : isChosen ? "creator" : "visitor"} />
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Main column */}
        <div className="min-w-0 space-y-8">
          {editing ? (
            <Panel title="Edit request">
              <RequestForm initial={request} submitLabel="Save changes" onSubmit={saveEdit} onCancel={() => setEditing(false)} busy={editBusy} serverError={editError} />
            </Panel>
          ) : (
            <Panel>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 border-b border-ink-600 pb-5 sm:grid-cols-4">
                <Meta icon={<Ticket className="h-3.5 w-3.5" aria-hidden />} label="Token budget" value={formatTokens(request.budget_tokens)} />
                <Meta icon={<CalendarDays className="h-3.5 w-3.5" aria-hidden />} label="Deadline" value={request.deadline ? formatDate(request.deadline) : "Flexible"} />
                <Meta icon={<PartyPopper className="h-3.5 w-3.5" aria-hidden />} label="Occasion" value={request.occasion || "Not set"} />
                <Meta icon={<Sparkles className="h-3.5 w-3.5" aria-hidden />} label="Mood" value={request.mood || "Not set"} />
              </dl>
              <h2 className="mt-5 label">The brief</h2>
              <p className="mt-2 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{request.brief}</p>
              {(request.genres?.length ?? 0) > 0 && (
                <div className="mt-5 flex items-center gap-2">
                  <TagIcon className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-label="Genres" />
                  <TagList tags={request.genres} max={8} />
                </div>
              )}
            </Panel>
          )}

          {!editing && <ChipInSection request={request} />}

          {/* Deliveries: visible to everyone */}
          {deliveriesQ.isError ? (
            <ErrorState compact error={deliveriesQ.error} onRetry={() => deliveriesQ.refetch()} />
          ) : latest ? (
            <section>
              <h2 className="text-lg font-[750]">{request.status === "completed" ? "The finished song" : "Delivered song"}</h2>
              <div className="mt-4 space-y-3">
                <SunoMedia url={latest.suno_url} songId={latest.suno_song_id} title={request.title} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-fg-muted">
                  <span>
                    By <ProfileLink profile={latest.creator} /> · {formatDate(latest.created_at)}
                  </span>
                  <ReportButton targetType="delivery" targetId={latest.id} />
                </div>
                {latest.note && <p className="whitespace-pre-line break-words rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-soft">{latest.note}</p>}
              </div>
              {earlier.length > 0 && (
                <details className="mt-6 rounded-card border border-ink-600 bg-ink-900/60 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-fg-soft">Earlier versions ({earlier.length})</summary>
                  <div className="mt-4 space-y-6">
                    {earlier.map((d) => (
                      <div key={d.id} className="space-y-2">
                        <SunoMedia url={d.suno_url} songId={d.suno_song_id} title={request.title} />
                        <p className="text-xs text-fg-subtle">Delivered {formatDate(d.created_at)}</p>
                        {d.note && <p className="whitespace-pre-line break-words text-sm text-fg-muted">{d.note}</p>}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </section>
          ) : null}

          {(request.status === "delivered" || request.status === "completed") && <RequestMadeWith requestId={request.id} />}

          {/* Pitches for the requester */}
          {isRequester && (
            <section>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-[750]">Pitches</h2>
                {pitches.length > 0 && <span className="text-sm text-fg-subtle">{pitches.length} received</span>}
              </div>
              <div className="mt-4">
                {pitchesQ.isLoading ? (
                  <div className="skeleton h-32 w-full" />
                ) : pitchesQ.isError ? (
                  <ErrorState compact error={pitchesQ.error} onRetry={() => pitchesQ.refetch()} />
                ) : pitches.length === 0 ? (
                  <EmptyState
                    icon={<Send className="h-5 w-5" aria-hidden />}
                    title={request.status === "open" ? "No pitches yet" : "No pitches"}
                    body={request.status === "open" ? "Creators who want to make this song will show up here. Share the link to get more eyes on it." : undefined}
                  />
                ) : (
                  <ul className="space-y-3">
                    {pitches.map((p) => (
                      <PitchItem
                        key={p.id}
                        pitch={p}
                        actions={
                          request.status === "open" && p.status === "pending" ? (
                            <>
                              <Button size="sm" onClick={() => setConfirm({ kind: "accept", pitch: p })}>
                                Accept pitch
                              </Button>
                              {p.creator && <MessageButton handle={p.creator.handle} />}
                              <ReportButton targetType="pitch" targetId={p.id} className="ml-auto" />
                            </>
                          ) : (
                            <ReportButton targetType="pitch" targetId={p.id} className="ml-auto" />
                          )
                        }
                      />
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Side column */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          {side}
          {isChosen && latest && (request.status === "delivered" || request.status === "completed") && (
            <Panel title="Gift it as a sealed song">
              <p className="text-sm text-fg-muted">
                Wrap this song in a private page with an optional unlock date, like a birthday. The person unwraps it step by step and can send you a reaction.
              </p>
              <ButtonLink to={`/seals/new?request=${request.id}`} variant="secondary" className="mt-4 w-full">
                <Gift className="h-4 w-4" aria-hidden /> Seal this song
              </ButtonLink>
            </Panel>
          )}
          {request.creator && !isRequester && !isChosen && request.status !== "open" && request.status !== "cancelled" && (
            <Panel>
              <p className="label">Creator</p>
              <div className="mt-3 flex items-center gap-3">
                <Avatar profile={request.creator} size="md" />
                <div className="min-w-0">
                  <ProfileLink profile={request.creator} />
                  <p className="truncate text-xs text-fg-subtle">@{request.creator.handle}</p>
                </div>
              </div>
            </Panel>
          )}
        </aside>
      </div>

      {confirmCopy && (
        <ConfirmDialog
          open
          onClose={() => {
            setConfirm(null);
            setConfirmError(null);
          }}
          onConfirm={() => confirm && action.mutate(confirm)}
          title={confirmCopy.title}
          description={confirmCopy.description}
          confirmLabel={confirmCopy.label}
          danger={confirmCopy.danger}
          loading={action.isPending}
          error={confirmError}
        />
      )}
    </div>
  );
}

function BackLink({ current }: { current?: string }) {
  return <Breadcrumbs trail={[{ to: "/requests", label: "Song requests" }]} current={current} />;
}

function NotFoundBlock() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<Music2 className="h-5 w-5" aria-hidden />}
        title="Request not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/requests">Browse requests</ButtonLink>}
      />
    </div>
  );
}
