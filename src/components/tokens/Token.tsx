/** The ONUS token: a struck disc with the ONUS mark cut right through it, and the small lines that show someone's total. */
import { useId } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { TOKENS_AT, TOKENS_NOTE, count, tokensText, useMyTokens, useRequestTokens, useTokensOf } from "../../lib/features/tokens";
import { MARK_A, MARK_B, MARK_H, MARK_W } from "../../lib/mark";
import type { SongRequest } from "../../lib/types";
import { cx } from "../ui";
import "./tokens.css";

/** Small: a disc and the mark. The mark is a hole, so whatever it lies on shows through. */
export function TokenMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" className={cx("shrink-0", className)} aria-hidden focusable="false">
      <mask id={id}>
        <circle cx="50" cy="50" r="49" fill="#fff" />
        <g transform={`translate(${50 - (MARK_W * 0.082) / 2} ${50 - (MARK_H * 0.082) / 2}) scale(0.082)`} fill="#000">
          <path d={MARK_A} />
          <path d={MARK_B} />
        </g>
      </mask>
      <circle cx="50" cy="50" r="49" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  );
}

/** Large: the rim is lettered like a real token, and pink ink sits a little off under the acid. */
export function BigToken({ spin, className }: { spin?: boolean; className?: string }) {
  const id = useId();
  const face = (
    <>
      <circle cx="150" cy="150" r="148" />
      <circle cx="150" cy="150" r="139" className="tk-line" />
      <circle cx="150" cy="150" r="98" className="tk-line" />
      <text className="tk-rim">
        <textPath href={`#${id}p`} textLength="694" lengthAdjust="spacing">
          {"MADE SOMETHING · HELPED SOMEONE · SHOWED UP ·\u00a0"}
        </textPath>
      </text>
    </>
  );
  return (
    <span className={cx("tk-big", className)} data-spin={spin || undefined} aria-hidden>
      <svg viewBox="0 0 312 312" focusable="false">
        <defs>
          <path id={`${id}p`} d="M150 150 m0 111 a111 111 0 1 1 0.01 0" />
          <mask id={`${id}m`}>
            <rect width="312" height="312" fill="#fff" />
            <g transform={`translate(${150 - (MARK_W * 0.196) / 2} ${150 - (MARK_H * 0.196) / 2}) scale(0.196)`} fill="#000">
              <path d={MARK_A} />
              <path d={MARK_B} />
            </g>
          </mask>
        </defs>
        <g className="tk-under" mask={`url(#${id}m)`} transform="translate(9 9)">
          <circle cx="150" cy="150" r="148" />
        </g>
        <g className="tk-face" mask={`url(#${id}m)`}>
          {face}
        </g>
      </svg>
    </span>
  );
}

/** On a profile: "92 ONUS tokens · 4 requests filled". Someone else's zero is left unsaid. */
export function ProfileTokens({ userId, isMe, className }: { userId: string; isMe?: boolean; className?: string }) {
  const t = useTokensOf(userId).data;
  if (!t || (!t.total && !isMe)) return null;
  return (
    <p className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted", className)} data-testid="profile-tokens">
      <Link to={TOKENS_AT} title={TOKENS_NOTE} className="group inline-flex min-h-[32px] items-center gap-2 font-semibold text-fg">
        <TokenMark className="h-6 w-6 text-accent-text moving:transition-transform moving:duration-300 moving:group-hover:rotate-180" />
        <span>
          <span className="tabular-nums">{count(t.total)}</span> <span className="font-normal text-fg-muted group-hover:text-fg group-hover:underline">ONUS {t.total === 1 ? "token" : "tokens"}</span>
        </span>
      </Link>
      {t.filled > 0 && (
        <span>
          {count(t.filled)} {t.filled === 1 ? "request" : "requests"} filled
        </span>
      )}
    </p>
  );
}

/** Home and the app's You tab: my total, and the way to the list. */
export function MyTokensCard({ className }: { className?: string }) {
  const { user } = useAuth();
  const t = useMyTokens(user?.id).data;
  if (!t) return null;
  return (
    <Link to={TOKENS_AT} data-testid="my-tokens" data-tour="tokens" className={cx("card card-hover group flex items-center gap-4 p-4", className)}>
      <TokenMark className="h-12 w-12 text-accent-text moving:transition-transform moving:duration-300 moving:group-hover:rotate-180" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-[750] leading-tight tabular-nums">{tokensText(t.total)}</span>
        <span className="block text-sm text-fg-muted">{t.today > 0 ? `${count(t.today)} of them today` : "See what earns them"}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted group-hover:text-fg" aria-hidden />
    </Link>
  );
}

/** On a delivered request: "@artist earned 14 ONUS tokens for this song". */
export function RequestTokens({ request }: { request: SongRequest }) {
  const n = useRequestTokens(request.id, request.status === "delivered" || request.status === "completed").data;
  if (!n) return null;
  return (
    <section aria-label="Tokens for this request" className="card flex items-center gap-4 p-5 sm:p-6">
      <TokenMark className="h-10 w-10 text-accent-text" />
      <p className="min-w-0 text-sm text-fg-soft">
        {request.creator ? (
          <Link to={`/u/${request.creator.handle}`} className="font-medium text-fg hover:text-accent-text">
            @{request.creator.handle}
          </Link>
        ) : (
          "The artist"
        )}{" "}
        earned {tokensText(n)} for this song.{" "}
        <Link to={TOKENS_AT} className="link">
          What earns tokens
        </Link>
      </p>
    </section>
  );
}
