import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Gift, Link2, Lock, MailOpen, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { deleteSeal, hideSealReaction, listMySeals, listSealReactions, rotateSealLink, sealKeys, sealPath } from "../lib/features/seals";
import type { Seal, SealReaction } from "../lib/types";
import { formatDate } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { FlyerButton } from "../components/ShareButton";
import { Badge, Button, ButtonLink } from "../components/ui";
import { HiddenLabel, KeepUnlistedNote, ReactionCard, isLocked, longDate } from "../components/Seals";
import { shareOrigin } from "../lib/siteAddress";

type Confirm = { kind: "rotate"; seal: Seal } | { kind: "delete"; seal: Seal } | { kind: "hide"; seal: Seal } | null;

function CopyLink({ seal }: { seal: Seal }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = `${shareOrigin()}${sealPath(seal.token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(`Private link copied. Send it to ${seal.recipient_name}.`);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Copy did not work here. The link is ${url}`);
    }
  };
  return (
    <Button size="sm" onClick={() => void copy()}>
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />} {copied ? "Copied" : "Copy private link"}
    </Button>
  );
}

function SealItem({ seal, reaction, highlight, onAsk }: { seal: Seal; reaction?: SealReaction; highlight: boolean; onAsk: (c: NonNullable<Confirm>) => void }) {
  const locked = isLocked(seal);
  return (
    <li className={`card p-5 sm:p-6 ${highlight ? "border-accent/60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-fg-muted">For {seal.recipient_name}</p>
          <h2 className="normal-case mt-0.5 break-words text-lg font-[750]">{seal.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {locked ? (
            <Badge tone="accent">
              <Lock className="h-3 w-3" aria-hidden /> Sealed
            </Badge>
          ) : seal.opened_at ? (
            <Badge tone="success">
              <MailOpen className="h-3 w-3" aria-hidden /> Opened
            </Badge>
          ) : (
            <Badge>Not opened yet</Badge>
          )}
        </div>
      </div>
      <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="label">Unlock date</dt>
          <dd className="mt-0.5 text-fg-soft">{seal.unlock_at ? longDate(seal.unlock_at) : "None. It opens right away."}</dd>
        </div>
        <div>
          <dt className="label">Opened</dt>
          <dd className="mt-0.5 text-fg-soft">{seal.opened_at ? formatDate(seal.opened_at) : "Not yet"}</dd>
        </div>
      </dl>

      {reaction ? (
        <div className="mt-4">
          <p className="mb-2 label">Their reaction</p>
          <ul>
            <ReactionCard reaction={reaction}>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {reaction.show_on_profile ? (
                  <>
                    <span className="text-xs text-fg-muted">They said you may show it on your profile, so it is there now.</span>
                    <Button variant="ghost" size="sm" onClick={() => onAsk({ kind: "hide", seal })}>
                      Hide from my profile
                    </Button>
                  </>
                ) : (
                  <HiddenLabel />
                )}
              </div>
            </ReactionCard>
          </ul>
        </div>
      ) : (
        !locked && <p className="mt-4 text-sm text-fg-muted">No reaction yet. When they send one, you get a notification.</p>
      )}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-ink-600 pt-4">
        <CopyLink seal={seal} />
        {/* The flyer never shows the title, the recipient or the private link: it points at ONUS itself. */}
        <FlyerButton path="/" flyer={{ kind: "Sealed song", title: "A SEALED SONG FOR SOMEONE", seed: "sealed-song", art: "seal" }} />
        <ButtonLink to={`/seals/${seal.id}/edit`} variant="secondary" size="sm">
          <Pencil className="h-4 w-4" aria-hidden /> Edit
        </ButtonLink>
        <Button variant="secondary" size="sm" onClick={() => onAsk({ kind: "rotate", seal })}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Make a new link
        </Button>
        <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => onAsk({ kind: "delete", seal })}>
          <Trash2 className="h-4 w-4" aria-hidden /> Remove
        </Button>
      </div>
    </li>
  );
}

export default function SealsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const location = useLocation();
  const created = (location.state as { created?: string } | null)?.created;
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const sealsQ = useQuery({ queryKey: sealKeys.mine(user?.id), enabled: Boolean(user), queryFn: () => listMySeals(user!.id) });
  const reactionsQ = useQuery({ queryKey: sealKeys.reactions(user?.id ?? ""), enabled: Boolean(user), queryFn: () => listSealReactions(user!.id) });
  const reactions = new Map((reactionsQ.data ?? []).map((r) => [r.seal_id, r]));

  const action = useMutation({
    mutationFn: async (c: NonNullable<Confirm>) => {
      if (c.kind === "rotate") {
        await rotateSealLink(c.seal.id);
        return `New link made. The old link to ${c.seal.recipient_name}'s song no longer works. Copy the new one and send it again.`;
      }
      if (c.kind === "hide") {
        await hideSealReaction(c.seal.id);
        return "Hidden. The reaction no longer shows on your profile.";
      }
      await deleteSeal(c.seal.id);
      return `The sealed song for ${c.seal.recipient_name} is removed. Its link no longer works.`;
    },
    onSuccess: async (msg) => {
      setConfirm(null);
      setConfirmError(null);
      toast.success(msg);
      await qc.invalidateQueries({ queryKey: sealKeys.all });
    },
    onError: (err) => setConfirmError(friendlyError(err)),
  });

  const copy = (() => {
    if (!confirm) return null;
    if (confirm.kind === "rotate")
      return {
        title: "Make a new private link?",
        description: `The link you sent to ${confirm.seal.recipient_name} stops working right away. Use this if the link went to the wrong person. You will need to send the new link.`,
        label: "Make a new link",
        cancel: "No, keep the old link",
        danger: true,
      };
    if (confirm.kind === "hide")
      return {
        title: "Hide this reaction from your profile?",
        description: "Only the person who sent it can let it show, so you cannot put it back yourself.",
        label: "Hide it",
        cancel: "No, keep it showing",
        danger: true,
      };
    return {
      title: `Remove the sealed song for ${confirm.seal.recipient_name}?`,
      description: "The private link stops working and their reaction is removed. The song itself stays on Suno. This cannot be undone.",
      label: "Remove sealed song",
      cancel: undefined as string | undefined,
      danger: true,
    };
  })();

  const seals = sealsQ.data ?? [];

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }]} current="Sealed songs" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Sealed songs"
          title="Songs you sealed as gifts"
          description="A sealed song opens only from its private link, and only on its unlock date. The person unwraps it in three steps and can send you a reaction."
          actions={
            <ButtonLink to="/seals/new">
              <Plus className="h-4 w-4" aria-hidden /> Seal a song
            </ButtonLink>
          }
        />
      </div>

      <div className="mt-8 space-y-3">
        <KeepUnlistedNote />
        <p className="text-sm text-fg-muted">
          Anyone who has a private link can open that song. Send it only to the person it is for. If it went to the wrong person, use Make a new link.
        </p>
      </div>

      <div className="mt-8">
        {sealsQ.isLoading ? (
          <SkeletonCards count={2} />
        ) : sealsQ.isError ? (
          <ErrorState error={sealsQ.error} onRetry={() => sealsQ.refetch()} />
        ) : seals.length === 0 ? (
          <EmptyState
            icon={<Gift className="h-5 w-5" aria-hidden />}
            title="No sealed songs yet"
            body="Seal a song you made as a gift. Pick who it is for and, if you like, a day it opens, like a birthday. Then send them the private link."
            variant="flyer"
            kicker="Nothing sealed"
            tabs={[{ label: "Seal a song", to: "/seals/new" }]}
          />
        ) : (
          <ul className="space-y-4">
            {seals.map((s) => (
              <SealItem key={s.id} seal={s} reaction={reactions.get(s.id)} highlight={s.id === created} onAsk={setConfirm} />
            ))}
          </ul>
        )}
      </div>

      <p className="mt-8 text-sm text-fg-muted">
        Made a song for someone through a{" "}
        <Link to="/requests" className="link">
          song request
        </Link>
        ? Open the request and use Seal this song to wrap it for them.
      </p>

      {copy && confirm && (
        <ConfirmDialog
          open
          onClose={() => {
            setConfirm(null);
            setConfirmError(null);
          }}
          onConfirm={() => action.mutate(confirm)}
          title={copy.title}
          description={copy.description}
          confirmLabel={copy.label}
          cancelLabel={copy.cancel}
          danger={copy.danger}
          loading={action.isPending}
          error={confirmError}
        />
      )}
    </div>
  );
}
